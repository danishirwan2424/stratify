"""
dashboard_generator.py
----------------------
Stratify – Professional Dashboard Template Engine
"""

from __future__ import annotations

import re
from typing import Any

import numpy as np
import pandas as pd


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _infer_date_col(df: pd.DataFrame) -> str | None:
    for col in df.columns:
        if pd.api.types.is_datetime64_any_dtype(df[col]):
            return col
        if re.search(r"(date|time|month|year|day|period|week)", col, re.I):
            return col
    return None


def _infer_numeric_cols(df: pd.DataFrame, exclude: list[str] | None = None) -> list[str]:
    exclude = exclude or []
    return [c for c in df.select_dtypes(include="number").columns if c not in exclude]


def _infer_category_cols(df: pd.DataFrame, exclude: list[str] | None = None) -> list[str]:
    exclude = exclude or []
    return [
        c for c in df.select_dtypes(include=["object", "category"]).columns
        if c not in exclude
    ]


def _kpi_value(df: pd.DataFrame, col: str) -> dict:
    series = pd.to_numeric(df[col], errors="coerce").dropna()
    if series.empty:
        return {"total": 0, "average": 0, "min": 0, "max": 0}
    return {
        "total":   round(float(series.sum()), 2),
        "average": round(float(series.mean()), 2),
        "min":     round(float(series.min()), 2),
        "max":     round(float(series.max()), 2),
    }


def _pretty(col: str) -> str:
    s = re.sub(r"([A-Z])", r" \1", col)
    s = re.sub(r"[_\-]+", " ", s)
    return s.strip().title()


# ---------------------------------------------------------------------------
# Widget builders
# ---------------------------------------------------------------------------

def _build_kpi(label: str, col: str, df: pd.DataFrame, icon: str = "📊") -> dict:
    stats = _kpi_value(df, col) if col in df.columns else {}
    return {
        "type":     "kpi_card",
        "title":    label,
        "column":   col,
        "icon":     icon,
        "stats":    stats,
        "value":    stats.get("total", 0),
        "average":  stats.get("average", 0),
        "required": True,
    }

def _build_line(title: str, x: str, y: str) -> dict:
    return {"type": "line_chart",        "title": title, "x": x, "y": y, "required": True}

def _build_bar(title: str, x: str, y: str) -> dict:
    return {"type": "bar_chart",         "title": title, "x": x, "y": y, "required": True}

def _build_pie(title: str, x: str, y: str) -> dict:
    return {"type": "pie_chart",         "title": title, "x": x, "y": y, "required": True}

def _build_area(title: str, x: str, y: str) -> dict:
    return {"type": "area_chart",        "title": title, "x": x, "y": y, "required": True}

def _build_scatter(title: str, x: str, y: str) -> dict:
    return {"type": "scatter_chart",     "title": title, "x": x, "y": y, "required": True}

def _build_stacked_bar(title: str, x: str, y: str) -> dict:
    return {"type": "stacked_bar_chart", "title": title, "x": x, "y": y, "required": True}


# ---------------------------------------------------------------------------
# KPI icon heuristics
# ---------------------------------------------------------------------------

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
}

def _icon_for(col: str) -> str:
    for pattern, icon in _ICON_MAP.items():
        if re.search(pattern, col, re.I):
            return icon
    return "📊"


# ---------------------------------------------------------------------------
# Template definitions
# ---------------------------------------------------------------------------

