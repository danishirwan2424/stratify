"""
dashboard_generator.py
----------------------
Stratify – Professional Dashboard Template Engine  v2.0

Design philosophy
-----------------
Every dashboard should tell a story.  Before placing a single widget we ask:
  • What domain is this data from?
  • What relationships exist between columns?
  • What questions would a data analyst ask first?

The engine then builds a dashboard whose widgets answer those questions in order,
using chart types that suit the actual data (cardinality, distribution, continuity)
rather than whatever column happened to come first.
"""

from __future__ import annotations

import re
import math
import warnings
from dataclasses import dataclass, field
from enum import Enum
from typing import Any

import numpy as np
import pandas as pd

warnings.filterwarnings("ignore", category=FutureWarning)


# ============================================================================
# DOMAIN + COLUMN SEMANTIC DETECTION
# ============================================================================

class Domain(str, Enum):
    FINANCIAL   = "financial"
    SALES       = "sales"
    OPERATIONS  = "operations"
    HEALTHCARE  = "healthcare"
    HR          = "hr"
    MARKETING   = "marketing"
    ML_MODEL    = "ml_model"
    GENERIC     = "generic"


class ColRole(str, Enum):
    """Semantic role of a column — richer than dtype alone."""
    TIMESTAMP   = "timestamp"
    IDENTIFIER  = "identifier"
    CATEGORY    = "category"
    METRIC      = "metric"       # primary numeric measure
    DIMENSION   = "dimension"    # numeric used as grouping axis (low cardinality)
    RATIO       = "ratio"        # 0-1 or percentage
    BINARY      = "binary"       # 0/1 flag
    TARGET      = "target"       # ML label / outcome
    LATITUDE    = "latitude"
    LONGITUDE   = "longitude"
    TEXT        = "text"         # free-form, ignore for charts


_DOMAIN_SIGNALS: list[tuple[str, Domain]] = [
    (r"revenue|sales|invoice|order|payment|price|cost|profit|margin|discount|tax|usd|eur|gbp", Domain.FINANCIAL),
    (r"units|sku|product|category|channel|campaign|conversion|cart|checkout",                   Domain.SALES),
    (r"task|ticket|workflow|sprint|deployment|incident|sla|uptime|latency|error|defect",        Domain.OPERATIONS),
    (r"patient|diagnosis|icd|lab|dose|drug|bmi|age|blood|heart|chol|glucose|bp|thal|exang",   Domain.HEALTHCARE),
    (r"employee|headcount|salary|tenure|department|hire|attrition|engagement|performance",      Domain.HR),
    (r"impression|click|ctr|cpm|cpc|reach|session|bounce|pageview|funnel|lead",                Domain.MARKETING),
    (r"predict|score|accuracy|precision|recall|f1|auc|loss|epoch|feature|model|label|target",  Domain.ML_MODEL),
]

_COL_ROLE_SIGNALS: list[tuple[str, ColRole]] = [
    (r"(date|time|month|year|day|period|week|quarter|timestamp|created|updated)", ColRole.TIMESTAMP),
    (r"(id$|_id|^id_|uuid|key$|index$|code$|ref$|no$|num$)",                    ColRole.IDENTIFIER),
    (r"(rate|ratio|pct|percent|share|proportion|fraction|score$|index$)",        ColRole.RATIO),
    (r"(flag|is_|has_|active|enabled|status$|binary|bool)",                      ColRole.BINARY),
    (r"(target|label|outcome|class|y$|predict)",                                 ColRole.TARGET),
    (r"(lat$|latitude)",                                                          ColRole.LATITUDE),
    (r"(lon$|lng$|longitude)",                                                    ColRole.LONGITUDE),
    (r"(description|comment|note|text|message|reason|narrative)",                ColRole.TEXT),
]


@dataclass
class ColProfile:
    name:         str
    role:         ColRole
    dtype_kind:   str           # 'f', 'i', 'O', 'M', 'b' …
    n_unique:     int
    null_pct:     float
    is_numeric:   bool
    is_temporal:  bool
    skewness:     float         = 0.0
    has_negatives: bool         = False
    stats:        dict          = field(default_factory=dict)

    @property
    def cardinality_class(self) -> str:
        if self.n_unique <= 2:    return "binary"
        if self.n_unique <= 8:    return "low"
        if self.n_unique <= 30:   return "medium"
        if self.n_unique <= 100:  return "high"
        return "very_high"

    @property
    def is_good_axis(self) -> bool:
        """True if this column makes a meaningful chart axis."""
        return self.role not in (ColRole.IDENTIFIER, ColRole.TEXT) and self.null_pct < 0.5


@dataclass
class DatasetProfile:
    domain:          Domain
    n_rows:          int
    n_cols:          int
    columns:         dict[str, ColProfile]
    timestamp_cols:  list[str]
    metric_cols:     list[str]
    category_cols:   list[str]
    ratio_cols:      list[str]
    binary_cols:     list[str]
    target_cols:     list[str]
    id_cols:         list[str]

    # Derived relationships
    metric_pairs:    list[tuple[str, str]] = field(default_factory=list)   # high correlation pairs
    time_metrics:    list[tuple[str, str]] = field(default_factory=list)   # (time_col, metric_col)


# ============================================================================
# PROFILER
# ============================================================================

