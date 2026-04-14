class DashboardGenerator:

    @staticmethod
    def generate(schema: dict, dashboard_type: str):

        time_cols = schema.get("time", [])
        metrics = schema.get("metric", [])
        categories = schema.get("category", [])
        priority_metric = schema.get("priority_metric")

        charts = []

        # fallback safety
        if not metrics:
            return {
                "dashboard_type": dashboard_type,
                "charts": []
            }

        main_metric = priority_metric or metrics[0]
        main_time = time_cols[0] if time_cols else None
        main_category = categories[0] if categories else None

        # =========================
        # 🎯 STRATEGIC DASHBOARD (Executive)
        # =========================
        if dashboard_type == "strategic":

            # KPI (MAIN)
            charts.append({
                "type": "kpi_card",
                "metric": main_metric,
                "title": f"Total {main_metric}"
            })

            # KPI (SECONDARY)
            for metric in metrics[1:3]:
                charts.append({
                    "type": "kpi_card",
                    "metric": metric,
                    "title": f"Total {metric}"
                })

            # Trend (VERY IMPORTANT)
            if main_time:
                charts.append({
                    "type": "line_chart",
                    "x": main_time,
                    "y": main_metric,
                    "title": f"{main_metric} Over Time"
                })

            # Category breakdown
            if main_category:
                charts.append({
                    "type": "bar_chart",
                    "x": main_category,
                    "y": main_metric,
                    "title": f"{main_metric} by {main_category}"
                })

            # Distribution
            if main_category:
                charts.append({
                    "type": "pie_chart",
                    "category": main_category,
                    "value": main_metric,
                    "title": f"{main_metric} Distribution"
                })

        # =========================
        # ⚙️ OPERATIONAL DASHBOARD (Daily monitoring)
        # =========================
        elif dashboard_type == "operational":

            # KPI
            charts.append({
                "type": "kpi_card",
                "metric": main_metric,
                "title": f"Current {main_metric}"
            })

            # Time trend
            if main_time:
                charts.append({
                    "type": "line_chart",
                    "x": main_time,
                    "y": main_metric,
                    "title": f"{main_metric} Trend"
                })

            # Category view
            if main_category:
                charts.append({
                    "type": "bar_chart",
                    "x": main_category,
                    "y": main_metric,
                    "title": f"{main_metric} by {main_category}"
                })

            # Multiple metrics comparison
            if len(metrics) >= 2:
                charts.append({
                    "type": "bar_chart",
                    "x": main_category if main_category else metrics[0],
                    "y": metrics[1],
                    "title": f"{metrics[1]} Comparison"
                })

        # =========================
        # 📊 ANALYTICAL DASHBOARD (Deep analysis)
        # =========================
        elif dashboard_type == "analytical":

            # Trend
            if main_time:
                charts.append({
                    "type": "line_chart",
                    "x": main_time,
                    "y": main_metric,
                    "title": f"{main_metric} Over Time"
                })

            # Scatter (relationship)
            if len(metrics) >= 2:
                charts.append({
                    "type": "scatter_chart",
                    "x": metrics[0],
                    "y": metrics[1],
                    "title": f"{metrics[0]} vs {metrics[1]}"
                })

            # Category analysis
            if main_category:
                charts.append({
                    "type": "bar_chart",
                    "x": main_category,
                    "y": main_metric,
                    "title": f"{main_metric} by {main_category}"
                })

            # Distribution (very useful for analysis)
            if main_category:
                charts.append({
                    "type": "pie_chart",
                    "category": main_category,
                    "value": main_metric,
                    "title": f"{main_metric} Distribution"
                })

        # =========================
        # 🔥 DEFAULT (fallback)
        # =========================
        else:

            charts.append({
                "type": "kpi_card",
                "metric": main_metric,
                "title": f"Total {main_metric}"
            })

            if main_category:
                charts.append({
                    "type": "bar_chart",
                    "x": main_category,
                    "y": main_metric,
                    "title": f"{main_metric} by {main_category}"
                })

        return {
            "dashboard_type": dashboard_type,
            "charts": charts
        }