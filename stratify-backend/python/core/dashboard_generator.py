from __future__ import annotations
from typing import Any
from python.core.chart_recommender import ChartRecommender

PALETTE = [
    "#6366F1",
    "#06B6D4",
    "#10B981",
    "#F59E0B",
    "#EF4444",
    "#8B5CF6",
    "#F97316",
    "#14B8A6",
]

FONT_FAMILY = "'DM Sans', 'Segoe UI', sans-serif"


def _build_kpi(metric: str, title: str) -> dict:
    return {
        "type": "kpi_card",
        "metric": metric,
        "title": title,
        "style": {
            "icon": "trending_up",
            "color": PALETTE[0],
            "background": "rgba(99,102,241,0.12)",
            "border": f"1px solid {PALETTE[0]}40",
        },
        "priority": 1,
    }


class DashboardGenerator:

    @staticmethod
    def _apply_chart_style(chart: dict) -> dict:
        """
        Inject visual defaults / styling metadata into charts.
        """
        chart.setdefault("style", {})

        chart["style"].update({
            "palette": PALETTE,
            "font_family": FONT_FAMILY,
            "background": "#1A1D2E",
            "border": "rgba(255,255,255,0.08)",
        })

        return chart

    @staticmethod
    def _prioritize_charts(charts: list[dict], dashboard_type: str) -> list[dict]:
        """
        Adjust chart priority dynamically based on dashboard type.
        """
        strategic_order = {
            "kpi_card": 1,
            "line_chart": 2,
            "area_chart": 3,
            "bar_chart": 4,
            "pie_chart": 5,
            "scatter_chart": 6,
            "stacked_bar_chart": 7,
        }

        operational_order = {
            "kpi_card": 1,
            "bar_chart": 2,
            "stacked_bar_chart": 3,
            "line_chart": 4,
            "pie_chart": 5,
            "scatter_chart": 6,
            "area_chart": 7,
        }

        analytical_order = {
            "scatter_chart": 1,
            "heatmap": 2,
            "bar_chart": 3,
            "line_chart": 4,
            "area_chart": 5,
            "pie_chart": 6,
            "stacked_bar_chart": 7,
        }

        priority_map = strategic_order

        if dashboard_type == "operational":
            priority_map = operational_order
        elif dashboard_type == "analytical":
            priority_map = analytical_order

        for chart in charts:
            chart["priority"] = priority_map.get(chart["type"], 999)

        return sorted(charts, key=lambda c: c["priority"])

    @staticmethod
    def generate(
        df,
        schema: dict,
        profile: dict,
        dashboard_type: str
    ) -> dict:

        metrics = schema.get("metric", [])
        priority_metric = schema.get("priority_metric")

        if not metrics:
            return {
                "dashboard_type": dashboard_type,
                "charts": [],
                "insights": [],
            }

        main_metric = priority_metric or metrics[0]

        charts: list[dict[str, Any]] = []
        insights: list[str] = []

        # -------------------------
        # KPI ALWAYS FIRST
        # -------------------------
        charts.append(
            _build_kpi(main_metric, f"Total {main_metric}")
        )

        # -------------------------
        # CHART RECOMMENDATIONS
        # -------------------------
        recommended = ChartRecommender.recommend(df)

        if dashboard_type == "strategic":
            allowed = {
                "line_chart",
                "area_chart",
                "bar_chart",
                "pie_chart"
            }
        elif dashboard_type == "operational":
            allowed = {
                "bar_chart",
                "stacked_bar_chart",
                "line_chart",
                "table"
            }
        elif dashboard_type == "analytical":
            allowed = {
                "scatter_chart",
                "heatmap",
                "histogram",
                "box_plot",
                "line_chart"
            }        
        else:
            allowed = set()

        if allowed:
            recommended = [
                chart
                for chart in recommended
                if chart.get("type") in allowed
            ]
            if filtered:
                recommended = filtered

        # Properly indented and brought back into generate() method scope
        for chart in recommended:
            chart_type = chart.get("type", "chart")

            if chart_type == "line_chart":
                chart["reason"] = (
                    "Time-series data detected. Trend visualization recommended."
                )
            elif chart_type == "bar_chart":
                chart["reason"] = (
                    "Categorical comparison detected. Bar chart recommended."
                )
            elif chart_type == "pie_chart":
                chart["reason"] = (
                    "Part-to-whole relationship detected."
                )
            elif chart_type == "scatter_chart":
                chart["reason"] = (
                    "Multiple numeric variables detected for correlation analysis."
                )
            elif chart_type == "heatmap":
                chart["reason"] = (
                    "Multiple metrics detected for relationship analysis."
                )
            else:
                chart["reason"] = (
                    f"Recommended for {dashboard_type} dashboard."
                )
        
        # Pulled out of the 'else:' block so recommendations actually get added
        for chart in recommended[:3]:
            charts.append(
                DashboardGenerator._apply_chart_style(chart)
            )

        # -------------------------
        # DASHBOARD TYPE SPECIALIZATION
        # -------------------------
        if dashboard_type == "strategic":
            if len(metrics) > 1:
                charts.append({
                    "type": "executive_summary",
                    "title": "Executive Overview",
                    "metrics": metrics[:5],
                })
            insights.append(
                "Strategic dashboard emphasizes executive KPIs and long-term trends."
            )

        elif dashboard_type == "operational":
            charts.append({
                "type": "table",
                "title": "Operational Data Table",
                "subtitle": "Granular operational records",
                "priority": 99,
            })
            charts.append({
                "type": "status_summary",
                "title": "Operations Overview"
            })
            charts.append({
                "type": "record_count",
                "title": "Total Records"
            })
            insights.append(
                "Operational dashboard includes row-level monitoring and detailed records."
            )

        elif dashboard_type == "analytical":
            if len(metrics) >= 2:
                charts.append({
                    "type": "scatter_chart",
                    "x": metrics[0],
                    "y": metrics[1],
                    "title": f"{metrics[0]} vs {metrics[1]}"
                })
                if len(metrics) >= 3:
                    charts.append({
                        "type": "heatmap",
                        "metrics": metrics[:5],
                        "title": "Correlation Heatmap"
                    })
            insights.append(
                "Analytical dashboard emphasizes exploratory and correlation-based analysis."
            )

        # -------------------------
        # PRIORITIZE & STYLE CHARTS
        # -------------------------
        charts = DashboardGenerator._prioritize_charts(
            charts,
            dashboard_type
        )

        # Apply global component-level styling defaults
        charts = [DashboardGenerator._apply_chart_style(c) for c in charts]

        return {
            "dashboard_type": dashboard_type,
            "theme": {
                "palette": PALETTE,
                "font_family": FONT_FAMILY,
                "background": "#0F1117",
                "surface": "#1A1D2E",
                "border": "rgba(255,255,255,0.08)",
            },
            "charts": charts,
            "insights": insights,
        }