import pandas as pd


class BarAnalyzer:

    PRIORITY_METRICS = [
        "revenue",
        "sales",
        "profit",
        "amount",
        "total",
        "cost",
    ]

    @staticmethod
    def pick_best_metric(numeric_cols):
        for keyword in BarAnalyzer.PRIORITY_METRICS:
            for col in numeric_cols:
                if keyword in col.lower():
                    return col

        return numeric_cols[0] if numeric_cols else None

    @staticmethod
    def pick_best_category(df, categorical_cols):
        if not categorical_cols:
            return None

        valid_categories = []

        for col in categorical_cols:
            unique_count = df[col].nunique()

            # Avoid ID-like / overly granular columns
            if 2 <= unique_count <= 20:
                valid_categories.append((col, unique_count))

        if valid_categories:
            # Prefer category with moderate variety
            valid_categories.sort(key=lambda x: x[1])
            return valid_categories[0][0]

        return categorical_cols[0]

    @staticmethod
    def analyze(df, numeric_cols, categorical_cols):
        if not numeric_cols or not categorical_cols:
            return None

        metric = BarAnalyzer.pick_best_metric(numeric_cols)
        category = BarAnalyzer.pick_best_category(df, categorical_cols)

        if not metric or not category:
            return None

        return {
            "score": 85,
            "reason": "Best for comparing values across categories",
            "chart": {
                "type": "bar_chart",
                "x": category,
                "y": metric,
                "title": f"{metric} by {category}"
            }
        }