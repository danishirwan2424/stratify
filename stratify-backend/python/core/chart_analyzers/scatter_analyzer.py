import pandas as pd


class ScatterAnalyzer:

    @staticmethod
    def analyze(df, numeric_cols, categorical_cols=None):
        if len(numeric_cols) < 2:
            return None

        best_pair = None
        best_corr = 0

        for i in range(len(numeric_cols)):
            for j in range(i + 1, len(numeric_cols)):
                col1 = numeric_cols[i]
                col2 = numeric_cols[j]

                if df[col1].std() == 0 or df[col2].std() == 0:
                    continue

                corr = df[col1].corr(df[col2])

                if pd.isna(corr):
                    continue

                if abs(corr) > best_corr:
                    best_corr = abs(corr)
                    best_pair = (col1, col2)

        if not best_pair:
            return None

        score = min(95, 60 + int(best_corr * 35))

        return {
            "score": score,
            "reason": f"Detected correlation ({round(best_corr, 2)})",
            "chart": {
                "type": "scatter_chart",
                "x": best_pair[0],
                "y": best_pair[1],
                "title": f"{best_pair[0]} vs {best_pair[1]}"
            }
        }