class DataProfiler:
    """
    Analyses a DataFrame and returns a rich DatasetProfile.
    This replaces the three thin helpers (_infer_date_col, etc.) with a
    single pass that understands *what the data is about*.
    """

    @classmethod
    def profile(cls, df: pd.DataFrame) -> DatasetProfile:
        col_profiles = {col: cls._profile_col(df, col) for col in df.columns}
        domain       = cls._detect_domain(df)

        # Promote numeric low-cardinality to DIMENSION
        for cp in col_profiles.values():
            if cp.is_numeric and cp.role == ColRole.METRIC:
                if cp.n_unique <= 10 and cp.n_unique / max(len(df), 1) < 0.05:
                    cp.role = ColRole.DIMENSION

        # Bucket columns by role
        ts_cols  = [n for n, p in col_profiles.items() if p.role == ColRole.TIMESTAMP]
        met_cols = [n for n, p in col_profiles.items() if p.role == ColRole.METRIC   and p.is_good_axis]
        cat_cols = [n for n, p in col_profiles.items() if p.role in (ColRole.CATEGORY, ColRole.DIMENSION, ColRole.BINARY) and p.is_good_axis]
        rat_cols = [n for n, p in col_profiles.items() if p.role == ColRole.RATIO     and p.is_good_axis]
        bin_cols = [n for n, p in col_profiles.items() if p.role == ColRole.BINARY    and p.is_good_axis]
        tgt_cols = [n for n, p in col_profiles.items() if p.role == ColRole.TARGET    and p.is_good_axis]
        id_cols  = [n for n, p in col_profiles.items() if p.role == ColRole.IDENTIFIER]

        # Sort metrics by variance desc (most "interesting" first)
        met_cols.sort(key=lambda c: col_profiles[c].stats.get("std", 0), reverse=True)

        # Find correlated metric pairs (|r| > 0.5) for scatter plots
        metric_pairs: list[tuple[str, str]] = []
        if len(met_cols) >= 2:
            try:
                corr = df[met_cols].corr(numeric_only=True)
                seen: set[frozenset] = set()
                for a in met_cols:
                    for b in met_cols:
                        if a == b:
                            continue
                        key = frozenset({a, b})
                        if key in seen:
                            continue
                        seen.add(key)
                        r = corr.loc[a, b] if (a in corr.index and b in corr.columns) else 0
                        if abs(r) > 0.4:
                            metric_pairs.append((a, b))
            except Exception:
                pass

        # Best time × metric combos
        time_metrics = [(t, m) for t in ts_cols for m in met_cols[:3]]

        return DatasetProfile(
            domain          = domain,
            n_rows          = len(df),
            n_cols          = len(df.columns),
            columns         = col_profiles,
            timestamp_cols  = ts_cols,
            metric_cols     = met_cols,
            category_cols   = cat_cols,
            ratio_cols      = rat_cols,
            binary_cols     = bin_cols,
            target_cols     = tgt_cols,
            id_cols         = id_cols,
            metric_pairs    = metric_pairs,
            time_metrics    = time_metrics,
        )

    # ------------------------------------------------------------------ #

    @classmethod
    def _profile_col(cls, df: pd.DataFrame, col: str) -> ColProfile:
        series = df[col]
        null_pct   = series.isna().mean()
        n_unique   = series.nunique(dropna=True)
        is_numeric = pd.api.types.is_numeric_dtype(series)
        is_temporal = (
            pd.api.types.is_datetime64_any_dtype(series)
            or bool(re.search(r"(date|time|month|year|day|period|week|quarter|timestamp)", col, re.I))
        )

        role  = cls._detect_role(col, series, n_unique, is_numeric, is_temporal)
        stats = cls._compute_stats(series, is_numeric)

        return ColProfile(
            name         = col,
            role         = role,
            dtype_kind   = series.dtype.kind,
            n_unique     = n_unique,
            null_pct     = null_pct,
            is_numeric   = is_numeric,
            is_temporal  = is_temporal,
            skewness     = stats.get("skewness", 0.0),
            has_negatives= stats.get("has_negatives", False),
            stats        = stats,
        )

    @classmethod
    def _detect_role(cls, col: str, series: pd.Series, n_unique: int,
                     is_numeric: bool, is_temporal: bool) -> ColRole:
        col_l = col.lower()

        # Explicit signal match first
        for pattern, role in _COL_ROLE_SIGNALS:
            if re.search(pattern, col_l):
                return role

        if is_temporal:
            return ColRole.TIMESTAMP
        if not is_numeric:
            if n_unique / max(len(series), 1) > 0.9 and n_unique > 50:
                return ColRole.TEXT      # looks like free-form
            return ColRole.CATEGORY

        # Numeric heuristics
        numeric = pd.to_numeric(series, errors="coerce").dropna()
        if numeric.empty:
            return ColRole.CATEGORY
        mn, mx = numeric.min(), numeric.max()
        if set(numeric.unique()).issubset({0, 1}):
            return ColRole.BINARY
        if 0 <= mn and mx <= 1 and numeric.mean() < 0.9:
            return ColRole.RATIO
        if n_unique <= 2:
            return ColRole.BINARY
        return ColRole.METRIC

    @classmethod
    def _compute_stats(cls, series: pd.Series, is_numeric: bool) -> dict:
        if not is_numeric:
            return {}
        numeric = pd.to_numeric(series, errors="coerce").dropna()
        if numeric.empty:
            return {}
        try:
            skew = float(numeric.skew())
        except Exception:
            skew = 0.0
        return {
            "mean":          round(float(numeric.mean()), 4),
            "median":        round(float(numeric.median()), 4),
            "std":           round(float(numeric.std()), 4),
            "min":           round(float(numeric.min()), 4),
            "max":           round(float(numeric.max()), 4),
            "total":         round(float(numeric.sum()), 4),
            "skewness":      round(skew, 4),
            "has_negatives": bool((numeric < 0).any()),
            "q1":            round(float(numeric.quantile(0.25)), 4),
            "q3":            round(float(numeric.quantile(0.75)), 4),
            "iqr":           round(float(numeric.quantile(0.75) - numeric.quantile(0.25)), 4),
        }

    @classmethod
    def _detect_domain(cls, df: pd.DataFrame) -> Domain:
        all_text = " ".join(str(c).lower() for c in df.columns)
        scores: dict[Domain, int] = {d: 0 for _, d in _DOMAIN_SIGNALS}
        for pattern, domain in _DOMAIN_SIGNALS:
            if re.search(pattern, all_text):
                scores[domain] += 1
        best = max(scores, key=lambda d: scores[d])
        return best if scores[best] > 0 else Domain.GENERIC


# ============================================================================
# KPI BUILDER — analyst-grade cards with change metrics
# ============================================================================

