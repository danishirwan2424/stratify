# dashboard_generator.py
# This file is responsible for generating
# a complete dashboard structure
# based on dataset analysis,
# schema info, profile config,
# and dashboard type.

# -----------------------------
# IMPORTS
# -----------------------------

# __future__.annotations
# Allows forward references
# in type hints.

# Any
# Used for flexible typing.
from typing import Any

# ChartRecommender
# Used to automatically
# recommend the best charts
# based on dataset structure.


# -----------------------------
# GLOBAL CONFIG
# -----------------------------

# PALETTE
# Predefined color palette
# used for dashboard styling.
# Ensures consistent UI colors
# across charts and KPI cards.

# FONT_FAMILY
# Default font for dashboard UI.


# -----------------------------
# HELPER FUNCTION
# -----------------------------

# _build_kpi(metric, title)
# Creates KPI card configuration.

# Purpose:
# Build a dashboard card
# that highlights a key metric
# (e.g. total sales, revenue).

# Includes:
# - Card type
# - Metric name
# - Title
# - Icon
# - Theme colors
# - Border
# - Priority


# -----------------------------
# CLASS: DashboardGenerator
# -----------------------------
# Main engine for generating
# dashboard layout + chart configs
# based on dashboard type.

class DashboardGenerator:


    # -----------------------------
    # _apply_chart_style(chart)
    # -----------------------------
    # Adds default visual styling
    # to chart configurations.

    # Injects:
    # - Color palette
    # - Font family
    # - Background color
    # - Border styling

    # Ensures all charts
    # have consistent design.


    # -----------------------------
    # _prioritize_charts(charts, dashboard_type)
    # -----------------------------
    # Reorders charts
    # based on dashboard purpose.

    # Strategic Dashboard Priority:
    # KPI → Line → Area → Bar → Pie → Scatter → Stacked

    # Operational Dashboard Priority:
    # KPI → Bar → Stacked → Line → Pie → Scatter → Area

    # Analytical Dashboard Priority:
    # Scatter → Heatmap → Bar → Line → Area → Pie → Stacked

    # Assigns priority number
    # and sorts charts.


    # -----------------------------
    # generate(df, schema, profile, dashboard_type)
    # -----------------------------
    # Main dashboard builder.

    # Inputs:
    # df             = dataset (DataFrame)
    # schema         = detected dataset schema
    # profile        = dashboard/user profile
    # dashboard_type = strategic / operational / analytical

    @staticmethod
    def generate(
        df,
        schema: dict,
        profile: dict,
        dashboard_type: str
    ) -> dict:

        # Step 1:
        # Extract metrics
        # from schema.
        metrics = schema.get("metric", [])

        # Get main priority metric.
        priority_metric = schema.get(
            "priority_metric"
        )

        # Step 2:
        # If no metrics found,
        # return empty dashboard.
        # Prevents generation errors.
        #
        # Output:
        # {
        #   dashboard_type,
        #   charts: [],
        #   insights: []
        # }

        # Step 3:
        # Select main metric.
        # Uses priority metric first,
        # else first metric.

        # Step 4:
        # Initialize:
        # charts list
        # insights list


        # -------------------------
        # KPI ALWAYS FIRST
        # -------------------------
        # Create KPI card
        # for main metric.
        #
        # Example:
        # Total Revenue
        # Total Sales
        # Total Profit


        # -------------------------
        # CHART RECOMMENDATIONS
        # -------------------------
        # Use ChartRecommender
        # to automatically detect
        # best charts for dataset.

        # Apply styling
        # to each recommended chart
        # before adding.


        # -------------------------
        # DASHBOARD SPECIALIZATION
        # -------------------------

        # STRATEGIC DASHBOARD
        # Focus:
        # Executive-level KPIs
        # Long-term trends
        #
        # Adds:
        # Insight text only.


        # OPERATIONAL DASHBOARD
        # Focus:
        # Monitoring operations
        # Row-level records
        #
        # Adds:
        # Table chart
        # Detailed monitoring insight.


        # ANALYTICAL DASHBOARD
        # Focus:
        # Exploration
        # Correlation analysis
        #
        # If 3+ metrics:
        # Add heatmap
        # for metric correlation.

        # Adds:
        # Analytical insight.


        # -------------------------
        # PRIORITIZE CHARTS
        # -------------------------
        # Re-sort charts
        # based on dashboard type
        # priority logic.


        # -------------------------
        # RETURN FINAL DASHBOARD
        # -------------------------
        # Output structure:
        #
        # {
        #   dashboard_type,
        #   theme,
        #   charts,
        #   insights
        # }

        # Theme includes:
        # - Color palette
        # - Font family
        # - Background
        # - Surface
        # - Border

        return {}


# Final Purpose:
# This file acts as the
# central dashboard builder
# of the system.
#
# Flow:
# Dataset loaded
# → Detect schema metrics
# → Create KPI card
# → Recommend charts
# → Apply styling
# → Add dashboard-specific widgets
# → Sort by priority
# → Return dashboard config
#
# Dashboard Types:
# ✔ Strategic
#   Executive overview,
#   KPI-focused
#
# ✔ Operational
#   Detailed monitoring,
#   row-level data
#
# ✔ Analytical
#   Deep exploration,
#   heatmaps & correlations
#
# Final Output:
# Fully structured dashboard
# JSON/config used by frontend
# for rendering charts & widgets.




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

        for chart in recommended:
            charts.append(
                DashboardGenerator._apply_chart_style(chart)
            )

        # -------------------------
        # DASHBOARD TYPE SPECIALIZATION
        # -------------------------
        if dashboard_type == "strategic":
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

            insights.append(
                "Operational dashboard includes row-level monitoring and detailed records."
            )

        elif dashboard_type == "analytical":
            if len(metrics) >= 3:
                charts.append({
                    "type": "heatmap",
                    "metrics": metrics[:5],
                    "title": "Metric Correlation Heatmap",
                    "style": {
                        "colorScale": ["#1e1e2e", PALETTE[0], PALETTE[2]],
                    },
                })

            insights.append(
                "Analytical dashboard emphasizes exploratory and correlation-based analysis."
            )

        # -------------------------
        # PRIORITIZE CHARTS
        # -------------------------
        charts = DashboardGenerator._prioritize_charts(
            charts,
            dashboard_type
        )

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