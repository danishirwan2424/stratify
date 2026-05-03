import pandas as pd


class StackedAnalyzer:

    @staticmethod
    def analyze(df, numeric_cols, categorical_cols):
        if len(numeric_cols) < 2 or not categorical_cols:
            return None

        category = categorical_cols[0]
        metrics = numeric_cols[:3]

        return {
            "score": 78,
            "reason": "Multiple metrics available for composition comparison",
            "chart": {
                "type": "stacked_bar_chart",
                "x": category,
                "y": metrics,
                "title": f"Stacked Comparison by {category}"
            }
        }