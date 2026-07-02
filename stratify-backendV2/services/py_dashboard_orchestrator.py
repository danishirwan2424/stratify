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

    return sorted(best_by_pair.values(), key=lambda c: c.score, reverse=True)[:max_widgets]


def _pack_layout(candidates: list[dict]) -> list[dict]:
    """Packs widget specifications into grid coordinates sequentially."""
    widgets_per_row = max(_GRID_COLUMNS // (_WIDGET_W + _GUTTER), 1)
    packed_widgets: list[dict] = []

    for idx, widget_config in enumerate(candidates):
        row = idx // widgets_per_row
        col = idx % widgets_per_row
        x = _MARGIN + col * (_WIDGET_W + _GUTTER)
        y = _MARGIN + row * (_WIDGET_H + _GUTTER)

        widget_config["id"] = f"w-{idx + 1}"
        widget_config["position"] = {"x": x, "y": y, "w": _WIDGET_W, "h": _WIDGET_H}
        packed_widgets.append(widget_config)
        
    return packed_widgets


def generate_dashboard_layout(df: pd.DataFrame, objective: str = "analytical", max_widgets: int = 6) -> list[dict]:
    if df is None or df.empty:
        return []

    profiles = profile_dataframe(df)

    # 1. Gather natural candidates found by analysis models
    all_candidates: list[ChartCandidate] = []
    for analyzer in _ANALYZERS:
        all_candidates.extend(analyzer.analyze(df, profiles))

    winners = _rank_and_dedupe(all_candidates, max_widgets)

    # 2. Build our explicit rule decision layer mapping based on selected lens
    final_widgets: list[dict] = []

    if objective == "analytical":
        # Strategy: Focus on advanced distributions and continuous trends
        # Bar chart filter fallback layer rules
        bar_winners = [c for c in winners if c.chart_type == "bar"]
        for c in bar_winners[:1]:
            final_widgets.append({
                "type": "bar",
                "title": f"Analytical View: {c.title}",
                "xAxis": c.x,
                "yAxis": c.y
            })
            
        # 🚧 Future Implementation Slots: Scatter Plots & Histograms
        # These will display as empty slots or alternate views until frontend charts are built
        if len(bar_winners) > 0:
            final_widgets.append({
                "type": "histogram",
                "title": "Data Distribution Histogram (Placeholder)",
                "xAxis": bar_winners[0].x,
                "yAxis": bar_winners[0].y
            })

    elif objective == "strategic":
        # Strategy: High-level overview executive summaries and indicators
        # Add primary bar chart overview to layout first
        bar_winners = [c for c in winners if c.chart_type == "bar"]
        if bar_winners:
            final_widgets.append({
                "type": "bar",
                "title": f"Macro Executive Trend: {bar_winners[0].title}",
                "xAxis": bar_winners[0].x,
                "yAxis": bar_winners[0].y
            })

        # 🚧 Future Implementation Slots: KPI scorecards, summaries and gauge charts
        final_widgets.append({
            "type": "kpi_card",
            "title": "Corporate Key Performance indicators (Placeholder)",
            "xAxis": "",
            "yAxis": ""
        })
        final_widgets.append({
            "type": "ai_summary",
            "title": "Executive AI Summary Narrative Insights (Placeholder)",
            "xAxis": "",
            "yAxis": ""
        })

    elif objective == "tactical":
        # Strategy: Cross-sectional comparisons, performance leaderboards
        bar_winners = [c for c in winners if c.chart_type == "bar"]
        for idx, c in enumerate(bar_winners[:1]):
            final_widgets.append({
                "type": "bar",
                "title": f"Segment Performance: {c.title}",
                "xAxis": c.x,
                "yAxis": c.y
            })

        pie_winners = [c for c in winners if c.chart_type == "pie"]
        if pie_winners:
            final_widgets.append({
                "type": "pie",
                "title": f"Group Share Breakdown: {pie_winners[0].title}",
                "xAxis": pie_winners[0].x,
                "yAxis": pie_winners[0].y
            })

        # 🚧 Future Implementation Slots: Leaderboards, Stacked Columns
        if bar_winners:
            final_widgets.append({
                "type": "leaderboard",
                "title": f"Top Performing Rankings by {bar_winners[0].x} (Placeholder)",
                "xAxis": bar_winners[0].x,
                "yAxis": bar_winners[0].y
            })

    # 3. EMERGENCY ACCIDENT FALLBACK
    # If standard matching maps generated nothing, guarantee at least one layout widget renders
    if not final_widgets:
        fallback_cols = list(df.columns)
        if len(fallback_cols) >= 2:
            final_widgets.append({
                "type": "bar",
                "title": f"Overview Analysis: {fallback_cols[1]} by {fallback_cols[0]}",
                "xAxis": fallback_cols[0],
                "yAxis": fallback_cols[1]
            })

    # 4. Filter out placeholder types for now to ensure your canvas doesn't crash 
    # until you complete building the remaining frontend components!
    completed_widgets = [w for w in final_widgets if w["type"] in ["bar", "pie"]]

    return _pack_layout(completed_widgets)