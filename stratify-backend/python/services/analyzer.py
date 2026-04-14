"""
========================================
📊 Dataset Analyzer (Insight Engine)
========================================

This module analyzes a dataset (DataFrame) and generates:
✔ Data insights (trends, top values, min/max)
✔ Anomaly detection (outliers)
✔ Smart chart recommendations

----------------------------------------
🧠 What it does:

1. Trend Analysis
   - Detects if numeric values increase or decrease over time
   - Calculates percentage change

2. Top Category Detection
   - Finds which category has the highest metric value

3. Min / Max Insights
   - Identifies highest and lowest values in numeric columns

4. Outlier Detection
   - Uses mean ± 2*std to detect anomalies

5. Chart Recommendations
   - Suggests:
     • Line chart (time series)
     • Bar chart (category comparison)
     • Pie chart (distribution)

----------------------------------------
📦 Output format:

Returns a list of insights like:

[
  {
    "type": "trend | insight | anomaly | recommendation",
    "context_text": "...",
    "action": {...}  # optional (for UI automation)
  }
]

----------------------------------------
🎯 Purpose:

This acts as the "intelligence layer" of the system:
→ Explains the data
→ Suggests what charts to build
→ Powers AI chatbot insights

========================================
"""

import pandas as pd

def analyze_dataset(df: pd.DataFrame):
    insights = []

    numeric_cols = df.select_dtypes(include=['number']).columns
    categorical_cols = df.select_dtypes(include=['object']).columns
    date_cols = df.select_dtypes(include=['datetime']).columns

    # =========================
    # 🔥 1. TREND ANALYSIS
    # =========================
    for col in numeric_cols:
        if len(df[col]) > 2:
            first = df[col].iloc[0]
            last = df[col].iloc[-1]

            if first != 0:
                change_pct = ((last - first) / first) * 100
            else:
                change_pct = 0

            if abs(change_pct) > 5:  # ignore small noise
                direction = "increased" if change_pct > 0 else "decreased"

                insights.append({
                    "type": "trend",
                    "context_text": f"{col} {direction} by {round(change_pct, 2)}%"
                })

    # =========================
    # 🔥 2. TOP CATEGORY
    # =========================
    for cat in categorical_cols:
        for num in numeric_cols:
            grouped = df.groupby(cat)[num].sum()

            if not grouped.empty:
                top = grouped.idxmax()
                value = grouped.max()

                insights.append({
                    "type": "insight",
                    "context_text": f"{top} has the highest {num} ({value})"
                })

    # =========================
    # 🔥 3. MIN / MAX VALUES
    # =========================
    for col in numeric_cols:
        max_val = df[col].max()
        min_val = df[col].min()

        insights.append({
            "type": "insight",
            "context_text": f"Highest {col} is {max_val}"
        })

        insights.append({
            "type": "insight",
            "context_text": f"Lowest {col} is {min_val}"
        })

    # =========================
    # 🔥 4. OUTLIER DETECTION
    # =========================
    for col in numeric_cols:
        mean = df[col].mean()
        std = df[col].std()

        if std > 0:
            outliers = df[
                (df[col] > mean + 2 * std) |
                (df[col] < mean - 2 * std)
            ]

            if len(outliers) > 0:
                insights.append({
                    "type": "anomaly",
                    "context_text": f"{col} contains {len(outliers)} outliers"
                })

    # =========================
    # 🔥 5. CHART RECOMMENDATIONS
    # =========================
    if len(date_cols) > 0 and len(numeric_cols) > 0:
        insights.append({
            "type": "recommendation",
            "context_text": "Use a line chart to analyze trends over time",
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

    if len(categorical_cols) > 0 and len(numeric_cols) > 0:
        insights.append({
            "type": "recommendation",
            "context_text": "Use a bar chart to compare categories",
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

    if len(categorical_cols) > 0:
        insights.append({
            "type": "recommendation",
            "context_text": "Use a pie chart to see distribution",
            "action": {
                "action": "add_chart",
                "chart": {
                    "type": "pie_chart",
                    "category": categorical_cols[0],
                    "value": numeric_cols[0] if len(numeric_cols) > 0 else None,
                    "title": f"{categorical_cols[0]} Distribution"
                }
            }
        })

    return insights