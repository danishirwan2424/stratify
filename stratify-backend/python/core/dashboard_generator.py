class DashboardGenerator:

    @staticmethod
    def detect_groups(columns):
        return {
            "economic": [c for c in columns if c.startswith("E")],
            "political": [c for c in columns if c.startswith("P")],
            "conflict": [c for c in columns if c.startswith("C")],
            "social": [c for c in columns if c.startswith("S")],
            "external": [c for c in columns if c.startswith("X")],
        }

    @staticmethod
    def generate(schema: dict, dashboard_type: str):

        time_cols = schema.get("time", [])
        metrics = schema.get("metric", [])
        categories = schema.get("category", [])
        priority_metric = schema.get("priority_metric")

        charts = []
        insights = []

        # =========================
        # 🔥 SAFETY
        # =========================
        if not metrics:
            return {
                "dashboard_type": dashboard_type,
                "charts": [],
                "insights": []
            }

        main_metric = priority_metric or metrics[0]
        main_time = time_cols[0] if time_cols else None
        main_category = categories[0] if categories else None

        # =========================
        # 🧠 DETECT GROUPS
        # =========================
        groups = DashboardGenerator.detect_groups(metrics)

        # =========================
        # 🎯 KPI (ALWAYS INCLUDE)
        # =========================
        charts.append({
            "type": "kpi_card",
            "metric": main_metric,
            "title": f"Total {main_metric}"
        })

        # =========================
        # 📈 TREND (IF TIME EXISTS)
        # =========================
        if main_time:
            charts.append({
                "type": "line_chart",
                "x": main_time,
                "y": main_metric,
                "title": f"{main_metric} Over Time"
            })

            insights.append(f"{main_metric} should be analyzed over time to detect trends")

        # =========================
        # 🏆 CATEGORY RANKING
        # =========================
        if main_category:
            charts.append({
                "type": "bar_chart",
                "x": main_category,
                "y": main_metric,
                "title": f"{main_metric} by {main_category}"
            })

            charts.append({
                "type": "pie_chart",
                "category": main_category,
                "value": main_metric,
                "title": f"{main_metric} Distribution"
            })

            insights.append(f"{main_category} comparison reveals high-performing and low-performing entities")

        # =========================
        # 🔥 MULTI-METRIC ANALYSIS
        # =========================
        if len(metrics) >= 2:
            charts.append({
                "type": "scatter_chart",
                "x": metrics[0],
                "y": metrics[1],
                "title": f"{metrics[0]} vs {metrics[1]}"
            })

            insights.append(f"Relationship between {metrics[0]} and {metrics[1]} can reveal correlations")

        # =========================
        # 🧠 GROUP ANALYSIS (E, P, C, S, X)
        # =========================
        for group_name, cols in groups.items():
            if len(cols) >= 2 and main_category:
                charts.append({
                    "type": "bar_chart",
                    "x": main_category,
                    "y": cols[0],
                    "title": f"{group_name.capitalize()} Analysis ({cols[0]})"
                })

                insights.append(f"{group_name.capitalize()} indicators impact overall performance")

        # =========================
        # 📊 DASHBOARD TYPE LOGIC
        # =========================
        if dashboard_type == "strategic":
            insights.append("This dashboard focuses on high-level KPIs and long-term trends")

        elif dashboard_type == "operational":
            insights.append("This dashboard focuses on daily monitoring and performance tracking")

        elif dashboard_type == "analytical":
            insights.append("This dashboard explores relationships and deep data insights")

        # =========================
        # 🔥 FINAL OUTPUT
        # =========================
        return {
            "dashboard_type": dashboard_type,
            "charts": charts,
            "insights": insights
        }