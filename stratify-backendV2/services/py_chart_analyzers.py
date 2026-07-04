"""
py_chart_analyzers.py

Three dedicated analyzers, each responsible for deciding whether ITS chart
type is a good fit for a given (x, y) column pair, and how strong a fit it
is (so the orchestrator can rank across analyzers). Each returns
ChartCandidate objects; nothing here talks to a database or the frontend
directly, so these are easy to unit test in isolation.
"""

from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Literal
import pandas as pd

from services.py_column_profiler import (
    ColumnProfile,
    numeric_cols,
    categorical_cols,
    datetime_cols,
    label_cols,
)

ChartType = Literal["bar", "line", "pie"]


@dataclass
class ChartCandidate:
    chart_type: ChartType
    x: str
    y: str
    title: str
    score: float  # 0-10ish, higher = more informative; used to rank across analyzers


def _title(x: str, y: str, chart_type: ChartType) -> str:
    x_label = x.replace("_", " ").title()
    y_label = y.replace("_", " ").title()
    if chart_type == "line":
        return f"{y_label} Over {x_label}"
    if chart_type == "pie":
        return f"{y_label} Share by {x_label}"
    return f"{y_label} by {x_label}"


def build_numeric_cache(df: pd.DataFrame, profiles: list[ColumnProfile]) -> dict[str, pd.Series]:
    """
    ⚡ PERF: BarChartAnalyzer and PieChartAnalyzer both re-coerce the same
    numeric column with `pd.to_numeric` inside `_score`, once per
    categorical column it gets paired with -- e.g. 5 categorical columns
    means the same numeric column gets coerced 5 separate times. Coercing
    each numeric column exactly once up front and sharing the result
    across every pairing turns that into a single pass per numeric column.
    """
    return {
        num.name: pd.to_numeric(df[num.name], errors="coerce")
        for num in numeric_cols(profiles)
    }


class BaseChartAnalyzer(ABC):
    """Common interface every analyzer implements."""

    chart_type: ChartType

    @abstractmethod
    def analyze(
        self,
        df: pd.DataFrame,
        profiles: list[ColumnProfile],
        numeric_cache: dict[str, pd.Series] | None = None,
    ) -> list[ChartCandidate]:
        ...


class BarChartAnalyzer(BaseChartAnalyzer):
    """
    Bar charts fit categorical-vs-numeric comparisons: 'which category has
    the biggest/smallest value'. Eligible for any categorical column with
    a reasonable number of groups (too many bars becomes unreadable).
    """

    chart_type: ChartType = "bar"
    MIN_GROUPS = 2
    MAX_GROUPS = 20

    def analyze(
        self,
        df: pd.DataFrame,
        profiles: list[ColumnProfile],
        numeric_cache: dict[str, pd.Series] | None = None,
    ) -> list[ChartCandidate]:
        candidates: list[ChartCandidate] = []
        cache = numeric_cache if numeric_cache is not None else build_numeric_cache(df, profiles)

        # Prefer genuine label columns; only fall back to raw categoricals
        # (e.g. identifier-like) if nothing else is available, so a dataset
        # with no obvious title column still produces something.
        x_candidates = label_cols(profiles) or categorical_cols(profiles)

        for cat in x_candidates:
            if not (self.MIN_GROUPS <= cat.cardinality <= self.MAX_GROUPS):
                continue

            for num in numeric_cols(profiles):
                score = self._score(df, cat.name, num.name, cat.cardinality, cache[num.name])
                if score <= 0:
                    continue
                candidates.append(
                    ChartCandidate(
                        chart_type="bar",
                        x=cat.name,
                        y=num.name,
                        title=_title(cat.name, num.name, "bar"),
                        score=score,
                    )
                )
        return candidates

    def _score(self, df: pd.DataFrame, x: str, y: str, cardinality: int, numeric_y: pd.Series) -> float:
        try:
            grouped = numeric_y.groupby(df[x]).mean()
        except Exception:
            return 0.0
        if grouped.empty or grouped.isna().all():
            return 0.0

        # Reward groups whose means actually differ (a bar chart of near-identical
        # bars isn't a useful widget); mild bonus for a moderate group count.
        spread = grouped.std() / (abs(grouped.mean()) + 1e-9)
        group_count_bonus = 1.0 if 3 <= cardinality <= 8 else 0.5
        return min(10.0, 2.0 + spread * 3.0 + group_count_bonus)


