import pandas as pd


class AreaAnalyzer:

    PRIORITY_METRICS = [
        "revenue",
        "sales",
        "profit",
        "amount",
        "total",
        "cost",
        "count",
    ]

    TIME_HINTS = [
        "year",
        "date",
        "month",
        "quarter",
        "period",
        "time",
    ]

    @staticmethod
    def pick_best_time_col(df):
        candidates = []

        for col in df.columns:
            col_lower = col.lower()

            if any(hint in col_lower for hint in AreaAnalyzer.TIME_HINTS):
                candidates.append((col, 100))
                continue

            if df[col].dtype == "object":
                try:
                    parsed = pd.to_datetime(
                        df[col],
                        errors="coerce",
                        format="mixed"
                    )

                    valid_ratio = parsed.notna().mean()

                    if valid_ratio > 0.8:
                        candidates.append((col, 80))

                except:
                    continue

        if not candidates:
            return None

        candidates.sort(key=lambda x: x[1], reverse=True)
        return candidates[0][0]

    @staticmethod
    def pick_best_metric(numeric_cols):
        for keyword in AreaAnalyzer.PRIORITY_METRICS:
            for col in numeric_cols:
                if keyword in col.lower():
                    return col

        return numeric_cols[0] if numeric_cols else None

    @staticmethod
    def analyze(df, numeric_cols, categorical_cols=None):
        if not numeric_cols:
            return None

        time_col = AreaAnalyzer.pick_best_time_col(df)

        if not time_col:
            return None

        metric = AreaAnalyzer.pick_best_metric(numeric_cols)

        if not metric:
            return None

        unique_time_points = df[time_col].nunique()

        score = 75

        if unique_time_points >= 12:
            score += 5

        if unique_time_points >= 24:
            score += 5

        return {
            "score": min(score, 90),
            "reason": "Good for cumulative trend visualization",
            "chart": {
                "type": "area_chart",
                "x": time_col,
                "y": metric,
                "title": f"{metric} Area Trend"
            }
        }