class DashboardTemplateEngine:

    SUBTYPE_ALIASES: dict[str, str] = {
        "kpi tracking":        "kpi_tracking",
        "kpi_tracking":        "kpi_tracking",
        "executive dashboard": "executive_dashboard",
        "executive_dashboard": "executive_dashboard",
        "executive":           "executive_dashboard",
        "daily operations":    "daily_operations",
        "daily_operations":    "daily_operations",
        "daily":               "daily_operations",
        "workflow tracking":   "workflow_tracking",
        "workflow_tracking":   "workflow_tracking",
        "workflow":            "workflow_tracking",
        "ml insights":         "ml_insights",
        "ml_insights":         "ml_insights",
        "ml":                  "ml_insights",
        "deep analysis":       "deep_analysis",
        "deep_analysis":       "deep_analysis",
        "deep":                "deep_analysis",
    }

    DEFAULTS: dict[str, str] = {
        "strategic":   "kpi_tracking",
        "operational": "daily_operations",
        "analytical":  "deep_analysis",
    }

    @classmethod
    def generate(
        cls,
        df: pd.DataFrame,
        schema: dict,
        profile: dict,
        project_type: str,
        sub_type: str | None = None,
    ) -> dict:

        pt     = project_type.lower().strip()
        st_raw = (sub_type or "").lower().strip()
        st     = cls.SUBTYPE_ALIASES.get(st_raw) or cls.DEFAULTS.get(pt, "kpi_tracking")

        date_col     = _infer_date_col(df)
        numeric_cols = _infer_numeric_cols(df, exclude=[date_col] if date_col else [])
        cat_cols     = _infer_category_cols(df)

        x_time = date_col or (cat_cols[0] if cat_cols else (df.columns[0] if len(df.columns) > 0 else "x"))
        x_cat  = cat_cols[0] if cat_cols else x_time
        x_cat2 = cat_cols[1] if len(cat_cols) > 1 else x_cat
        y1     = numeric_cols[0] if len(numeric_cols) > 0 else "value"
        y2     = numeric_cols[1] if len(numeric_cols) > 1 else y1
        y3     = numeric_cols[2] if len(numeric_cols) > 2 else y2

        builder = getattr(cls, f"_build_{st}", cls._build_kpi_tracking)
        charts  = builder(df, x_time, x_cat, x_cat2, y1, y2, y3, numeric_cols, cat_cols)

        return {
            "charts":            charts,
            "dashboard_subtype": st,
            "layout_hint":       cls._layout_hint(st),
            "summary": {
                "row_count":     len(df),
                "column_count":  len(df.columns),
                "date_column":   date_col,
                "numeric_cols":  numeric_cols[:6],
                "category_cols": cat_cols[:4],
            },
        }

    # ------------------------------------------------------------------ #
    #  Layout hints (12-column grid)                                       #
    # ------------------------------------------------------------------ #

    @classmethod
    def _layout_hint(cls, sub_type: str) -> dict:
        hints = {
            # 1 KPI (full width) + Line + Bar
            "kpi_tracking": {
                "grid_cols": 12,
                "widgets": [
                    {"index": 0, "col_start": 1, "col_span": 12, "row_span": 1},
                    {"index": 1, "col_start": 1, "col_span": 7,  "row_span": 2},
                    {"index": 2, "col_start": 8, "col_span": 5,  "row_span": 2},
                ],
            },
            # 1 KPI (full width) + Line + Pie + Stacked Bar
            "executive_dashboard": {
                "grid_cols": 12,
                "widgets": [
                    {"index": 0, "col_start": 1, "col_span": 12, "row_span": 1},
                    {"index": 1, "col_start": 1, "col_span": 8,  "row_span": 2},
                    {"index": 2, "col_start": 9, "col_span": 4,  "row_span": 2},
                    {"index": 3, "col_start": 1, "col_span": 12, "row_span": 2},
                ],
            },
            # 1 KPI (full width) + Bar + Area
            "daily_operations": {
                "grid_cols": 12,
                "widgets": [
                    {"index": 0, "col_start": 1, "col_span": 12, "row_span": 1},
                    {"index": 1, "col_start": 1, "col_span": 6,  "row_span": 2},
                    {"index": 2, "col_start": 7, "col_span": 6,  "row_span": 2},
                ],
            },
            # 1 KPI (full width) + Stacked Bar + Line
            "workflow_tracking": {
                "grid_cols": 12,
                "widgets": [
                    {"index": 0, "col_start": 1, "col_span": 12, "row_span": 1},
                    {"index": 1, "col_start": 1, "col_span": 7,  "row_span": 2},
                    {"index": 2, "col_start": 8, "col_span": 5,  "row_span": 2},
                ],
            },
            # 1 KPI (full width) + Scatter + Line
            "ml_insights": {
                "grid_cols": 12,
                "widgets": [
                    {"index": 0, "col_start": 1, "col_span": 12, "row_span": 1},
                    {"index": 1, "col_start": 1, "col_span": 6,  "row_span": 2},
                    {"index": 2, "col_start": 7, "col_span": 6,  "row_span": 2},
                ],
            },
            # 1 KPI (full width) + Scatter + Bar + Line + Pie
            "deep_analysis": {
                "grid_cols": 12,
                "widgets": [
                    {"index": 0, "col_start": 1, "col_span": 12, "row_span": 1},
                    {"index": 1, "col_start": 1, "col_span": 6,  "row_span": 2},
                    {"index": 2, "col_start": 7, "col_span": 6,  "row_span": 2},
                    {"index": 3, "col_start": 1, "col_span": 6,  "row_span": 2},
                    {"index": 4, "col_start": 7, "col_span": 6,  "row_span": 2},
                ],
            },
        }
        return hints.get(sub_type, {"grid_cols": 12, "widgets": []})

    # ------------------------------------------------------------------ #
    #  Template 1 — Strategic: KPI Tracking                               #
    #  1 KPI Card · 1 Line Chart · 1 Bar Chart                            #
    # ------------------------------------------------------------------ #

    @classmethod
    def _build_kpi_tracking(cls, df, x_time, x_cat, x_cat2, y1, y2, y3, numeric_cols, cat_cols):
        return [
            _build_kpi(f"Total {_pretty(y1)}", y1, df, _icon_for(y1)),
            _build_line(f"{_pretty(y1)} Performance Trend Over Time", x_time, y1),
            _build_bar(f"{_pretty(y2)} by {_pretty(x_cat)}", x_cat, y2),
        ]

    # ------------------------------------------------------------------ #
    #  Template 2 — Strategic: Executive Dashboard                        #
    #  1 KPI Card · 1 Line Chart · 1 Pie Chart · 1 Stacked Bar Chart     #
    # ------------------------------------------------------------------ #

    @classmethod
    def _build_executive_dashboard(cls, df, x_time, x_cat, x_cat2, y1, y2, y3, numeric_cols, cat_cols):
        return [
            _build_kpi(f"Total {_pretty(y1)}", y1, df, _icon_for(y1)),
            _build_line(f"Business Growth — {_pretty(y1)} Over Time", x_time, y1),
            _build_pie(f"{_pretty(y2)} Distribution by {_pretty(x_cat)}", x_cat, y2),
            _build_stacked_bar(f"{_pretty(y3)} Comparison Across {_pretty(x_cat2)}", x_cat2, y3),
        ]

    # ------------------------------------------------------------------ #
    #  Template 3 — Operational: Daily Operations                         #
    #  1 KPI Card · 1 Bar Chart · 1 Area Chart                           #
    # ------------------------------------------------------------------ #

    @classmethod
    def _build_daily_operations(cls, df, x_time, x_cat, x_cat2, y1, y2, y3, numeric_cols, cat_cols):
        return [
            _build_kpi(f"Total {_pretty(y1)}", y1, df, _icon_for(y1)),
            _build_bar(f"Operational {_pretty(y1)} by {_pretty(x_cat)}", x_cat, y1),
            _build_area(f"{_pretty(y2)} Activity Trend", x_time, y2),
        ]

    # ------------------------------------------------------------------ #
    #  Template 4 — Operational: Workflow Tracking                        #
    #  1 KPI Card · 1 Stacked Bar Chart · 1 Line Chart                   #
    # ------------------------------------------------------------------ #

    @classmethod
    def _build_workflow_tracking(cls, df, x_time, x_cat, x_cat2, y1, y2, y3, numeric_cols, cat_cols):
        return [
            _build_kpi(f"Total {_pretty(y1)}", y1, df, "📋"),
            _build_stacked_bar(f"Workflow Stage Breakdown by {_pretty(x_cat)}", x_cat, y1),
            _build_line(f"Task Completion Rate — {_pretty(y2)} Trend", x_time, y2),
        ]

    # ------------------------------------------------------------------ #
    #  Template 5 — Analytical: ML Insights                               #
    #  1 KPI Card · 1 Scatter Chart · 1 Line Chart                       #
    # ------------------------------------------------------------------ #

    @classmethod
    def _build_ml_insights(cls, df, x_time, x_cat, x_cat2, y1, y2, y3, numeric_cols, cat_cols):
        x_scatter = numeric_cols[0] if len(numeric_cols) > 0 else x_time
        y_scatter = numeric_cols[1] if len(numeric_cols) > 1 else y1
        return [
            _build_kpi(f"Model {_pretty(y1)} Score", y1, df, "🤖"),
            _build_scatter(f"Feature Correlation — {_pretty(x_scatter)} vs {_pretty(y_scatter)}", x_scatter, y_scatter),
            _build_line(f"Forecast Trend — {_pretty(y1)} Predictions", x_time, y1),
        ]

    # ------------------------------------------------------------------ #
    #  Template 6 — Analytical: Deep Analysis                             #
    #  1 KPI Card · 1 Scatter · 1 Bar · 1 Line · 1 Pie                  #
    # ------------------------------------------------------------------ #

    @classmethod
    def _build_deep_analysis(cls, df, x_time, x_cat, x_cat2, y1, y2, y3, numeric_cols, cat_cols):
        x_scatter = numeric_cols[0] if len(numeric_cols) > 0 else x_time
        y_scatter = numeric_cols[1] if len(numeric_cols) > 1 else y1
        return [
            _build_kpi(f"Total {_pretty(y1)}", y1, df, _icon_for(y1)),
            _build_scatter(f"Correlation Analysis — {_pretty(x_scatter)} vs {_pretty(y_scatter)}", x_scatter, y_scatter),
            _build_bar(f"{_pretty(y2)} Breakdown by {_pretty(x_cat)}", x_cat, y2),
            _build_line(f"Long-Term Trend — {_pretty(y1)} Over Time", x_time, y1),
            _build_pie(f"Composition Analysis — {_pretty(y3)} by {_pretty(x_cat2)}", x_cat2, y3),
        ]