class PieChartAnalyzer(BaseChartAnalyzer):
    """
    Pie charts fit part-of-a-whole breakdowns: few categories, non-negative
    numeric measure, where showing proportion (not just magnitude) adds value.
    Deliberately stricter than BarChartAnalyzer -- pies degrade fast past a
    handful of slices.
    """

    chart_type: ChartType = "pie"
    MAX_SLICES = 6

    def analyze(
        self,
        df: pd.DataFrame,
        profiles: list[ColumnProfile],
        numeric_cache: dict[str, pd.Series] | None = None,
    ) -> list[ChartCandidate]:
        candidates: list[ChartCandidate] = []
        cache = numeric_cache if numeric_cache is not None else build_numeric_cache(df, profiles)

        for cat in categorical_cols(profiles):
            if cat.cardinality > self.MAX_SLICES or cat.cardinality < 2:
                continue

            for num in numeric_cols(profiles):
                if not num.is_non_negative:
                    continue  # negative values make "share of whole" meaningless
                score = self._score(df, cat.name, num.name, cat.cardinality, cache[num.name])
                if score <= 0:
                    continue
                candidates.append(
                    ChartCandidate(
                        chart_type="pie",
                        x=cat.name,
                        y=num.name,
                        title=_title(cat.name, num.name, "pie"),
                        score=score,
                    )
                )
        return candidates

    def _score(self, df: pd.DataFrame, x: str, y: str, cardinality: int, numeric_y: pd.Series) -> float:
        try:
            grouped = numeric_y.groupby(df[x]).sum()
        except Exception:
            return 0.0
        total = grouped.sum()
        if total <= 0 or grouped.empty:
            return 0.0

        # Reward balanced-ish distributions slightly less than dominant-slice
        # ones (a single 95% slice is still a valid, informative pie), but
        # penalize near-uniform splits across many slices where it can be
        # hard to distinguish wedges by eye.
        shares = grouped / total
        max_share = shares.max()
        fewer_slices_bonus = 1.0 if cardinality <= 4 else 0.4
        return min(10.0, 3.0 + (max_share * 2.0) + fewer_slices_bonus)


class LineGraphAnalyzer(BaseChartAnalyzer):
    """
    Line graphs fit trends over an ordered axis -- almost always a datetime
    column, paired with a numeric measure. Scored higher when there's an
    actual trend (monotonic-ish movement or meaningful variance over time)
    rather than a flat/noisy series where a line adds little over a bar.

    NOTE: not currently included in the orchestrator's active analyzer list
    -- no objective branch consumes "line" candidates today. Kept here so
    it's a one-line addition back into `_ANALYZERS` whenever that changes.
    """

    chart_type: ChartType = "line"

    def analyze(
        self,
        df: pd.DataFrame,
        profiles: list[ColumnProfile],
        numeric_cache: dict[str, pd.Series] | None = None,
    ) -> list[ChartCandidate]:
        candidates: list[ChartCandidate] = []
        cache = numeric_cache if numeric_cache is not None else build_numeric_cache(df, profiles)

        for dt in datetime_cols(profiles):
            for num in numeric_cols(profiles):
                score = self._score(df, dt.name, num.name, cache[num.name])
                if score <= 0:
                    continue
                candidates.append(
                    ChartCandidate(
                        chart_type="line",
                        x=dt.name,
                        y=num.name,
                        title=_title(dt.name, num.name, "line"),
                        score=score,
                    )
                )
        return candidates

    def _score(self, df: pd.DataFrame, x: str, y: str, numeric_y: pd.Series) -> float:
        try:
            frame = pd.DataFrame({x: df[x], y: numeric_y}).dropna()
            frame[x] = pd.to_datetime(frame[x], errors="coerce")
            frame = frame.dropna().sort_values(x)
            values = frame[y]
        except Exception:
            return 0.0

        if len(values) < 3:
            return 0.0

        # Trend strength via correlation between time order and value;
        # |corr| close to 1 -> strong trend, close to 0 -> flat/noisy.
        order = pd.Series(range(len(values)))
        corr = abs(values.reset_index(drop=True).corr(order))
        corr = 0.0 if pd.isna(corr) else corr

        base_score = 4.0  # time series are inherently useful even if flat
        return min(10.0, base_score + corr * 4.0)
