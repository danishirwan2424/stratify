from __future__ import annotations

import logging
from typing import Any

from python.core.chart_recommender import ChartRecommender

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# DESIGN TOKENS
# ---------------------------------------------------------------------------

PALETTE = [
    "#6366F1",  # indigo
    "#06B6D4",  # cyan
    "#10B981",  # emerald
    "#F59E0B",  # amber
    "#EF4444",  # red
    "#8B5CF6",  # violet
    "#F97316",  # orange
    "#14B8A6",  # teal
]

FONT_FAMILY = "'DM Sans', 'Segoe UI', sans-serif"

THEME = {
    "palette":     PALETTE,
    "font_family": FONT_FAMILY,
    "background":  "#0F1117",
    "surface":     "#1A1D2E",
    "border":      "rgba(255,255,255,0.08)",
}

# ---------------------------------------------------------------------------
# CHART PRIORITY MAPS
# Strategic  : KPI → Line → Area → Bar → Pie → Executive Summary
# Operational: KPI → Bar → Stacked Bar → Line → Status → Record Count → Table
# Analytical : Scatter → KPI → Line → Area → Heatmap
# ---------------------------------------------------------------------------

_PRIORITY_STRATEGIC: dict[str, int] = {
    "kpi_card":           1,
    "line_chart":         2,
    "area_chart":         3,
    "bar_chart":          4,
    "pie_chart":          5,
    "executive_summary":  6,
    "stacked_bar_chart":  7,
    "scatter_chart":      8,
}

_PRIORITY_OPERATIONAL: dict[str, int] = {
    "kpi_card":           1,
    "bar_chart":          2,
    "stacked_bar_chart":  3,
    "line_chart":         4,
    "status_summary":     5,
    "record_count":       6,
    "table":              7,
    "pie_chart":          8,
    "scatter_chart":      9,
    "area_chart":         10,
}

_PRIORITY_ANALYTICAL: dict[str, int] = {
    "scatter_chart":      1,
    "kpi_card":           2,
    "line_chart":         3,
    "area_chart":         4,
    "heatmap":            5,
    "bar_chart":          6,
    "stacked_bar_chart":  7,
    "pie_chart":          8,
}

# Human-readable reasoning per chart type
_CHART_REASONS: dict[str, str] = {
    "kpi_card":           "Summary metric card — always first for at-a-glance performance.",
    "line_chart":         "Time-series data detected. Trend visualisation recommended.",
    "area_chart":         "Trend and cumulative volume emphasised together.",
    "bar_chart":          "Categorical comparison detected. Bar chart recommended.",
    "stacked_bar_chart":  "Categorical data with subcategories detected.",
    "pie_chart":          "Part-to-whole relationship detected (≤ 6 categories).",
    "scatter_chart":      "Multiple numeric variables detected — correlation analysis recommended.",
    "heatmap":            "Multiple metrics (≥ 3) detected — correlation heatmap recommended.",
    "executive_summary":  "High-level narrative summary for executive stakeholders.",
    "table":              "Row-level operational records for granular monitoring.",
    "status_summary":     "Real-time status overview for operational monitoring.",
    "record_count":       "Total record count for operational awareness.",
}

# Charts ChartRecommender is allowed to add per dashboard type.
_ALLOWED_RECOMMENDED: dict[str, set[str]] = {
    "strategic":   {"line_chart", "area_chart", "bar_chart", "pie_chart"},
    "operational": {"bar_chart", "stacked_bar_chart", "line_chart"},
    "analytical":  {"scatter_chart", "line_chart", "area_chart"},
}

_MAX_SUPPLEMENTAL = 3  # cap on how many recommender charts can be added


# ---------------------------------------------------------------------------
# SHARED HELPERS
# ---------------------------------------------------------------------------

def _priority_map(dashboard_type: str) -> dict[str, int]:
    return {
        "strategic":   _PRIORITY_STRATEGIC,
        "operational": _PRIORITY_OPERATIONAL,
        "analytical":  _PRIORITY_ANALYTICAL,
    }.get(dashboard_type, _PRIORITY_STRATEGIC)


def _reason(chart_type: str) -> str:
    return _CHART_REASONS.get(chart_type, f"Included for {chart_type} visualisation.")


def _make_kpi(metric: str, title: str | None = None) -> dict[str, Any]:
    return {
        "type":     "kpi_card",
        "metric":   metric,
        "title":    title or f"Total {metric}",
        "required": True,
        "reason":   _reason("kpi_card"),
        "style": {
            "icon":       "trending_up",
            "color":      PALETTE[0],
            "background": "rgba(99,102,241,0.12)",
            "border":     f"1px solid {PALETTE[0]}40",
        },
    }