def _build_kpi_card(
    df:          pd.DataFrame,
    col:         str,
    profile:     ColProfile,
    label:       str | None = None,
    icon:        str | None = None,
    compare_col: str | None = None,   # category col to split period-over-period on
) -> dict:
    """
    Richer KPI card with:
      • total / mean / median / std
      • period-over-period delta (if a timestamp col exists)
      • outlier flag
      • quartile position of the mean
    """
    stats = profile.stats.copy()
    if not stats and col in df.columns:
        stats = DataProfiler._compute_stats(df[col], True)

    # Period-over-period: compare last N rows vs previous N rows
    pop_delta = None
    pop_pct   = None
    if len(df) >= 4 and col in df.columns:
        half     = len(df) // 2
        numeric  = pd.to_numeric(df[col], errors="coerce")
        prev_sum = numeric.iloc[:half].sum()
        curr_sum = numeric.iloc[half:].sum()
        if prev_sum and not math.isnan(prev_sum) and prev_sum != 0:
            pop_delta = round(float(curr_sum - prev_sum), 2)
            pop_pct   = round(float((curr_sum - prev_sum) / abs(prev_sum) * 100), 2)

    # Outlier count (IQR method)
    outlier_count = 0
    if stats.get("iqr", 0) > 0 and col in df.columns:
        numeric = pd.to_numeric(df[col], errors="coerce").dropna()
        lower   = stats["q1"] - 1.5 * stats["iqr"]
        upper   = stats["q3"] + 1.5 * stats["iqr"]
        outlier_count = int(((numeric < lower) | (numeric > upper)).sum())

    # Quality flag
    quality_flag = None
    if profile.null_pct > 0.20:
        quality_flag = f"{profile.null_pct:.0%} nulls"
    if profile.skewness > 2.0:
        quality_flag = "highly skewed"

    label = label or _pretty(col)
    icon  = icon  or _icon_for(col)

    return {
        "type":           "kpi_card",
        "title":          label,
        "column":         col,
        "icon":           icon,
        "required":       True,
        # Core stats
        "value":          stats.get("total",  0),
        "average":        stats.get("mean",   0),
        "median":         stats.get("median", 0),
        "std_dev":        stats.get("std",    0),
        "min":            stats.get("min",    0),
        "max":            stats.get("max",    0),
        "stats":          stats,
        # Change signals
        "pop_delta":      pop_delta,
        "pop_pct":        pop_pct,
        "trend_direction": (
            "up"   if pop_pct and pop_pct > 0 else
            "down" if pop_pct and pop_pct < 0 else
            "flat"
        ),
        # Analyst signals
        "outlier_count":  outlier_count,
        "skewness":       profile.skewness,
        "quality_flag":   quality_flag,
        "null_pct":       round(profile.null_pct, 4),
    }


# ============================================================================
# CHART BUILDERS — each returns a spec dict consumed by the frontend
# ============================================================================

def _chart(chart_type: str, title: str, x: str, y: str, **kwargs) -> dict:
    return {"type": chart_type, "title": title, "x": x, "y": y,
            "required": True, **kwargs}

def _line(title, x, y, **kw):         return _chart("line_chart",        title, x, y, **kw)
def _bar(title, x, y, **kw):          return _chart("bar_chart",         title, x, y, **kw)
def _bar_h(title, x, y, **kw):        return _chart("bar_chart_h",       title, x, y, **kw)
def _pie(title, x, y, **kw):          return _chart("pie_chart",         title, x, y, **kw)
def _donut(title, x, y, **kw):        return _chart("donut_chart",       title, x, y, **kw)
def _area(title, x, y, **kw):         return _chart("area_chart",        title, x, y, **kw)
def _scatter(title, x, y, **kw):      return _chart("scatter_chart",     title, x, y, **kw)
def _stacked_bar(title, x, y, **kw):  return _chart("stacked_bar_chart", title, x, y, **kw)
def _heatmap(title, x, y, **kw):      return _chart("heatmap",           title, x, y, **kw)
def _box(title, x, y, **kw):          return _chart("box_plot",          title, x, y, **kw)
def _waterfall(title, x, y, **kw):    return _chart("waterfall_chart",   title, x, y, **kw)
def _histogram(title, x, y, **kw):    return _chart("histogram",         title, x, y, **kw)
def _funnel(title, x, y, **kw):       return _chart("funnel_chart",      title, x, y, **kw)
def _combo(title, x, y, y2, **kw):    return _chart("combo_chart",       title, x, y, y2=y2, **kw)


# ============================================================================
# SMART AXIS SELECTOR
# ============================================================================

class AxisSelector:
    """
    Picks the best x/y axes for each chart type based on the dataset profile.
    Replaces the hardcoded x_time / x_cat / y1 / y2 / y3 positional logic.
    """

    def __init__(self, df: pd.DataFrame, p: DatasetProfile):
        self.df = df
        self.p  = p

    # ── convenience accessors ──────────────────────────────────────────────

    @property
    def best_time(self) -> str | None:
        return self.p.timestamp_cols[0] if self.p.timestamp_cols else None

    @property
    def best_cat(self) -> str | None:
        """Lowest-cardinality category column that isn't binary."""
        cats = [c for c in self.p.category_cols if c not in self.p.binary_cols]
        if not cats:
            cats = self.p.category_cols
        cats.sort(key=lambda c: self.p.columns[c].n_unique)
        return cats[0] if cats else None

    @property
    def best_cat2(self) -> str | None:
        cats = [c for c in self.p.category_cols if c != self.best_cat]
        cats.sort(key=lambda c: self.p.columns[c].n_unique)
        return cats[0] if cats else self.best_cat

    def metric(self, idx: int = 0) -> str | None:
        return self.p.metric_cols[idx] if idx < len(self.p.metric_cols) else None

    def best_x_for_bar(self) -> str:
        """Bar charts work best with low-cardinality categorical x axes."""
        return self.best_cat or self.best_time or (self.p.id_cols[0] if self.p.id_cols else self.df.columns[0])

    def best_scatter_pair(self) -> tuple[str, str] | None:
        """Returns the most correlated pair of numeric columns."""
        if self.p.metric_pairs:
            return self.p.metric_pairs[0]
        if len(self.p.metric_cols) >= 2:
            return self.p.metric_cols[0], self.p.metric_cols[1]
        return None

    def second_scatter_pair(self) -> tuple[str, str] | None:
        if len(self.p.metric_pairs) >= 2:
            return self.p.metric_pairs[1]
        if len(self.p.metric_cols) >= 4:
            return self.p.metric_cols[2], self.p.metric_cols[3]
        return None

    def best_time_metric(self, idx: int = 0) -> tuple[str, str] | None:
        tm = [p for p in self.p.time_metrics if p[1] != self.metric(0)]
        all_tm = self.p.time_metrics
        choice = tm[idx] if idx < len(tm) else (all_tm[idx] if idx < len(all_tm) else None)
        return choice

    def distribution_col(self) -> str | None:
        """Best column to show a distribution for (skewed or high variance)."""
        ranked = sorted(
            self.p.metric_cols,
            key=lambda c: abs(self.p.columns[c].skewness),
            reverse=True,
        )
        return ranked[0] if ranked else None

    def ratio_or_metric(self, idx: int = 0) -> str | None:
        pool = self.p.ratio_cols + self.p.metric_cols
        return pool[idx] if idx < len(pool) else None

    def target_or_metric(self) -> str | None:
        return (self.p.target_cols[0] if self.p.target_cols
                else self.metric(0))


# ============================================================================
# TEMPLATE NARRATIVE ENGINE
# ============================================================================

