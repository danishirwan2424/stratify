"""
dashboard_orchestrator.py

Runs BarChartAnalyzer, PieChartAnalyzer, and LineGraphAnalyzer over a
dataframe, merges their candidates, and packs the winners into the grid
layout DashboardCanvas.tsx expects:

    { "widgets": [ { id, type, title, xAxis, yAxis, position: {x,y,w,h} } ] }
"""

from __future__ import annotations

import pandas as pd

from services.py_column_profiler import profile_dataframe
from services.py_chart_analyzers import (
    BarChartAnalyzer,
    PieChartAnalyzer,
    LineGraphAnalyzer,
    ChartCandidate,
)

# 🕒 STANDBY MODE: Pie and Line analyzers remain fully loaded in the background
_ANALYZERS = [BarChartAnalyzer(), PieChartAnalyzer(), LineGraphAnalyzer()]

# Grid packing constants -- match gridSpacing = 24 in DashboardCanvas.tsx
_GRID_COLUMNS = 30
_WIDGET_W = 15
_WIDGET_H = 11
_MARGIN = 2
_GUTTER = 1


def _rank_and_dedupe(candidates: list[ChartCandidate], max_widgets: int) -> list[ChartCandidate]:
    best_by_pair: dict[tuple[str, str], ChartCandidate] = {}
    for c in candidates:
        key = (c.x, c.y)
        if key not in best_by_pair or c.score > best_by_pair[key].score:
            best_by_pair[key] = c

    ranked = sorted(best_by_pair.values(), key=lambda c: c.score, reverse=True)
    return ranked[:max_widgets]


def _pack_layout(candidates: list[ChartCandidate]) -> list[dict]:
    widgets_per_row = max(_GRID_COLUMNS // (_WIDGET_W + _GUTTER), 1)
    widgets: list[dict] = []

    for idx, c in enumerate(candidates):
        row = idx // widgets_per_row
        col = idx % widgets_per_row
        x = _MARGIN + col * (_WIDGET_W + _GUTTER)
        y = _MARGIN + row * (_WIDGET_H + _GUTTER)

        widgets.append(
            {
                "id": f"w-{idx + 1}",
                "type": c.chart_type,
                "title": c.title,
                "xAxis": c.x,
                "yAxis": c.y,
                "position": {"x": x, "y": y, "w": _WIDGET_W, "h": _WIDGET_H},
            }
        )
    return widgets


def generate_dashboard_layout(df: pd.DataFrame, max_widgets: int = 6) -> list[dict]:
    if df is None or df.empty:
        return []

    profiles = profile_dataframe(df)

    all_candidates: list[ChartCandidate] = []
    for analyzer in _ANALYZERS:
        all_candidates.extend(analyzer.analyze(df, profiles))

    winners = _rank_and_dedupe(all_candidates, max_widgets)

    # 🛠️ BAR CHART EXCLUSIVE FILTER
    # Keep only bar charts to respect standby settings
    winners = [c for c in winners if c.chart_type == "bar"]

    # 🚨 EMERGENCY FALLBACK LAYER
    # Safely handle both object attribute schemas and raw dictionary schema outputs
    if not winners:
        raw_columns = {}
        if isinstance(profiles, dict) and "columns" in profiles:
            raw_columns = profiles["columns"]
        elif hasattr(profiles, "columns") and profiles.columns:
            raw_columns = profiles.columns
            if isinstance(raw_columns, bytes) or not hasattr(raw_columns, "items"):
                raw_columns = {}

        # Parse column structures securely
        if raw_columns:
            categorical_cols = [col for col, meta in raw_columns.items() if str(meta.get("data_type", "")).lower() in ["string", "category", "object"]]
            numeric_cols = [col for col, meta in raw_columns.items() if str(meta.get("data_type", "")).lower() in ["integer", "float", "numeric"]]
        else:
            # Absolute fallback: Extract directly from the DataFrame structure itself if profiles matchers failed
            categorical_cols = list(df.select_dtypes(include=["object", "category"]).columns)
            numeric_cols = list(df.select_dtypes(include=["number"]).columns)

        # Fallback to absolute sequential indexes if subsets remain completely empty
        if not categorical_cols and not df.empty:
            categorical_cols = list(df.columns)
        if not numeric_cols and not df.empty:
            numeric_cols = list(df.columns)

        if categorical_cols and numeric_cols:
            fallback_x = categorical_cols[0]
            fallback_y = numeric_cols[-1] if numeric_cols[-1] != fallback_x else numeric_cols[0]
            
            clean_title = f"{str(fallback_y).replace('_', ' ').title()} by {str(fallback_x).replace('_', ' ').title()}"
            
            fallback_candidate = ChartCandidate(
                chart_type="bar",
                title=clean_title,
                x=fallback_x,
                y=fallback_y,
                score=50.0
            )
            winners = [fallback_candidate]

    return _pack_layout(winners)