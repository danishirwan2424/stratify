import pandas as pd

# =========================
# 🔥 HELPERS
# =========================

def safe_first(cols):
    return cols[0] if len(cols) > 0 else None


def detect_datetime(df: pd.DataFrame):
    """Try converting columns to datetime"""
    for col in df.columns:
        try:
            df[col] = pd.to_datetime(df[col])
        except:
            pass
    return df


def pick_numeric(df: pd.DataFrame):
    priority = ["total", "revenue", "sales", "amount", "value"]

    for col in df.columns:
        if any(p in col.lower() for p in priority):
            return col

    numeric = df.select_dtypes(include="number").columns
    return numeric[0] if len(numeric) > 0 else None


def pick_categorical(df: pd.DataFrame):
    for col in df.columns:
        if df[col].dtype == "object":
            return col
    return None


def validate_insights(insights, df):
    """Remove invalid charts"""
    valid = []

    for ins in insights:
        if "action" in ins:
            chart = ins["action"]["chart"]

            if chart.get("x") in df.columns and chart.get("y") in df.columns:
                valid.append(ins)
        else:
            valid.append(ins)

    return valid


# =========================
# 🔥 MAIN ANALYZER
# =========================

def analyze_dataset(df: pd.DataFrame):
    insights = []

    # 🔥 Clean + detect datetime
    df = detect_datetime(df)

    numeric_cols = df.select_dtypes(include=['number']).columns.tolist()
    categorical_cols = df.select_dtypes(include=['object']).columns.tolist()
    date_cols = df.select_dtypes(include=['datetime']).columns.tolist()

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

            if abs(change_pct) > 5:
                direction = "increased" if change_pct > 0 else "decreased"

                insights.append({
                    "type": "trend",
                    "priority": "high",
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
                    "priority": "medium",
                    "context_text": f"{top} leads in {num} with {value}"
                })

    # =========================
    # 🔥 3. MIN / MAX
    # =========================
    for col in numeric_cols:
        insights.append({
            "type": "insight",
            "priority": "low",
            "context_text": f"Highest {col} is {df[col].max()}"
        })

        insights.append({
            "type": "insight",
            "priority": "low",
            "context_text": f"Lowest {col} is {df[col].min()}"
        })

    # =========================
    # 🔥 4. OUTLIERS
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
                    "priority": "high",
                    "context_text": f"{col} contains {len(outliers)} outliers"
                })

    # =========================
    # 🔥 5. SMART CHARTS
    # =========================
    num_col = pick_numeric(df)
    cat_col = pick_categorical(df)
    date_col = safe_first(date_cols)

    # 📈 Line chart (time series)
    if date_col and num_col:
        insights.append({
            "type": "recommendation",
            "priority": "high",
            "context_text": f"Trend detected in {num_col}",
            "action": {
                "action": "add_chart",
                "chart": {
                    "type": "line_chart",
                    "x": date_col,
                    "y": num_col,
                    "title": f"{num_col} Over Time"
                }
            }
        })

    # 📊 Bar chart (category)
    if cat_col and num_col:
        insights.append({
            "type": "recommendation",
            "priority": "medium",
            "context_text": f"Compare {num_col} across {cat_col}",
            "action": {
                "action": "add_chart",
                "chart": {
                    "type": "bar_chart",
                    "x": cat_col,
                    "y": num_col,
                    "title": f"{num_col} by {cat_col}"
                }
            }
        })

    # 🥧 Pie chart (distribution)
    if cat_col and num_col:
        insights.append({
            "type": "recommendation",
            "priority": "low",
            "context_text": f"Distribution of {cat_col}",
            "action": {
                "action": "add_chart",
                "chart": {
                    "type": "pie_chart",
                    "x": cat_col,
                    "y": num_col,
                    "title": f"{cat_col} Distribution"
                }
            }
        })

    # =========================
    # 🔥 6. SORT + LIMIT
    # =========================
    insights = sorted(
        insights,
        key=lambda x: {"high": 0, "medium": 1, "low": 2}.get(x.get("priority", "low"))
    )[:10]

    # =========================
    # 🔥 7. VALIDATE
    # =========================
    insights = validate_insights(insights, df)

    return insights