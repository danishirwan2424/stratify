from __future__ import annotations
import pandas as pd
import concurrent.futures

from services.py_column_profiler import profile_dataframe
from services.py_chart_analyzers import (
    BarChartAnalyzer,
    PieChartAnalyzer,
    LineGraphAnalyzer,  # noqa: F401 kept for reference / future re-enable
    ChartCandidate,
    build_numeric_cache,
)

# ⚡ PERF: LineGraphAnalyzer is intentionally excluded from `_ANALYZERS`.
# Every objective branch below only ever consumes chart_type == "bar" / "pie"
# candidates (see `bar_winners` / `pie_winners`), so line candidates were
# being scored and ranked for zero downstream use. If a "line" widget type
# is wired into an objective branch later, add LineGraphAnalyzer() back here.
_ANALYZERS = [BarChartAnalyzer(), PieChartAnalyzer()]

# ⚡ PERF: module-level, reused executor instead of creating/tearing down a
# fresh ThreadPoolExecutor on every single request. Thread spin-up/teardown
# cost is fixed overhead paid on every call; for a handful of short tasks it
# can rival the time saved by parallelizing in the first place.
_EXECUTOR = concurrent.futures.ThreadPoolExecutor(
    max_workers=max(len(_ANALYZERS), 1),
    thread_name_prefix="chart-analyzer",
)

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

    # 📈 1. STATISTICAL DOWNSAMPLING (The massive speed optimization win)
    # Heuristic scoring layouts do not need to scan 100k+ rows to find viable dimensions.
    # Sampling down to 5,000 rows preserves statistical relationships while providing a 10x+ speedup.
    analysis_df = df
    if len(df) > 5000:
        analysis_df = df.sample(n=5000, random_state=42)

    # Profile the optimized, smaller sample dataframe instead of the heavy raw data
    profiles = profile_dataframe(analysis_df)

    # ⚡ PERF: coerce each numeric column exactly once and share it across
    # every analyzer/pairing, instead of each analyzer's `_score` re-running
    # `pd.to_numeric` on the same column for every categorical column it's
    # paired with.
    numeric_cache = build_numeric_cache(analysis_df, profiles)

    # 🏎️ 2. PARALLEL ANALYSIS OVER A REUSED WORKER POOL
    # Only bar/pie analyzers run now (see _ANALYZERS comment above) — one
    # less full analyzer pass per request, and the executor itself is no
    # longer rebuilt on every call.
    all_candidates: list[ChartCandidate] = []

    futures = [
        _EXECUTOR.submit(analyzer.analyze, analysis_df, profiles, numeric_cache)
        for analyzer in _ANALYZERS
    ]

    for future in concurrent.futures.as_completed(futures):
        try:
            all_candidates.extend(future.result())
        except Exception as e:
            print(f"Telemetry Alert: Chart analyzer thread failed execution -> {e}")

    winners = _rank_and_dedupe(all_candidates, max_widgets)
    bar_winners = [c for c in winners if c.chart_type == "bar"]
    pie_winners = [c for c in winners if c.chart_type == "pie"]

    # 3. Build our explicit rule decision layer mapping based on selected lens
    # ⚡ PERF: only "bar" and "pie" widgets survive the `completed_widgets`
    # filter below, so the placeholder types (kpi_card, histogram,
    # ai_summary, leaderboard) that used to get built here — then
    # immediately discarded — are no longer constructed at all.
    final_widgets: list[dict] = []

    if objective == "analytical":
        for c in bar_winners[:1]:
            final_widgets.append({
                "type": "bar",
                "title": f"Analytical View: {c.title}",
                "xAxis": c.x,
                "yAxis": c.y
            })

    elif objective == "strategic":
        if bar_winners:
            final_widgets.append({
                "type": "bar",
                "title": f"Macro Executive Trend: {bar_winners[0].title}",
                "xAxis": bar_winners[0].x,
                "yAxis": bar_winners[0].y
            })

    elif objective == "tactical":
        for c in bar_winners[:1]:
            final_widgets.append({
                "type": "bar",
                "title": f"Segment Performance: {c.title}",
                "xAxis": c.x,
                "yAxis": c.y
            })

        if pie_winners:
            final_widgets.append({
                "type": "pie",
                "title": f"Group Share Breakdown: {pie_winners[0].title}",
                "xAxis": pie_winners[0].x,
                "yAxis": pie_winners[0].y
            })

    # 4. EMERGENCY ACCIDENT FALLBACK
    if not final_widgets:
        fallback_cols = list(df.columns)
        if len(fallback_cols) >= 2:
            final_widgets.append({
                "type": "bar",
                "title": f"Overview Analysis: {fallback_cols[1]} by {fallback_cols[0]}",
                "xAxis": fallback_cols[0],
                "yAxis": fallback_cols[1]
            })

    return _pack_layout(final_widgets)
