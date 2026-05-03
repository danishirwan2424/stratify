import pandas as pd


class PieAnalyzer:

    @staticmethod
    def analyze(df, numeric_cols, categorical_cols):
        if not numeric_cols or not categorical_cols:
            return None

        category = categorical_cols[0]
        metric = numeric_cols[0]

        unique_count = df[category].nunique()

        if unique_count > 12:
            return None

        score = 75 if unique_count <= 6 else 60

        return {
            "score": score,
            "reason": "Suitable for part-to-whole distribution",
            "chart": {
                "type": "pie_chart",
                "x": category,
                "y": metric,
                "title": f"{metric} Distribution by {category}"
            }
        }