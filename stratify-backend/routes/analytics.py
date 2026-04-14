import pandas as pd
import numpy as np

def analyze_dataset(df: pd.DataFrame):
    insights = []

    numeric_cols = df.select_dtypes(include=['number']).columns.tolist()
    categorical_cols = df.select_dtypes(include=['object']).columns.tolist()
    date_cols = df.select_dtypes(include=['datetime']).columns.tolist()

    # =========================
    # 🔥 1. TREND ANALYSIS (IMPROVED)
    # =========================
    for col in numeric_cols:
        if len(df[col]) > 5:
            first = df[col].iloc[0]
            last = df[col].iloc[-1]

            if first != 0:
                change_pct = ((last - first) / first) * 100
            else:
                change_pct = 0

            if abs(change_pct) > 10:
                direction = "increased" if change_pct > 0 else "decreased"

                insights.append({
                    "type": "trend",
                    "priority": "high",
                    "context_text": f"{col} {direction} significantly by {round(change_pct, 2)}%"
                })

    # =========================
    # 🔥 2. CORRELATION DETECTION
    # =========================
    if len(numeric_cols) >= 2:
        corr_matrix = df[numeric_cols].corr()

        for i in range(len(numeric_cols)):
            for j in range(i + 1, len(numeric_cols)):
                corr = corr_matrix.iloc[i, j]

                if abs(corr) > 0.7:
                    relation = "strong positive" if corr > 0 else "strong negative"

                    insights.append({
                        "type": "relationship",
                        "priority": "high",
                        "context_text": f"{numeric_cols[i]} and {numeric_cols[j]} have a {relation} correlation ({round(corr, 2)})"
                    })

    # =========================
    # 🔥 3. TOP CATEGORY (SMART)
    # =========================
    for cat in categorical_cols:
        for num in numeric_cols:
            grouped = df.groupby(cat)[num].sum()

            if len(grouped) > 0:
                top = grouped.idxmax()
                value = grouped.max()

                insights.append({
                    "type": "insight",
                    "priority": "medium",
                    "context_text": f"{top} leads in {num} with {value}"
                })

    # =========================
    # 🔥 4. ANOMALY DETECTION (BETTER)
    # =========================
    for col in numeric_cols:
        mean = df[col].mean()
        std = df[col].std()

        if std > 0:
            z_scores = (df[col] - mean) / std
            outliers = df[abs(z_scores) > 2.5]

            if len(outliers) > 0:
                insights.append({
                    "type": "anomaly",
                    "priority": "high",
                    "context_text": f"{col} shows {len(outliers)} unusual spikes"
                })

    # =========================
    # 🔥 5. DISTRIBUTION INSIGHT
    # =========================
    for col in numeric_cols:
        skew = df[col].skew()

        if abs(skew) > 1:
            direction = "right-skewed" if skew > 0 else "left-skewed"

            insights.append({
                "type": "distribution",
                "priority": "low",
                "context_text": f"{col} distribution is {direction}"
            })

    # =========================
    # 🔥 6. SMART CHART RECOMMENDATIONS
    # =========================
    if date_cols and numeric_cols:
        insights.append({
            "type": "recommendation",
            "priority": "high",
            "context_text": "Trend detected — use line chart",
            "action": {
                "action": "add_chart",
                "chart": {
                    "type": "line_chart",
                    "x": date_cols[0],
                    "y": numeric_cols[0],
                    "title": f"{numeric_cols[0]} Over Time"
                }
            }
        })

    if categorical_cols and numeric_cols:
        insights.append({
            "type": "recommendation",
            "priority": "medium",
            "context_text": "Compare categories using bar chart",
            "action": {
                "action": "add_chart",
                "chart": {
                    "type": "bar_chart",
                    "x": categorical_cols[0],
                    "y": numeric_cols[0],
                    "title": f"{numeric_cols[0]} by {categorical_cols[0]}"
                }
            }
        })

    # =========================
    # 🔥 7. LIMIT INSIGHTS (IMPORTANT)
    # =========================
    # avoid overwhelming UI
    insights = sorted(
        insights,
        key=lambda x: {"high": 0, "medium": 1, "low": 2}.get(x.get("priority", "low"))
    )[:10]

    return insights