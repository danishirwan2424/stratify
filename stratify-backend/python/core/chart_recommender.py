from __future__ import annotations

import logging
from typing import Any

import pandas as pd

from python.core.chart_analyzers.area_analyzer import AreaAnalyzer
from python.core.chart_analyzers.bar_analyzer import BarAnalyzer
from python.core.chart_analyzers.line_analyzer import LineAnalyzer
from python.core.chart_analyzers.pie_analyzer import PieAnalyzer
from python.core.chart_analyzers.scatter_analyzer import ScatterAnalyzer
from python.core.chart_analyzers.stacked_analyzer import StackedAnalyzer

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Type alias for a single analyzer result
# ---------------------------------------------------------------------------
_AnalyzerResult = dict[str, Any]  # {"chart": {...}, "score": int, ...}


class ChartRecommender:
    """
    Runs every registered analyzer against a DataFrame, deduplicates by chart
    type, sorts by score, and returns a ranked list of chart config dicts.

    Analyzer contract
    -----------------
    Each analyzer must implement a *static* or *class* method:

        analyze(df, numeric_cols, categorical_cols) -> dict | None

    The returned dict must contain at minimum:
        {
            "chart": {"type": "<chart_type>", ...},
            "score": <int 0-100>,
        }

    A fallback signature ``analyze(df, numeric_cols)`` is also supported for
    legacy analyzers that do not accept ``categorical_cols``.
    """

    # Registration order does NOT affect ranking — score determines priority.
    ANALYZERS = [
        BarAnalyzer,
        LineAnalyzer,
        PieAnalyzer,
        ScatterAnalyzer,
        AreaAnalyzer,
        StackedAnalyzer,
    ]

    # Default score assumed when an analyzer omits the "score" key.
    _DEFAULT_SCORE: int = 50

    # -----------------------------------------------------------------------
    # PUBLIC API
    # -----------------------------------------------------------------------

    @staticmethod
    def recommend(df: pd.DataFrame, limit: int = 6) -> list[dict[str, Any]]:
        """
        Parameters
        ----------
        df    : pandas DataFrame to analyse.
        limit : Maximum number of chart configs to return (default 6).

        Returns
        -------
        List of chart config dicts, ordered by descending score, deduplicated
        by chart type. At most ``limit`` items are returned.
        """
        if df is None or df.empty:
            logger.warning("ChartRecommender received an empty DataFrame — returning [].")
            return []

        numeric_cols     = df.select_dtypes(include="number").columns.tolist()
        categorical_cols = df.select_dtypes(exclude="number").columns.tolist()

        raw: list[_AnalyzerResult] = ChartRecommender._run_analyzers(
            df, numeric_cols, categorical_cols
        )

        ranked    = ChartRecommender._sort_by_score(raw)
        unique    = ChartRecommender._deduplicate(ranked)
        truncated = unique[:limit]

        return [rec["chart"] for rec in truncated]

    # -----------------------------------------------------------------------
    # PRIVATE HELPERS
    # -----------------------------------------------------------------------

    @staticmethod
    def _run_analyzers(
        df: pd.DataFrame,
        numeric_cols: list[str],
        categorical_cols: list[str],
    ) -> list[_AnalyzerResult]:
        """
        Call every registered analyzer and collect valid results.

        Two call signatures are attempted in order:
          1. Full:     analyze(df, numeric_cols, categorical_cols)
          2. Fallback: analyze(df, numeric_cols)

        Errors from individual analyzers are logged and skipped so a single
        broken analyzer cannot prevent the rest from running.
        """
        results: list[_AnalyzerResult] = []

        for analyzer in ChartRecommender.ANALYZERS:
            name = getattr(analyzer, "__name__", repr(analyzer))
            result: _AnalyzerResult | None = None

            # --- attempt full signature ---
            try:
                result = analyzer.analyze(
                    df=df,
                    numeric_cols=numeric_cols,
                    categorical_cols=categorical_cols,
                )
            except TypeError:
                # Analyzer does not accept categorical_cols — try fallback.
                try:
                    result = analyzer.analyze(df, numeric_cols)
                except Exception as exc:
                    logger.debug("%s fallback analyze() failed: %s", name, exc)
                    continue
            except Exception as exc:
                logger.debug("%s analyze() failed: %s", name, exc)
                continue

            if not ChartRecommender._is_valid_result(result, name):
                continue

            results.append(result)

        return results

    @staticmethod
    def _is_valid_result(result: Any, analyzer_name: str) -> bool:
        """Return True only when the result has the expected structure."""
        if not isinstance(result, dict):
            logger.debug("%s returned non-dict: %r", analyzer_name, result)
            return False

        chart = result.get("chart")
        if not isinstance(chart, dict):
            logger.debug("%s result missing 'chart' dict.", analyzer_name)
            return False

        if not chart.get("type"):
            logger.debug("%s chart dict missing 'type' key.", analyzer_name)
            return False

        return True

    @staticmethod
    def _sort_by_score(results: list[_AnalyzerResult]) -> list[_AnalyzerResult]:
        """Sort results by score descending; missing scores use the default."""
        return sorted(
            results,
            key=lambda r: r.get("score", ChartRecommender._DEFAULT_SCORE),
            reverse=True,
        )

    @staticmethod
    def _deduplicate(results: list[_AnalyzerResult]) -> list[_AnalyzerResult]:
        """
        Keep the first (highest-scoring) occurrence of each chart type.
        Preserves the existing sort order.
        """
        seen: set[str] = set()
        unique: list[_AnalyzerResult] = []

        for rec in results:
            chart_type: str = rec["chart"]["type"]
            if chart_type not in seen:
                seen.add(chart_type)
                unique.append(rec)

        return unique