_ICON_MAP = {
    r"revenue|sales|income|earn":        "💰",
    r"cost|expense|spend|loss":          "💸",
    r"profit|margin|gain":               "📈",
    r"quantity|volume|count|unit|order": "📦",
    r"rate|ratio|percent|pct|score":     "🎯",
    r"customer|client|user|member":      "👥",
    r"time|duration|hour|minute|day":    "⏱️",
    r"error|fail|defect|issue|bug":      "⚠️",
    r"task|ticket|case|request":         "📋",
    r"model|accuracy|predict|forecast":  "🤖",
    r"age|bmi|glucose|chol|bp|heart":   "🏥",
    r"employee|hire|attrition|salary":   "🏢",
}

def _icon_for(col: str) -> str:
    for pattern, icon in _ICON_MAP.items():
        if re.search(pattern, col, re.I):
            return icon
    return "📊"

def _pretty(col: str) -> str:
    s = re.sub(r"([A-Z])", r" \1", col)
    s = re.sub(r"[_\-]+", " ", s)
    return s.strip().title()

def _pp(col: str | None) -> str:
    return _pretty(col) if col else "Value"


# ============================================================================
# SUBTYPE BUILD FUNCTIONS — one per dashboard template
# ============================================================================

def _widgets_kpi_tracking(df: pd.DataFrame, p: DatasetProfile, ax: AxisSelector) -> list[dict]:
    """
    Strategic · KPI Tracking
    Story: "What is our primary metric, how is it trending, and where does it come from?"
    Widgets: KPI Card → Trend Line → Category Breakdown Bar
    """
    m0   = ax.metric(0)
    m1   = ax.metric(1)
    t    = ax.best_time
    cat  = ax.best_x_for_bar()

    widgets = []

    # KPI — primary metric
    if m0:
        widgets.append(_build_kpi_card(df, m0, p.columns[m0]))

    # Trend over time — or fallback to index
    if t and m0:
        widgets.append(_line(
            f"{_pp(m0)} Performance Trend",
            t, m0,
            annotation="Highlights period-over-period change",
        ))
    elif m0:
        widgets.append(_bar(f"{_pp(m0)} by Record", df.columns[0], m0))

    # Category breakdown — use horizontal bar if many categories
    if m1 or m0:
        y   = m1 or m0
        n_u = p.columns.get(cat, ColProfile(cat, ColRole.CATEGORY, "O", 999, 0, False, False)).n_unique
        chart = _bar_h if n_u > 8 else _bar
        widgets.append(chart(f"{_pp(y)} Breakdown by {_pp(cat)}", cat, y))

    return widgets


def _widgets_executive_dashboard(df: pd.DataFrame, p: DatasetProfile, ax: AxisSelector) -> list[dict]:
    """
    Strategic · Executive Dashboard
    Story: "Total performance → trend over time → composition → secondary metric comparison"
    Widgets: KPI Card → Trend Line (area) → Donut (composition) → Stacked Bar (comparison)
    """
    m0  = ax.metric(0)
    m1  = ax.metric(1)
    m2  = ax.metric(2)
    t   = ax.best_time
    c1  = ax.best_cat
    c2  = ax.best_cat2

    widgets = []

    if m0:
        widgets.append(_build_kpi_card(df, m0, p.columns[m0]))

    # Area chart for trend (softer than line — fits executive aesthetics)
    if t and m0:
        widgets.append(_area(f"Business Growth — {_pp(m0)} Over Time", t, m0))
    elif m0 and c1:
        widgets.append(_bar(f"{_pp(m0)} by {_pp(c1)}", c1, m0))

    # Donut for composition (more modern than pie)
    if c1 and (m1 or m0):
        widgets.append(_donut(
            f"{_pp(m1 or m0)} Share by {_pp(c1)}",
            c1, m1 or m0,
        ))

    # Stacked bar for multi-series comparison — needs 2 categories
    if c2 and m2:
        widgets.append(_stacked_bar(
            f"{_pp(m2)} Breakdown Across {_pp(c2)}",
            c2, m2,
        ))
    elif c1 and m1:
        widgets.append(_stacked_bar(f"{_pp(m1)} by {_pp(c1)}", c1, m1))

    return widgets


def _widgets_daily_operations(df: pd.DataFrame, p: DatasetProfile, ax: AxisSelector) -> list[dict]:
    """
    Operational · Daily Operations
    Story: "Volume today → where is it concentrated → is it on track vs trend?"
    Widgets: KPI Card → Bar (volume by category) → Area (activity trend)
    """
    m0  = ax.metric(0)
    m1  = ax.metric(1)
    t   = ax.best_time
    cat = ax.best_x_for_bar()

    widgets = []

    if m0:
        widgets.append(_build_kpi_card(df, m0, p.columns[m0]))

    if cat and m0:
        n_u = p.columns.get(cat, ColProfile(cat, ColRole.CATEGORY, "O", 999, 0, False, False)).n_unique
        chart = _bar_h if n_u > 10 else _bar
        widgets.append(chart(f"Operational {_pp(m0)} by {_pp(cat)}", cat, m0))

    if t and (m1 or m0):
        widgets.append(_area(f"{_pp(m1 or m0)} Activity Trend", t, m1 or m0))
    elif cat and (m1 or m0):
        widgets.append(_line(f"{_pp(m1 or m0)} Trend", cat, m1 or m0))

    return widgets


def _widgets_workflow_tracking(df: pd.DataFrame, p: DatasetProfile, ax: AxisSelector) -> list[dict]:
    """
    Operational · Workflow Tracking
    Story: "Throughput → stage breakdown → completion rate trend"
    Widgets: KPI Card → Stacked Bar (stages) → Line (completion rate)
    """
    m0  = ax.metric(0)
    m1  = ax.ratio_or_metric(0)
    t   = ax.best_time
    cat = ax.best_cat

    widgets = []

    if m0:
        widgets.append(_build_kpi_card(df, m0, p.columns[m0], icon="📋"))

    if cat and m0:
        widgets.append(_stacked_bar(
            f"Workflow Stage Breakdown by {_pp(cat)}", cat, m0,
        ))

    # If we have a ratio column (completion rate) use it; else use secondary metric
    rate_col = p.ratio_cols[0] if p.ratio_cols else (ax.metric(1) or m0)
    if t and rate_col:
        widgets.append(_line(f"Completion Rate — {_pp(rate_col)} Over Time", t, rate_col))
    elif cat and rate_col:
        widgets.append(_bar(f"{_pp(rate_col)} by {_pp(cat)}", cat, rate_col))

    return widgets