def _apply_style(chart: dict[str, Any]) -> dict[str, Any]:
    """Inject global visual defaults into a chart spec (non-destructive)."""
    chart.setdefault("style", {})
    chart["style"].setdefault("palette",     PALETTE)
    chart["style"].setdefault("font_family", FONT_FAMILY)
    chart["style"].setdefault("background",  "#1A1D2E")
    chart["style"].setdefault("border",      "rgba(255,255,255,0.08)")
    return chart


def _set_priority(chart: dict[str, Any], pmap: dict[str, int]) -> dict[str, Any]:
    chart["priority"] = pmap.get(chart["type"], 999)
    return chart


def _deduplicate(charts: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Keep the first (required) occurrence of each chart type."""
    seen: set[str] = set()
    out: list[dict[str, Any]] = []
    for chart in charts:
        if chart["type"] not in seen:
            seen.add(chart["type"])
            out.append(chart)
    return out


# ---------------------------------------------------------------------------
# STRATEGIC DASHBOARD BUILDER
# Purpose : Executives, founders, decision-makers.
# Focus   : Growth trends, market distribution, long-term performance.
# Required: KPI → Line → Area → Bar → Pie
# ---------------------------------------------------------------------------

def _build_strategic(
    metrics: list[str],
    dimensions: list[str],
    priority_metric: str,
    has_time: bool,
    category_count: int,
) -> tuple[list[dict[str, Any]], list[str], list[str]]:
    charts: list[dict[str, Any]] = []
    reasoning: list[str] = []
    insights: list[str] = []

    dimension = dimensions[0] if dimensions else None

    # 1. KPI Card
    charts.append(_make_kpi(priority_metric))
    reasoning.append(f"[Required] kpi_card: {_reason('kpi_card')}")

    # 2. Line Chart — long-term growth trend
    charts.append({
        "type":     "line_chart",
        "metric":   priority_metric,
        "title":    f"{priority_metric} Growth Trend",
        "subtitle": "Long-term performance trajectory",
        "required": True,
        "reason":   _reason("line_chart"),
    })
    reasoning.append(f"[Required] line_chart: {_reason('line_chart')}")

    # 3. Area Chart — volume + trend emphasis
    charts.append({
        "type":     "area_chart",
        "metric":   priority_metric,
        "title":    f"{priority_metric} Cumulative Volume",
        "subtitle": "Trend and volume over time",
        "required": True,
        "reason":   _reason("area_chart"),
    })
    reasoning.append(f"[Required] area_chart: {_reason('area_chart')}")

    # 4. Bar Chart — segment comparison
    charts.append({
        "type":      "bar_chart",
        "metric":    priority_metric,
        "dimension": dimension,
        "title":     f"{priority_metric} by {dimension}" if dimension else f"{priority_metric} by Segment",
        "subtitle":  "Performance across business segments",
        "required":  True,
        "reason":    _reason("bar_chart"),
    })
    reasoning.append(f"[Required] bar_chart: {_reason('bar_chart')}")

    # 5. Pie Chart — market share / distribution (≤ 6 categories only)
    if dimension and 0 < category_count <= 6:
        charts.append({
            "type":      "pie_chart",
            "metric":    priority_metric,
            "dimension": dimension,
            "title":     f"{priority_metric} Market Share",
            "subtitle":  f"Proportional distribution by {dimension}",
            "required":  True,
            "reason":    _reason("pie_chart"),
        })
        reasoning.append(f"[Required] pie_chart: {_reason('pie_chart')}")
    elif category_count > 6:
        reasoning.append(
            f"[Skipped] pie_chart: {category_count} categories exceed the ≤ 6 limit — "
            "bar_chart covers this comparison."
        )
    else:
        reasoning.append(
            "[Skipped] pie_chart: No categorical dimension with known cardinality available."
        )

    # 6. Executive Summary — multi-metric narrative (optional)
    if len(metrics) > 1:
        charts.append({
            "type":     "executive_summary",
            "title":    "Executive Overview",
            "subtitle": "Aggregated KPI narrative for leadership",
            "metrics":  metrics[:5],
            "required": False,
            "reason":   _reason("executive_summary"),
        })
        reasoning.append(f"[Optional] executive_summary: {_reason('executive_summary')}")

    # Insights
    insights.append(
        "Strategic dashboard emphasises executive KPIs, growth trends, and market distribution."
    )
    if has_time:
        insights.append(
            "Time dimension detected — line and area charts reflect chronological growth trajectory."
        )
    if len(metrics) > 1:
        insights.append(
            f"{len(metrics)} metrics found — executive summary will consolidate all key figures."
        )

    return charts, reasoning, insights


# ---------------------------------------------------------------------------
# OPERATIONAL DASHBOARD BUILDER
# Purpose : Daily ops, process monitoring, real-time activity.
# Focus   : Status monitoring, workflow tracking, bottleneck detection.
# Required: KPI → Bar → Stacked Bar → Line
# ---------------------------------------------------------------------------

def _build_operational(
    metrics: list[str],
    dimensions: list[str],
    priority_metric: str,
    has_time: bool,
    category_count: int,
) -> tuple[list[dict[str, Any]], list[str], list[str]]:
    charts: list[dict[str, Any]] = []
    reasoning: list[str] = []
    insights: list[str] = []

    dimension     = dimensions[0] if dimensions else None
    sub_dimension = dimensions[1] if len(dimensions) > 1 else dimension

    # 1. KPI Card — live operational pulse
    charts.append(_make_kpi(priority_metric, f"{priority_metric} — Today"))
    reasoning.append(f"[Required] kpi_card: {_reason('kpi_card')}")

    # 2. Bar Chart — category-level operational performance
    charts.append({
        "type":      "bar_chart",
        "metric":    priority_metric,
        "dimension": dimension,
        "title":     f"{priority_metric} by {dimension}" if dimension else f"{priority_metric} by Process",
        "subtitle":  "Operational performance comparison by category",
        "required":  True,
        "reason":    _reason("bar_chart"),
    })
    reasoning.append(f"[Required] bar_chart: {_reason('bar_chart')}")

    # 3. Stacked Bar Chart — subcategory composition / bottleneck visibility
    charts.append({
        "type":          "stacked_bar_chart",
        "metric":        priority_metric,
        "dimension":     dimension,
        "sub_dimension": sub_dimension,
        "title":         f"{priority_metric} Composition by Subcategory",
        "subtitle":      "Process breakdown and bottleneck identification",
        "required":      True,
        "reason":        _reason("stacked_bar_chart"),
    })
    reasoning.append(f"[Required] stacked_bar_chart: {_reason('stacked_bar_chart')}")

    # 4. Line Chart — activity throughput over time
    charts.append({
        "type":     "line_chart",
        "metric":   priority_metric,
        "title":    f"{priority_metric} Activity Over Time",
        "subtitle": "Workflow volume and throughput monitoring",
        "required": True,
        "reason":   _reason("line_chart"),
    })
    reasoning.append(f"[Required] line_chart: {_reason('line_chart')}")

    # 5. Status Summary — real-time process health (optional)
    charts.append({
        "type":     "status_summary",
        "title":    "Operations Health Overview",
        "subtitle": "Live status across all monitored processes",
        "metrics":  metrics[:4],
        "required": False,
        "reason":   _reason("status_summary"),
    })
    reasoning.append(f"[Optional] status_summary: {_reason('status_summary')}")

    # 6. Record Count — data volume awareness (optional)
    charts.append({
        "type":     "record_count",
        "title":    "Total Records Processed",
        "subtitle": "Aggregate operational data volume",
        "metric":   priority_metric,
        "required": False,
        "reason":   _reason("record_count"),
    })
    reasoning.append(f"[Optional] record_count: {_reason('record_count')}")

    # 7. Table — granular row-level drill-down (optional)
    charts.append({
        "type":     "table",
        "title":    "Operational Records",
        "subtitle": "Row-level monitoring and audit log",
        "columns":  (metrics + dimensions)[:6],
        "required": False,
        "reason":   _reason("table"),
    })
    reasoning.append(f"[Optional] table: {_reason('table')}")

    # Insights
    insights.append(
        "Operational dashboard focuses on real-time monitoring, workflow throughput, "
        "and process bottleneck detection."
    )
    if has_time:
        insights.append(
            "Time dimension detected — line chart reflects activity throughput over time."
        )
    if len(dimensions) < 2:
        insights.append(
            "Only one categorical dimension found — stacked bar chart uses the same dimension "
            "for grouping and stacking. Add a second dimension for richer composition analysis."
        )

    return charts, reasoning, insights


# ---------------------------------------------------------------------------
# ANALYTICAL DASHBOARD BUILDER
# Purpose : Data scientists, analysts, exploratory research.
# Focus   : Correlations, outliers, distributions, pattern discovery.
# Required: Scatter → KPI → Line → Area
# ---------------------------------------------------------------------------

def _build_analytical(
    metrics: list[str],
    dimensions: list[str],
    priority_metric: str,
    has_time: bool,
    category_count: int,
) -> tuple[list[dict[str, Any]], list[str], list[str]]:
    charts: list[dict[str, Any]] = []
    reasoning: list[str] = []
    insights: list[str] = []

    dimension = dimensions[0] if dimensions else None

    # 1. Scatter Chart — primary correlation (needs ≥ 2 metrics)
    if len(metrics) >= 2:
        charts.append({
            "type":     "scatter_chart",
            "x":        metrics[0],
            "y":        metrics[1],
            "color_by": dimension,
            "title":    f"{metrics[0]} vs {metrics[1]}",
            "subtitle": "Primary correlation and outlier detection",
            "required": True,
            "reason":   _reason("scatter_chart"),
        })
        reasoning.append(f"[Required] scatter_chart: {_reason('scatter_chart')}")
    else:
        reasoning.append(
            f"[Skipped] scatter_chart: Requires ≥ 2 numeric metrics — only {len(metrics)} found."
        )

    # 2. KPI Card — anchor summary
    charts.append(_make_kpi(priority_metric, f"{priority_metric} — Summary"))
    reasoning.append(f"[Required] kpi_card: {_reason('kpi_card')}")

    # 3. Line Chart — temporal or index-based pattern detection
    charts.append({
        "type":     "line_chart",
        "metric":   priority_metric,
        "title":    f"{priority_metric} Trend Analysis",
        "subtitle": "Pattern detection over time or sequence index",
        "required": True,
        "reason":   _reason("line_chart"),
    })
    reasoning.append(f"[Required] line_chart: {_reason('line_chart')}")

    # 4. Area Chart — cumulative volume / distribution shape
    charts.append({
        "type":     "area_chart",
        "metric":   priority_metric,
        "title":    f"{priority_metric} Distribution Shape",
        "subtitle": "Cumulative volume and accumulation pattern",
        "required": True,
        "reason":   _reason("area_chart"),
    })
    reasoning.append(f"[Required] area_chart: {_reason('area_chart')}")

    # 5. Heatmap — multi-metric correlation matrix (needs ≥ 3 metrics)
    if len(metrics) >= 3:
        charts.append({
            "type":     "heatmap",
            "metrics":  metrics[:6],
            "title":    "Correlation Heatmap",
            "subtitle": f"Pairwise relationships across {min(len(metrics), 6)} metrics",
            "required": False,
            "reason":   _reason("heatmap"),
        })
        reasoning.append(f"[Optional] heatmap: {_reason('heatmap')}")
    else:
        reasoning.append(
            f"[Skipped] heatmap: Requires ≥ 3 metrics — only {len(metrics)} found."
        )

    # 6. Secondary Scatter — additional metric pair exploration (needs ≥ 3 metrics)
    if len(metrics) >= 3:
        charts.append({
            "type":     "scatter_chart",
            "x":        metrics[0],
            "y":        metrics[2],
            "color_by": dimension,
            "title":    f"{metrics[0]} vs {metrics[2]}",
            "subtitle": "Secondary correlation exploration",
            "required": False,
            "reason":   "Additional metric pair for deeper correlation exploration.",
        })
        reasoning.append(
            f"[Optional] scatter_chart ({metrics[0]} vs {metrics[2]}): "
            "Second metric pair for extended correlation analysis."
        )

    # Insights
    insights.append(
        "Analytical dashboard prioritises correlation discovery, outlier detection, "
        "and multi-metric pattern analysis."
    )
    if len(metrics) < 2:
        insights.append(
            "Warning: scatter chart requires ≥ 2 metrics; heatmap requires ≥ 3. "
            "Provide additional numeric columns for full analytical capability."
        )
    if has_time:
        insights.append(
            "Time dimension detected — line and area charts reflect temporal patterns and trends."
        )
    if len(metrics) >= 3:
        insights.append(
            f"{len(metrics)} metrics found — correlation heatmap will expose "
            "pairwise relationships across all key variables."
        )

    return charts, reasoning, insights


# ---------------------------------------------------------------------------
# MAIN CLASS
# ---------------------------------------------------------------------------

class DashboardGenerator:
    """
    Generates a type-specific dashboard blueprint from a DataFrame and schema.

    Each dashboard type (strategic / operational / analytical) has its own
    dedicated builder function that produces a DISTINCT chart selection,
    tailored titles, subtitles, and insights.  No two dashboard types share
    the same chart list.

    Blueprint output keys
    ---------------------
    dashboard_type  : str
    theme           : dict   — global visual design tokens
    selected_charts : list   — ordered chart specs (type, title, subtitle,
                               reason, priority, required, style)
    chart_priority  : list   — [{priority, type, title, required}, …]
    reasoning       : list   — explanation for every included/skipped chart
    insights        : list   — domain-specific contextual observations
    """

    _BUILDERS = {
        "strategic":   _build_strategic,
        "operational": _build_operational,
        "analytical":  _build_analytical,
    }

    @staticmethod
    def generate(
        df,
        schema: dict,
        profile: dict,
        dashboard_type: str,
    ) -> dict[str, Any]:
        """
        Parameters
        ----------
        df             : pandas DataFrame (passed to ChartRecommender)
        schema         : {
                           metric         : list[str],
                           dimension      : list[str],
                           time           : str | None,
                           priority_metric: str | None,
                           category_count : int,        # cardinality of first dimension
                         }
        profile        : dataset characteristics (row_count, sparsity, …)
        dashboard_type : 'strategic' | 'operational' | 'analytical'
        """
        metrics         = schema.get("metric", [])
        dimensions      = schema.get("dimension", [])
        has_time        = bool(schema.get("time"))
        category_count  = int(schema.get("category_count", 0))
        priority_metric = schema.get("priority_metric") or (metrics[0] if metrics else None)

        # Guard — no metrics
        if not metrics or not priority_metric:
            return {
                "dashboard_type":  dashboard_type,
                "theme":           THEME,
                "selected_charts": [],
                "chart_priority":  [],
                "reasoning":       ["No numeric metrics found — cannot generate charts."],
                "insights":        [],
            }

        # Guard — unknown type
        if dashboard_type not in DashboardGenerator._BUILDERS:
            return {
                "dashboard_type":  dashboard_type,
                "theme":           THEME,
                "selected_charts": [],
                "chart_priority":  [],
                "reasoning": [
                    f"Unknown dashboard type '{dashboard_type}'. "
                    f"Supported: {list(DashboardGenerator._BUILDERS)}."
                ],
                "insights": [],
            }

        pmap = _priority_map(dashboard_type)

        # ------------------------------------------------------------------
        # STEP 1 — Type-specific chart builder
        # ------------------------------------------------------------------
        builder = DashboardGenerator._BUILDERS[dashboard_type]
        charts, reasoning, insights = builder(
            metrics         = metrics,
            dimensions      = dimensions,
            priority_metric = priority_metric,
            has_time        = has_time,
            category_count  = category_count,
        )

        # ------------------------------------------------------------------
        # STEP 2 — ChartRecommender supplements (filtered, capped)
        # ------------------------------------------------------------------
        allowed = _ALLOWED_RECOMMENDED.get(dashboard_type, set())
        if allowed and df is not None:
            try:
                recommended = ChartRecommender.recommend(df)
            except Exception as exc:
                logger.warning("ChartRecommender failed: %s", exc)
                recommended = []

            existing_types  = {c["type"] for c in charts}
            supplemental    = 0

            for rec in recommended:
                if supplemental >= _MAX_SUPPLEMENTAL:
                    break
                ctype = rec.get("type")
                if ctype in allowed and ctype not in existing_types:
                    rec["reason"]   = _CHART_REASONS.get(
                        ctype, f"Recommended for {dashboard_type} dashboard."
                    )
                    rec["required"] = False
                    charts.append(rec)
                    existing_types.add(ctype)
                    reasoning.append(f"[Recommended] {ctype}: {rec['reason']}")
                    supplemental += 1

        # ------------------------------------------------------------------
        # STEP 3 — Deduplicate → priorities → styles → sort
        # ------------------------------------------------------------------
        charts = _deduplicate(charts)
        charts = [_set_priority(c, pmap) for c in charts]
        charts = [_apply_style(c) for c in charts]
        charts.sort(key=lambda c: c["priority"])

        # ------------------------------------------------------------------
        # STEP 4 — Compact priority summary
        # ------------------------------------------------------------------
        chart_priority = [
            {
                "priority": c["priority"],
                "type":     c["type"],
                "title":    c.get("title", ""),
                "required": c.get("required", False),
            }
            for c in charts
        ]

        return {
            "dashboard_type":  dashboard_type,
            "theme":           THEME,
            "selected_charts": charts,
            "chart_priority":  chart_priority,
            "reasoning":       reasoning,
            "insights":        insights,
        }