# ---------------------------------------------------------------------------
# Sanity check
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    import json

    sample_df = pd.DataFrame({
        "Date":     pd.date_range("2024-01", periods=12, freq="ME"),
        "Region":   ["North", "South", "East", "West"] * 3,
        "Category": ["A", "B", "C", "A", "B", "C", "A", "B", "C", "A", "B", "C"],
        "Revenue":  [12000, 15400, 9800, 18200, 21000, 13500, 16800, 19200, 11400, 22000, 25000, 17800],
        "Cost":     [8000,  9200, 6700, 11000, 12800,  8400, 10200, 11500,  7100, 13500, 15200, 10900],
        "Profit":   [4000,  6200, 3100,  7200,  8200,  5100,  6600,  7700,  4300,  8500,  9800,  6900],
        "Units":    [340,   480,  290,   610,   720,   430,   560,   640,   370,   740,   850,   580],
    })

    templates = [
        ("strategic",   "kpi_tracking"),
        ("strategic",   "executive_dashboard"),
        ("operational", "daily_operations"),
        ("operational", "workflow_tracking"),
        ("analytical",  "ml_insights"),
        ("analytical",  "deep_analysis"),
    ]

    for project_type, sub_type in templates:
        result = DashboardTemplateEngine.generate(
            df=sample_df, schema={}, profile={},
            project_type=project_type, sub_type=sub_type,
        )
        print(f"\n{'='*55}")
        print(f"  {project_type.upper()} → {sub_type.replace('_', ' ').title()}")
        print(f"{'='*55}")
        kpis   = [c for c in result["charts"] if c["type"] == "kpi_card"]
        charts = [c for c in result["charts"] if c["type"] != "kpi_card"]
        print(f"  KPI Cards : {len(kpis)}")
        print(f"  Charts    : {len(charts)}")
        for c in result["charts"]:
            tag = "★ KPI" if c["type"] == "kpi_card" else "    "
            print(f"  {tag}  [{c['type']:<22}]  {c['title']}")
