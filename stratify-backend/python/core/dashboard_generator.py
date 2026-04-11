class DashboardGenerator:

    @staticmethod
    def generate(schema: dict, dashboard_type: str):

        numeric = schema.get("numeric", [])
        categorical = schema.get("categorical", [])
        datetime = schema.get("datetime", [])

        charts = []

        # -------------------------
        # 📊 ANALYTICAL DASHBOARD
        # -------------------------
        if dashboard_type == "analytical":
            if datetime and numeric:
                charts.append({
                    "type": "line_chart",
                    "x": datetime[0],
                    "y": numeric[0],
                    "title": f"{numeric[0]} Over Time"
                })

            if len(numeric) >= 2:
                charts.append({
                    "type": "scatter_chart",
                    "x": numeric[0],
                    "y": numeric[1],
                    "title": f"{numeric[0]} vs {numeric[1]}"
                })

        # -------------------------
        # ⚙️ OPERATIONAL DASHBOARD
        # -------------------------
        elif dashboard_type == "operational":
            if categorical and numeric:
                charts.append({
                    "type": "bar_chart",
                    "x": categorical[0],
                    "y": numeric[0],
                    "title": f"{numeric[0]} by {categorical[0]}"
                })

            if len(numeric) >= 1:
                charts.append({
                    "type": "kpi_card",
                    "metric": numeric[0],
                    "title": f"Total {numeric[0]}"
                })

        # -------------------------
        # 🎯 STRATEGIC DASHBOARD
        # -------------------------
        else:
            if numeric:
                charts.append({
                    "type": "kpi_card",
                    "metric": numeric[0],
                    "title": f"Executive KPI: {numeric[0]}"
                })

            if categorical and numeric:
                charts.append({
                    "type": "pie_chart",
                    "category": categorical[0],
                    "value": numeric[0],
                    "title": f"{numeric[0]} Distribution"
                })

        return {
            "dashboard_type": dashboard_type,
            "charts": charts
        }