def _widgets_ml_insights(df: pd.DataFrame, p: DatasetProfile, ax: AxisSelector) -> list[dict]:
    """
    Analytical · ML Insights
    Story: "Target distribution → feature correlations → model accuracy trend"
    Widgets: KPI Card → Scatter (feature correlation) → Line (prediction trend)
            + optional: Box plot (feature distribution by target) or Histogram
    """
    target  = ax.target_or_metric()
    scatter = ax.best_scatter_pair()
    t       = ax.best_time
    cat     = ax.best_cat
    dist    = ax.distribution_col()

    widgets = []

    if target:
        cp = p.columns.get(target, ColProfile(target, ColRole.TARGET, "f", 2, 0, True, False))
        widgets.append(_build_kpi_card(df, target, cp, label=f"Model {_pp(target)} Score", icon="🤖"))

    # Scatter — best correlated feature pair
    if scatter:
        a, b = scatter
        widgets.append(_scatter(
            f"Feature Correlation — {_pp(a)} vs {_pp(b)}", a, b,
            tooltip=f"r = {_correlation_label(df, a, b)}",
        ))

    # Prediction trend over time or index
    if t and target:
        widgets.append(_line(f"Predicted {_pp(target)} Over Time", t, target,
                             annotation="Model output trajectory"))
    elif target and len(p.metric_cols) >= 2:
        x = [c for c in p.metric_cols if c != target][0]
        widgets.append(_scatter(f"{_pp(target)} vs {_pp(x)}", x, target))

    # Distribution of the most skewed feature
    if dist and dist != target:
        widgets.append(_histogram(
            f"Distribution of {_pp(dist)}",
            dist, dist,
            annotation=f"Skewness: {p.columns[dist].skewness:.2f}",
        ))

    return widgets


def _widgets_deep_analysis(df: pd.DataFrame, p: DatasetProfile, ax: AxisSelector) -> list[dict]:
    """
    Analytical · Deep Analysis
    Story: "Total → correlation structure → category spread → time trend → composition"
    Widgets: KPI Card → Scatter → Box Plot (or Bar) → Line → Donut
    """
    m0      = ax.metric(0)
    m1      = ax.metric(1)
    m2      = ax.metric(2)
    t       = ax.best_time
    cat     = ax.best_cat
    cat2    = ax.best_cat2
    scatter = ax.best_scatter_pair()
    dist    = ax.distribution_col()

    widgets = []

    if m0:
        widgets.append(_build_kpi_card(df, m0, p.columns[m0]))

    # Scatter — correlation structure
    if scatter:
        a, b = scatter
        widgets.append(_scatter(
            f"Correlation — {_pp(a)} vs {_pp(b)}",
            a, b,
            tooltip=f"Pearson r = {_correlation_label(df, a, b)}",
        ))
    elif m0 and m1:
        widgets.append(_scatter(f"{_pp(m0)} vs {_pp(m1)}", m0, m1))

    # Box plot if we have a good categorical split; else bar
    if cat and dist and p.columns.get(cat, ColProfile(cat, ColRole.CATEGORY,"O",100,0,False,False)).n_unique <= 12:
        widgets.append(_box(f"Distribution of {_pp(dist)} by {_pp(cat)}", cat, dist))
    elif cat and m1:
        widgets.append(_bar(f"{_pp(m1)} by {_pp(cat)}", cat, m1))

    # Time trend
    if t and m0:
        widgets.append(_line(f"Long-Term Trend — {_pp(m0)}", t, m0))
    elif m2 and cat2:
        widgets.append(_stacked_bar(f"{_pp(m2)} across {_pp(cat2)}", cat2, m2))

    # Composition — donut over pie (shows both part and whole)
    comp_y = m2 or m1 or m0
    comp_x = cat2 or cat
    if comp_x and comp_y:
        widgets.append(_donut(f"Composition — {_pp(comp_y)} by {_pp(comp_x)}", comp_x, comp_y))

    return widgets


def _widgets_cohort_analysis(df: pd.DataFrame, p: DatasetProfile, ax: AxisSelector) -> list[dict]:
    """
    Analytical · Cohort Analysis  (bonus template — unlocked when time + category present)
    Story: "How do different groups perform over time?"
    Widgets: KPI → Stacked Bar (cohort vs metric) → Line (trend per period) → Heatmap
    """
    m0  = ax.metric(0)
    m1  = ax.metric(1)
    t   = ax.best_time
    cat = ax.best_cat

    widgets = []

    if m0:
        widgets.append(_build_kpi_card(df, m0, p.columns[m0]))

    if cat and m0:
        widgets.append(_stacked_bar(f"{_pp(m0)} by {_pp(cat)} Cohort", cat, m0))

    if t and m0:
        widgets.append(_line(f"{_pp(m0)} Trend by Period", t, m0))

    if t and cat and m0:
        widgets.append(_heatmap(
            f"Performance Heatmap — {_pp(cat)} × Time",
            t, cat, z=m0,
        ))
    elif m0 and m1:
        widgets.append(_scatter(f"{_pp(m0)} vs {_pp(m1)}", m0, m1))

    return widgets


def _widgets_financial_pnl(df: pd.DataFrame, p: DatasetProfile, ax: AxisSelector) -> list[dict]:
    """
    Strategic · Financial P&L  (unlocked for FINANCIAL domain)
    Story: "Total P&L → revenue vs cost → margin trend → waterfall"
    Widgets: KPI Card → Combo (revenue + cost) → Line (margin) → Waterfall
    """
    # Try to find revenue, cost, profit cols semantically
    def _find(patterns: list[str]) -> str | None:
        for col in p.metric_cols:
            for pat in patterns:
                if re.search(pat, col, re.I):
                    return col
        return None

    rev    = _find([r"revenue|sales|income"]) or ax.metric(0)
    cost   = _find([r"cost|expense|spend"])   or ax.metric(1)
    profit = _find([r"profit|margin|gain"])   or ax.metric(2)
    t      = ax.best_time
    cat    = ax.best_cat

    widgets = []

    # KPI — profit if available, else revenue
    primary = profit or rev
    if primary:
        widgets.append(_build_kpi_card(df, primary, p.columns[primary]))

    # Combo chart — revenue bars + cost line (classic P&L viz)
    if rev and cost and (t or cat):
        x = t or cat
        widgets.append(_combo(
            f"Revenue vs Cost — {_pp(x)}",
            x, rev, cost,
            bar_label=_pp(rev), line_label=_pp(cost),
        ))
    elif rev and (t or cat):
        widgets.append(_area(f"{_pp(rev)} Over Time", t or cat, rev))

    # Margin trend
    if profit and t:
        widgets.append(_line(f"Profit Margin Trend — {_pp(profit)}", t, profit,
                             annotation="Positive margin above zero line"))
    elif profit and cat:
        widgets.append(_bar(f"{_pp(profit)} by {_pp(cat)}", cat, profit))

    # Waterfall — great for P&L storytelling
    if cat and (profit or rev):
        widgets.append(_waterfall(
            f"Contribution Waterfall — {_pp(profit or rev)} by {_pp(cat)}",
            cat, profit or rev,
        ))

    return widgets


def _widgets_distribution_profiler(df: pd.DataFrame, p: DatasetProfile, ax: AxisSelector) -> list[dict]:
    """
    Analytical · Distribution Profiler  (unlocked when many numeric columns present)
    Story: "How is each key metric distributed? Any skew or outliers?"
    Widgets: KPI → Histogram → Box Plot → Scatter (outlier map)
    """
    m0   = ax.metric(0)
    m1   = ax.metric(1)
    dist = ax.distribution_col()
    cat  = ax.best_cat
    sp   = ax.best_scatter_pair()

    widgets = []

    if m0:
        widgets.append(_build_kpi_card(df, m0, p.columns[m0]))

    if dist:
        widgets.append(_histogram(
            f"Distribution of {_pp(dist)}",
            dist, dist,
            annotation=f"Skewness {p.columns[dist].skewness:.2f}",
        ))

    if cat and m0:
        n_u = p.columns.get(cat, ColProfile(cat, ColRole.CATEGORY, "O", 5, 0, False, False)).n_unique
        if n_u <= 15:
            widgets.append(_box(f"{_pp(m0)} Distribution by {_pp(cat)}", cat, m0))
        else:
            widgets.append(_bar(f"{_pp(m0)} by {_pp(cat)}", cat, m0))

    if sp:
        a, b = sp
        widgets.append(_scatter(f"Outlier Map — {_pp(a)} vs {_pp(b)}", a, b,
                                annotation="IQR-based outlier detection"))

    return widgets


# ============================================================================
# LAYOUT HINTS — 12-column responsive grid
# ============================================================================

def _layout_hint(sub_type: str, widget_count: int) -> dict:
    """
    Returns a CSS grid layout spec for the given subtype and widget count.
    Follows a deliberate visual rhythm: KPI always full-width on row 1,
    then charts fill the grid in meaningful proportions.
    """
    layouts: dict[str, list[dict]] = {
        "kpi_tracking": [
            {"index": 0, "col_start": 1, "col_span": 12, "row_span": 1},  # KPI
            {"index": 1, "col_start": 1, "col_span": 7,  "row_span": 2},  # Line (hero)
            {"index": 2, "col_start": 8, "col_span": 5,  "row_span": 2},  # Bar
        ],
        "executive_dashboard": [
            {"index": 0, "col_start": 1, "col_span": 12, "row_span": 1},
            {"index": 1, "col_start": 1, "col_span": 8,  "row_span": 2},  # Area (wide hero)
            {"index": 2, "col_start": 9, "col_span": 4,  "row_span": 2},  # Donut
            {"index": 3, "col_start": 1, "col_span": 12, "row_span": 2},  # Stacked Bar
        ],
        "daily_operations": [
            {"index": 0, "col_start": 1, "col_span": 12, "row_span": 1},
            {"index": 1, "col_start": 1, "col_span": 6,  "row_span": 2},
            {"index": 2, "col_start": 7, "col_span": 6,  "row_span": 2},
        ],
        "workflow_tracking": [
            {"index": 0, "col_start": 1, "col_span": 12, "row_span": 1},
            {"index": 1, "col_start": 1, "col_span": 7,  "row_span": 2},
            {"index": 2, "col_start": 8, "col_span": 5,  "row_span": 2},
        ],
        "ml_insights": [
            {"index": 0, "col_start": 1, "col_span": 12, "row_span": 1},
            {"index": 1, "col_start": 1, "col_span": 6,  "row_span": 2},  # Scatter
            {"index": 2, "col_start": 7, "col_span": 6,  "row_span": 2},  # Line
            {"index": 3, "col_start": 1, "col_span": 12, "row_span": 2},  # Histogram
        ],
        "deep_analysis": [
            {"index": 0, "col_start": 1, "col_span": 12, "row_span": 1},
            {"index": 1, "col_start": 1, "col_span": 6,  "row_span": 2},
            {"index": 2, "col_start": 7, "col_span": 6,  "row_span": 2},
            {"index": 3, "col_start": 1, "col_span": 8,  "row_span": 2},
            {"index": 4, "col_start": 9, "col_span": 4,  "row_span": 2},  # Donut (compact)
        ],
        "cohort_analysis": [
            {"index": 0, "col_start": 1, "col_span": 12, "row_span": 1},
            {"index": 1, "col_start": 1, "col_span": 6,  "row_span": 2},
            {"index": 2, "col_start": 7, "col_span": 6,  "row_span": 2},
            {"index": 3, "col_start": 1, "col_span": 12, "row_span": 3},  # Heatmap (wide)
        ],
        "financial_pnl": [
            {"index": 0, "col_start": 1, "col_span": 12, "row_span": 1},
            {"index": 1, "col_start": 1, "col_span": 8,  "row_span": 2},  # Combo (hero)
            {"index": 2, "col_start": 9, "col_span": 4,  "row_span": 2},
            {"index": 3, "col_start": 1, "col_span": 12, "row_span": 2},  # Waterfall
        ],
        "distribution_profiler": [
            {"index": 0, "col_start": 1, "col_span": 12, "row_span": 1},
            {"index": 1, "col_start": 1, "col_span": 6,  "row_span": 2},  # Histogram
            {"index": 2, "col_start": 7, "col_span": 6,  "row_span": 2},  # Box
            {"index": 3, "col_start": 1, "col_span": 12, "row_span": 2},  # Scatter
        ],
    }

    widgets = layouts.get(sub_type, [])
    # Trim to actual widget count so frontend doesn't render ghost slots
    widgets = [w for w in widgets if w["index"] < widget_count]
    return {"grid_cols": 12, "widgets": widgets}


# ============================================================================
# DATA QUALITY REPORT
# ============================================================================

def _data_quality_report(df: pd.DataFrame, p: DatasetProfile) -> dict:
    """
    Analyst-facing quality summary attached to every dashboard.
    Surfaces issues early so analysts know what to trust.
    """
    issues: list[dict] = []

    for col, cp in p.columns.items():
        if cp.null_pct > 0.30:
            issues.append({"column": col, "issue": "high_nulls",
                           "detail": f"{cp.null_pct:.0%} missing values"})
        if cp.is_numeric and abs(cp.skewness) > 2.0:
            issues.append({"column": col, "issue": "high_skew",
                           "detail": f"skewness = {cp.skewness:.2f} — consider log transform"})
        if cp.n_unique == 1:
            issues.append({"column": col, "issue": "zero_variance",
                           "detail": "constant value — not useful for analysis"})

    # Duplicate rows
    dup_count = int(df.duplicated().sum())
    if dup_count > 0:
        issues.append({"column": "__rows__", "issue": "duplicates",
                       "detail": f"{dup_count} duplicate rows detected"})

    overall_null_pct = df.isna().mean().mean()

    return {
        "overall_null_pct":   round(float(overall_null_pct), 4),
        "duplicate_rows":     dup_count,
        "issue_count":        len(issues),
        "issues":             issues,
        "quality_score":      _quality_score(overall_null_pct, dup_count, len(issues), len(df)),
    }


def _quality_score(null_pct: float, dups: int, issue_count: int, n_rows: int) -> str:
    score = 100
    score -= null_pct * 100 * 0.5
    score -= min(dups / max(n_rows, 1) * 100, 30)
    score -= issue_count * 3
    score = max(0, min(100, score))
    if score >= 85: return f"A ({score:.0f})"
    if score >= 70: return f"B ({score:.0f})"
    if score >= 55: return f"C ({score:.0f})"
    return f"D ({score:.0f})"


# ============================================================================
# CORRELATION LABEL HELPER
# ============================================================================

def _correlation_label(df: pd.DataFrame, a: str, b: str) -> str:
    try:
        r = df[[a, b]].corr(numeric_only=True).loc[a, b]
        return f"{r:.2f}"
    except Exception:
        return "n/a"


# ============================================================================
# MAIN TEMPLATE ENGINE
# ============================================================================

_SUBTYPE_REGISTRY: dict[str, tuple[str, ...]] = {
    # canonical name → aliases
    "kpi_tracking":           ("kpi tracking", "kpi_tracking", "kpi"),
    "executive_dashboard":    ("executive dashboard", "executive_dashboard", "executive"),
    "daily_operations":       ("daily operations", "daily_operations", "daily"),
    "workflow_tracking":      ("workflow tracking", "workflow_tracking", "workflow"),
    "ml_insights":            ("ml insights", "ml_insights", "ml"),
    "deep_analysis":          ("deep analysis", "deep_analysis", "deep"),
    "cohort_analysis":        ("cohort analysis", "cohort_analysis", "cohort"),
    "financial_pnl":          ("financial pnl", "financial_pnl", "financial", "pnl"),
    "distribution_profiler":  ("distribution profiler", "distribution_profiler", "distribution"),
}

_DEFAULTS: dict[str, str] = {
    "strategic":   "kpi_tracking",
    "operational": "daily_operations",
    "analytical":  "deep_analysis",
}

_DOMAIN_AUTO_SUBTYPES: dict[Domain, str] = {
    Domain.FINANCIAL:  "financial_pnl",
    Domain.ML_MODEL:   "ml_insights",
}

_SUBTYPE_BUILDERS = {
    "kpi_tracking":          _widgets_kpi_tracking,
    "executive_dashboard":   _widgets_executive_dashboard,
    "daily_operations":      _widgets_daily_operations,
    "workflow_tracking":     _widgets_workflow_tracking,
    "ml_insights":           _widgets_ml_insights,
    "deep_analysis":         _widgets_deep_analysis,
    "cohort_analysis":       _widgets_cohort_analysis,
    "financial_pnl":         _widgets_financial_pnl,
    "distribution_profiler": _widgets_distribution_profiler,
}


def _resolve_subtype(project_type: str, sub_type: str | None, domain: Domain) -> str:
    # 1. Explicit alias match
    if sub_type:
        needle = sub_type.lower().strip()
        for canonical, aliases in _SUBTYPE_REGISTRY.items():
            if needle in aliases or needle == canonical:
                return canonical

    # 2. Domain-aware auto-selection
    if not sub_type and domain in _DOMAIN_AUTO_SUBTYPES:
        return _DOMAIN_AUTO_SUBTYPES[domain]

    # 3. Project-type default
    return _DEFAULTS.get(project_type.lower().strip(), "kpi_tracking")


class DashboardTemplateEngine:
    """
    Stratify Dashboard Template Engine v2.

    Improvements over v1
    --------------------
    • DataProfiler infers column semantics (role, domain, stats) before building
    • AxisSelector picks chart axes based on cardinality / correlation / distribution
    • KPI cards carry analyst-grade signals: PoP delta, outlier count, quality flag
    • 9 templates (was 6) including Financial P&L, Cohort Analysis, Distribution Profiler
    • Chart vocabulary expanded: donut, box plot, waterfall, histogram, heatmap, combo, funnel
    • Data quality report attached to every output
    • Horizontal bars auto-selected for high-cardinality categories
    • Layout hints trimmed to actual widget count (no ghost slots)
    """

    @classmethod
    def generate(
        cls,
        df:           pd.DataFrame,
        schema:       dict   = None,
        profile:      dict   = None,
        project_type: str    = "strategic",
        sub_type:     str | None = None,
    ) -> dict:
        if df.empty:
            return {"error": "Empty DataFrame — nothing to visualise.", "charts": []}

        schema  = schema  or {}
        profile = profile or {}

        # 1. Full dataset profile
        data_profile = DataProfiler.profile(df)

        # 2. Resolve subtype (alias → canonical, domain-aware)
        st = _resolve_subtype(project_type, sub_type, data_profile.domain)

        # 3. Axis selector
        ax = AxisSelector(df, data_profile)

        # 4. Build widgets
        builder = _SUBTYPE_BUILDERS.get(st, _widgets_kpi_tracking)
        charts  = builder(df, data_profile, ax)

        # 5. Layout
        layout = _layout_hint(st, len(charts))

        # 6. Data quality report
        quality = _data_quality_report(df, data_profile)

        return {
            "charts":            charts,
            "dashboard_subtype": st,
            "project_type":      project_type,
            "layout_hint":       layout,
            "data_quality":      quality,
            "domain":            data_profile.domain.value,
            "summary": {
                "row_count":      data_profile.n_rows,
                "column_count":   data_profile.n_cols,
                "timestamp_cols": data_profile.timestamp_cols,
                "metric_cols":    data_profile.metric_cols[:8],
                "category_cols":  data_profile.category_cols[:6],
                "ratio_cols":     data_profile.ratio_cols,
                "target_cols":    data_profile.target_cols,
                "domain":         data_profile.domain.value,
                "metric_pairs":   data_profile.metric_pairs[:3],
            },
        }

    # ── Convenience: list all available templates ──────────────────────────
    @classmethod
    def available_subtypes(cls) -> list[str]:
        return list(_SUBTYPE_BUILDERS.keys())

    # ── Convenience: explain the detected profile ──────────────────────────
    @classmethod
    def explain(cls, df: pd.DataFrame) -> dict:
        p = DataProfiler.profile(df)
        return {
            "domain": p.domain.value,
            "columns": {
                col: {
                    "role":        cp.role.value,
                    "cardinality": cp.cardinality_class,
                    "null_pct":    f"{cp.null_pct:.0%}",
                    "skewness":    cp.skewness,
                }
                for col, cp in p.columns.items()
            },
            "metric_pairs":    p.metric_pairs,
            "suggested_charts": _DOMAIN_AUTO_SUBTYPES.get(p.domain, "kpi_tracking"),
        }


# ============================================================================
# SELF-TEST
# ============================================================================

if __name__ == "__main__":
    import json

    # ── Sample DataFrames representing different domains ───────────────────

    financial_df = pd.DataFrame({
        "Date":     pd.date_range("2024-01", periods=12, freq="ME"),
        "Region":   ["North", "South", "East", "West"] * 3,
        "Category": ["A", "B", "C"] * 4,
        "Revenue":  [12000, 15400, 9800, 18200, 21000, 13500, 16800, 19200, 11400, 22000, 25000, 17800],
        "Cost":     [8000,  9200, 6700, 11000, 12800,  8400, 10200, 11500,  7100, 13500, 15200, 10900],
        "Profit":   [4000,  6200, 3100,  7200,  8200,  5100,  6600,  7700,  4300,  8500,  9800,  6900],
        "Units":    [340,   480,  290,   610,   720,   430,   560,   640,   370,   740,   850,   580],
    })

    hr_df = pd.DataFrame({
        "Department":    ["Engineering", "Sales", "HR", "Marketing", "Finance"] * 4,
        "Headcount":     [45, 30, 12, 20, 15, 48, 28, 11, 22, 14, 50, 32, 13, 19, 16, 46, 29, 12, 21, 15],
        "Attrition_Pct": [0.08, 0.15, 0.05, 0.12, 0.06, 0.09, 0.14, 0.04, 0.13, 0.07,
                          0.07, 0.16, 0.06, 0.11, 0.05, 0.10, 0.13, 0.05, 0.12, 0.06],
        "Avg_Tenure":    [3.2, 2.1, 4.5, 2.8, 5.1, 3.4, 2.3, 4.8, 2.6, 5.3,
                          3.1, 2.0, 4.6, 2.9, 5.0, 3.3, 2.2, 4.7, 2.7, 5.2],
        "Salary_Band":   [85000, 72000, 62000, 75000, 90000] * 4,
        "Hire_Month":    pd.date_range("2024-01", periods=20, freq="ME"),
    })

    ml_df = pd.DataFrame({
        "feature_age":       [25, 32, 45, 28, 55, 38, 42, 29, 61, 34, 47, 52, 36, 23, 58],
        "feature_income":    [45000, 82000, 120000, 55000, 95000, 67000, 88000, 51000, 110000, 73000, 99000, 105000, 61000, 42000, 115000],
        "feature_score":     [0.65, 0.82, 0.91, 0.71, 0.88, 0.74, 0.85, 0.68, 0.93, 0.79, 0.87, 0.92, 0.76, 0.60, 0.90],
        "target":            [0, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 1, 0, 0, 1],
        "predict_proba":     [0.31, 0.78, 0.94, 0.42, 0.86, 0.71, 0.83, 0.39, 0.95, 0.80, 0.88, 0.91, 0.55, 0.28, 0.92],
        "model_epoch":       list(range(1, 16)),
    })

    test_cases = [
        (financial_df, "strategic",   "kpi_tracking",          "Financial · KPI Tracking"),
        (financial_df, "strategic",   "executive_dashboard",   "Financial · Executive Dashboard"),
        (financial_df, "strategic",   "financial_pnl",         "Financial · P&L (domain auto)"),
        (financial_df, "operational", "daily_operations",      "Financial · Daily Operations"),
        (financial_df, "operational", "workflow_tracking",     "Financial · Workflow Tracking"),
        (financial_df, "analytical",  "deep_analysis",         "Financial · Deep Analysis"),
        (financial_df, "analytical",  "cohort_analysis",       "Financial · Cohort Analysis"),
        (hr_df,        "operational", "daily_operations",      "HR · Daily Operations"),
        (hr_df,        "analytical",  "distribution_profiler", "HR · Distribution Profiler"),
        (ml_df,        "analytical",  "ml_insights",           "ML · Insights"),
        (ml_df,        "analytical",  None,                    "ML · Auto-detected subtype"),
    ]

    W = 70
    print("\n" + "═" * W)
    print("  STRATIFY DASHBOARD GENERATOR v2.0 — SELF-TEST")
    print("═" * W)

    for df_arg, pt, st, label in test_cases:
        result = DashboardTemplateEngine.generate(df=df_arg, project_type=pt, sub_type=st)
        kpis   = [c for c in result["charts"] if c["type"] == "kpi_card"]
        charts = [c for c in result["charts"] if c["type"] != "kpi_card"]
        q      = result["data_quality"]
        print(f"\n  ▸ {label}")
        print(f"    Subtype  : {result['dashboard_subtype']}")
        print(f"    Domain   : {result['domain']}")
        print(f"    Quality  : {q['quality_score']}  ({q['issue_count']} issues)")
        print(f"    Widgets  : {len(kpis)} KPI card{'s' if len(kpis)!=1 else ''}, {len(charts)} chart{'s' if len(charts)!=1 else ''}")
        for c in result["charts"]:
            tag = "★ KPI" if c["type"] == "kpi_card" else "     "
            pop = ""
            if c["type"] == "kpi_card" and c.get("pop_pct") is not None:
                arrow = "↑" if c["pop_pct"] >= 0 else "↓"
                pop = f"  {arrow}{abs(c['pop_pct'])}% PoP"
            print(f"    {tag}  [{c['type']:<22}]  {c.get('title','')}{pop}")

    # Explain profile
    print(f"\n{'═'*W}")
    print("  PROFILE EXPLAIN — Financial DataFrame")
    print(f"{'═'*W}")
    explain = DashboardTemplateEngine.explain(financial_df)
    print(json.dumps(explain, indent=4))

    print(f"\n  Available subtypes: {DashboardTemplateEngine.available_subtypes()}")
    print("═" * W + "\n")
