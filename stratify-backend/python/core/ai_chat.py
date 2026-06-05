import pandas as pd
import traceback
from typing import Optional
import re
import difflib

from sklearn.linear_model import LinearRegression
from sklearn.cluster import KMeans
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import silhouette_score


# ─────────────────────────────────────────────
# Utility Helpers
# ─────────────────────────────────────────────

def _numeric_cols(df: pd.DataFrame) -> list[str]:
    return df.select_dtypes(include="number").columns.tolist()


def _text_cols(df: pd.DataFrame) -> list[str]:
    return df.select_dtypes(include=["object", "category"]).columns.tolist()


def _find_column(df: pd.DataFrame, question: str) -> Optional[str]:
    # Sort columns by length (longest first) to prevent sub-string matching bugs
    sorted_cols = sorted(df.columns, key=len, reverse=True)
    
    # 1. Quick direct lowercase match
    for col in sorted_cols:
        if col.lower() in question:
            return col
            
    # 2. Fallback to fuzzy matching if there's a typo
    words = question.split()
    for word in words:
        matches = difflib.get_close_matches(word, [c.lower() for c in sorted_cols], n=1, cutoff=0.7)
        if matches:
            return next(c for c in sorted_cols if c.lower() == matches[0])
    return None


def _format_number(val: float) -> str:
    """Format numbers naturally — skip decimals for whole numbers."""
    return f"{val:,.0f}" if val == int(val) else f"{val:,.2f}"


def _suggestion_chips(exclude: list[str] = None) -> list[str]:
    all_chips = [
        "Give me a dataset overview",
        "Find trends and outliers",
        "Calculate key metrics",
        "Show me a chart",
    ]
    if exclude:
        return [c for c in all_chips if c not in exclude]
    return all_chips


# ─────────────────────────────────────────────
# Analytics Helpers
# ─────────────────────────────────────────────

def _quick_stats_snapshot(df: pd.DataFrame) -> str:
    """Generate a brief, human-friendly stats snapshot for the fallback."""
    cols = _numeric_cols(df)
    if not cols:
        return "There are no numeric columns in this dataset to crunch numbers on."

    lines = ["Here's a quick peek at the numbers:\n"]
    for col in cols[:3]:
        mean = df[col].mean()
        low  = df[col].min()
        high = df[col].max()
        lines.append(
            f"- **{col}** averages **{_format_number(mean)}**, "
            f"ranging from {_format_number(low)} to {_format_number(high)}."
        )
    return "\n".join(lines)


def _detect_outliers(df: pd.DataFrame) -> list[dict]:
    """Run IQR-based outlier detection across numeric columns."""
    results = []
    for col in _numeric_cols(df):
        q1, q3 = df[col].quantile(0.25), df[col].quantile(0.75)
        iqr = q3 - q1
        lower, upper = q1 - 1.5 * iqr, q3 + 1.5 * iqr
        outliers = df[(df[col] < lower) | (df[col] > upper)]
        if not outliers.empty:
            results.append({
                "column": col,
                "count": len(outliers),
                "lower": lower,
                "upper": upper,
            })
    return results


def _is_display_column_intent(question: str) -> bool:
    """
    Detect intent to display raw column values.
    Matches phrases like: 'show column X', 'display column X',
    'list column X', 'show me the X column', 'what are the values in X'
    """
    patterns = [
        r"\b(show|display|list|print|give me|what are)\b.{0,20}\bcolumn\b",
        r"\bcolumn\b.{0,20}\b(values|data|entries|records|content)\b",
        r"\bvalues (in|of|for) (the )?column\b",
        r"\bshow me (the )?(\w+ )?column\b",
    ]
    return any(re.search(p, question) for p in patterns)


def _is_display_row_intent(question: str) -> bool:
    """
    Detect intent to display a specific row.
    Matches phrases like: 'show row 3', 'display row 0', 'give me row 5'
    """
    patterns = [
        r"\b(show|display|list|print|give me|fetch|get)\b.{0,20}\brow\b.{0,10}\d+",
        r"\brow\b.{0,10}\d+",
    ]
    return any(re.search(p, question) for p in patterns)


def _extract_row_number(question: str) -> Optional[int]:
    """Pull the first integer from a row-display question."""
    match = re.search(r"\d+", question)
    return int(match.group()) if match else None


# ─────────────────────────────────────────────
# Intent Handlers
# ─────────────────────────────────────────────

def _handle_kmeans_clustering(df: pd.DataFrame, question: str, clickable_columns: list) -> dict:
    num_cols = _numeric_cols(df)
    if len(num_cols) < 2:
        return {
            "type": "text",
            "answer": "Clustering requires at least two numeric features to group patterns together.",
            "columns": clickable_columns,
            "suggestions": _suggestion_chips()
        }
        
    # Standardize data and handle missing values
    features = num_cols[:4]  # Let's cap at the first 4 numeric columns for sanity
    working_df = df[features].dropna()
    
    if len(working_df) < 5:
        return {"type": "text", "answer": "Not enough complete data points to cluster accurately.", "columns": clickable_columns, "suggestions": []}

    # Scale variables so larger metrics don't dominate the distance calculations
    scaler = StandardScaler()
    scaled_data = scaler.fit_transform(working_df)
    
    # Try to find a specified cluster count (e.g., "3 clusters"), default to 3
    num_clusters = 3
    cluster_match = re.search(r"(\d+)\s*cluster", question)
    if cluster_match:
        num_clusters = min(max(int(cluster_match.group(1)), 2), 6)
    else:
        best_k = 3
        best_score = -1
        for k in range(2, 6):
            if k >= len(working_df):
                break
            km = KMeans(n_clusters=k, random_state=42, n_init="auto")
            labels = km.fit_predict(scaled_data)
            score = silhouette_score(scaled_data, labels)
            if score > best_score:
                best_score = score
                best_k = k
        num_clusters = best_k


    # Fit K-Means
    kmeans = KMeans(n_clusters=num_clusters, random_state=42, n_init="auto")
    working_df["cluster_id"] = kmeans.fit_predict(scaled_data)
    best_k = 3
    best_score = -1
    for k in range(2, 6):
        km = KMeans(n_clusters=k, random_state=42, n_init="auto")
        labels = km.fit_predict(scaled_data)
        score = silhouette_score(scaled_data, labels)
        if score > best_score:
            best_score = score
            best_k = k
    num_clusters = best_k
    
    # Compile cluster statistics summaries
    cluster_summary_lines = []
    counts = working_df["cluster_id"].value_counts()
    
    for i in range(num_clusters):
        c_size = counts.get(i, 0)
        cluster_summary_lines.append(f"| **Cluster {i}** | {c_size:,} rows |")

    answer = (
        f"### 🧬 K-Means Clustering Allocation\n\n"
        f"I grouped your rows into **{num_clusters} computational segments** using standard Euclidean distance across: "
        f"{', '.join(f'`{f}`' for f in features)}.\n\n"
        f"| Segment Group | Cardinality (Size) |\n"
        f"|---|---|\n"
        + "\n".join(cluster_summary_lines)
    )

    return {
        "type": "action",
        "action_type": "UPDATE_TABLE_CLUSTERS",
        "cluster_assignments": working_df["cluster_id"].to_dict(), # mapping index -> cluster ID
        "answer": answer,
        "columns": clickable_columns,
        "suggestions": _suggestion_chips()
    }


def _handle_overview(df: pd.DataFrame, clickable_columns: list) -> dict:
    rows     = len(df)
    cols     = len(df.columns)
    num_cols = _numeric_cols(df)
    cat_cols = _text_cols(df)
    null_pct = (df.isnull().sum().sum() / df.size * 100) if df.size else 0
    col_list = ", ".join(f"`{c}`" for c in df.columns[:8])
    more     = f" and {len(df.columns) - 8} more" if len(df.columns) > 8 else ""

    size_comment = "That's a solid dataset." if rows > 500 else "A compact, focused dataset."
    answer = (
        f"### Dataset Overview\n\n"
        f"You've got **{rows:,} rows** and **{cols} columns** to work with. "
        f"{size_comment}\n\n"
        f"**Columns:** {col_list}{more}\n\n"
        f"| | Count |\n|---|---|\n"
        f"| Numeric columns | {len(num_cols)} |\n"
        f"| Categorical columns | {len(cat_cols)} |\n"
        f"| Missing values | {df.isnull().sum().sum():,} ({null_pct:.1f}% of cells) |\n\n"
    )

    if null_pct > 10:
        answer += f"> ⚠️ **Heads up:** {null_pct:.1f}% of your data is missing. Worth investigating before drawing conclusions.\n"
    elif null_pct == 0:
        answer += "✅ No missing values, clean dataset!\n"

    return {
        "type": "text",
        "answer": answer,
        "columns": clickable_columns,
        "suggestions": _suggestion_chips(exclude=["Give me a dataset overview"]),
    }


def _handle_metrics(df: pd.DataFrame, clickable_columns: list) -> dict:
    numeric_df = df.select_dtypes(include="number")

    if numeric_df.empty:
        return {
            "type": "text",
            "answer": "There aren't any numeric columns in this dataset, so there's nothing to calculate metrics on. Try asking for an overview instead.",
            "columns": clickable_columns,
            "suggestions": _suggestion_chips(),
        }

    rows = []
    for col in numeric_df.columns:
        mean = numeric_df[col].mean()
        med  = numeric_df[col].median()
        mx   = numeric_df[col].max()
        mn   = numeric_df[col].min()
        std  = numeric_df[col].std()
        rows.append(
            f"| **{col}** | {_format_number(mean)} | {_format_number(med)} "
            f"| {_format_number(mn)} → {_format_number(mx)} | {_format_number(std)} |"
        )

    answer = (
        "### Key Metrics\n\n"
        "Here's the statistical breakdown across all numeric columns:\n\n"
        "| Column | Mean | Median | Range | Std Dev |\n"
        "|---|---|---|---|---|\n"
        + "\n".join(rows)
    )

    return {
        "type": "text",
        "answer": answer,
        "columns": clickable_columns,
        "suggestions": _suggestion_chips(exclude=["Calculate key metrics"]),
    }


def _handle_trends(df: pd.DataFrame, clickable_columns: list) -> dict:
    null_total = int(df.isnull().sum().sum())
    outliers   = _detect_outliers(df)

    if outliers:
        table_rows = "\n".join(
            f"| `{o['column']}` | {o['count']} rows | "
            f"{_format_number(o['lower'])} to {_format_number(o['upper'])} |"
            for o in outliers
        )
        answer = (
            f"### Trends & Outliers\n\n"
            f"I ran an IQR scan across your numeric columns. Here's what stood out:\n\n"
            f"| Column | Outlier Rows | Expected Range |\n"
            f"|---|---|---|\n"
            f"{table_rows}\n\n"
        )
        if null_total:
            answer += f"Also worth noting: **{null_total:,} missing values** were found across the dataset.\n"
        answer += (
            "\n> These outliers might be data entry errors, genuinely extreme cases, "
            "or just natural variation — worth a closer look!"
        )
    else:
        answer = (
            "### Trends & Outliers\n\n"
            "Good news — your data looks pretty clean! "
            f"No statistical outliers were flagged using the IQR method"
            f"{f', though there are **{null_total:,} missing values** to be aware of' if null_total else ''}.\n\n"
            "The distribution across numeric columns appears normal. "
            "You can dig into individual columns for a deeper look."
        )

    return {
        "type": "text",
        "answer": answer,
        "columns": clickable_columns,
        "suggestions": _suggestion_chips(exclude=["Find trends and outliers"]),
    }


def _handle_show_column(df: pd.DataFrame, question: str, clickable_columns: list) -> dict:
    """
    Display every value in a single column as a clean list/table.
    Triggered by: 'show column sales', 'display the region column', etc.
    """
    col = _find_column(df, question)

    if not col:
        return {
            "type": "text",
            "answer": (
                "I couldn't tell which column you wanted to see. "
                "Try something like 'show column Sales' or click a column chip below."
            ),
            "columns": clickable_columns,
            "suggestions": _suggestion_chips(),
        }

    series  = df[col].reset_index(drop=True)
    total   = len(series)
    missing = int(series.isnull().sum())

    # Build a clean indexed table — cap display at 100 rows to avoid walls of text
    MAX_ROWS = 100
    display_series = series.head(MAX_ROWS)

    table_rows = "\n".join(
        f"| {i} | {'' if pd.isna(v) else v} |"
        for i, v in display_series.items()
    )

    truncation_note = (
        f"\n\n> Showing first {MAX_ROWS} of {total:,} rows."
        if total > MAX_ROWS else ""
    )

    answer = (
        f"### Column: `{col}`\n\n"
        f"**{total:,} entries** — "
        f"{'no missing values' if missing == 0 else f'{missing:,} missing ({missing/total*100:.1f}%)'}\n\n"
        f"| # | {col} |\n"
        f"|---|---|\n"
        f"{table_rows}"
        f"{truncation_note}"
    )

    return {
        "type": "column_display",
        "column": col,
        "answer": answer,
        "columns": clickable_columns,
        "suggestions": _suggestion_chips(),
    }


def _handle_show_row(df: pd.DataFrame, question: str, clickable_columns: list) -> dict:
    """
    Display all field values for a single row by index.
    Triggered by: 'show row 3', 'display row 0', 'give me row 7', etc.
    """
    row_number = _extract_row_number(question)

    if row_number is None:
        return {
            "type": "text",
            "answer": (
                "I need a row number to look up. "
                "Try something like 'show row 3' or 'display row 0'."
            ),
            "columns": clickable_columns,
            "suggestions": _suggestion_chips(),
        }

    total_rows = len(df)

    if row_number < 0 or row_number >= total_rows:
        return {
            "type": "text",
            "answer": (
                f"Row **{row_number}** doesn't exist — this dataset only has "
                f"**{total_rows:,} rows** (index 0 to {total_rows - 1})."
            ),
            "columns": clickable_columns,
            "suggestions": _suggestion_chips(),
        }

    row = df.iloc[row_number]

    table_rows = "\n".join(
        f"| `{col}` | {'' if pd.isna(val) else val} |"
        for col, val in row.items()
    )

    answer = (
        f"### Row {row_number}\n\n"
        f"Here are all **{len(df.columns)} fields** for row index **{row_number}**:\n\n"
        f"| Column | Value |\n"
        f"|---|---|\n"
        f"{table_rows}"
    )

    return {
        "type": "row_display",
        "row_index": row_number,
        "answer": answer,
        "columns": clickable_columns,
        "suggestions": _suggestion_chips(),
    }


def _handle_column_analysis(df: pd.DataFrame, question: str, clickable_columns: list) -> dict:
    col = _find_column(df, question)

    if not col:
        return {
            "type": "text",
            "answer": (
                "I couldn't figure out which column you meant. "
                "Try clicking one of the column chips below, or mention the column name explicitly."
            ),
            "columns": clickable_columns,
            "suggestions": _suggestion_chips(),
        }

    series      = df[col]
    total       = len(series)
    missing     = int(series.isnull().sum())
    missing_pct = (missing / total * 100) if total else 0

    if pd.api.types.is_numeric_dtype(series):
        mean = series.mean()
        med  = series.median()
        mn   = series.min()
        mx   = series.max()
        std  = series.std()

        answer = (
            f"### Column Analysis: `{col}`\n\n"
            f"This is a **numeric column** with {total:,} entries "
            f"({'no missing values' if missing == 0 else f'{missing:,} missing ({missing_pct:.1f}%)'}).\n\n"
            f"| Stat | Value |\n|---|---|\n"
            f"| Mean | {_format_number(mean)} |\n"
            f"| Median | {_format_number(med)} |\n"
            f"| Min | {_format_number(mn)} |\n"
            f"| Max | {_format_number(mx)} |\n"
            f"| Std Dev | {_format_number(std)} |\n"
        )

        if abs(mean - med) > std * 0.5:
            direction = "higher" if mean > med else "lower"
            answer += (
                f"\n> The mean is notably {direction} than the median, "
                "which usually suggests the data is skewed — possibly by a few extreme values."
            )

        if any(w in question for w in ["highest", "top", "peak", "maximum", "best"]):
            top = df.nlargest(3, col)
            label_col = next((c for c in df.columns if c != col), col)
            answer += "\n\n**Top 3 records:**\n"
            for _, row in top.iterrows():
                answer += f"- {row.get(label_col, '—')}: **{_format_number(row[col])}**\n"

        elif any(w in question for w in ["lowest", "bottom", "minimum", "worst"]):
            bot = df.nsmallest(3, col)
            label_col = next((c for c in df.columns if c != col), col)
            answer += "\n\n**Bottom 3 records:**\n"
            for _, row in bot.iterrows():
                answer += f"- {row.get(label_col, '—')}: **{_format_number(row[col])}**\n"

    else:
        unique   = series.nunique()
        modes    = series.mode()
        top_val  = modes[0] if not modes.empty else "N/A"
        top_freq = int((series == top_val).sum()) if top_val != "N/A" else 0
        top_pct  = (top_freq / total * 100) if total else 0

        answer = (
            f"### Column Analysis: `{col}`\n\n"
            f"This is a **categorical column** with {total:,} entries "
            f"({'no missing values' if missing == 0 else f'{missing:,} missing ({missing_pct:.1f}%)'}).\n\n"
            f"- **{unique}** unique values\n"
            f"- Most common: **\"{top_val}\"** — appears {top_freq:,} times ({top_pct:.1f}% of rows)\n"
        )

        if unique <= 10:
            counts = series.value_counts().head(5)
            answer += "\n**Value breakdown:**\n"
            for val, cnt in counts.to_dict().items():
                bar = "█" * int(cnt / total * 20) if total else ""
                answer += f"- `{val}`: {cnt:,} ({cnt/total*100:.1f}%)  {bar}\n"

    return {
        "type": "text",
        "answer": answer,
        "columns": clickable_columns,
        "suggestions": _suggestion_chips(),
    }


def _handle_chart(df: pd.DataFrame, question: str, clickable_columns: list) -> dict:
    num = _numeric_cols(df)
    cat = _text_cols(df)

    if not num or not cat:
        return {
            "type": "text",
            "answer": (
                "To generate a chart I need at least one text column (for the X-axis) "
                "and one numeric column (for the Y-axis). "
                "Check your dataset structure and try again."
            ),
            "columns": clickable_columns,
            "suggestions": _suggestion_chips(),
        }

    x = cat[0]
    y = num[0]
    chart_type = (
        "bar"     if any(w in question for w in ["bar", "column"]) else
        "scatter" if "scatter" in question else
        "area"    if "area" in question else
        "line"
    )

    return {
        "type": "action",
        "action_type": "RENDER_CHART",
        "chart_config": {"type": chart_type, "x_axis_field": x, "y_axis_field": y},
        "answer": (
            f"### Chart Ready\n\n"
            f"Plotting **{y}** by **{x}** as a **{chart_type} chart**. "
            f"The visualization has been pushed to your dashboard."
        ),
        "columns": clickable_columns,
        "suggestions": _suggestion_chips(exclude=["Show me a chart"]),
    }

def _handle_meta_thinking(df: pd.DataFrame, clickable_columns: list) -> dict:
    """Demonstrates how the engine thinks by immediately executing calculations on the uploaded user file."""
    if df.empty:
        return {
            "type": "text",
            "answer": (
                "### 🧠 How I Think\n\n"
                "I process your data using Python engines (`pandas` and `scikit-learn`) to run natural language intent parsing, "
                "outlier checks, regression, and clustering algorithms.\n\n"
                "⚠️ **Right now, I can't show you this in action because no active file data is detected.** Please upload an Excel or CSV file to test my reasoning!"
            ),
            "columns": [],
            "suggestions": _suggestion_chips(),
        }

    rows = len(df)
    cols = len(df.columns)
    num_cols = _numeric_cols(df)
    
    # Run immediate baseline background processes on their data
    outliers = _detect_outliers(df)
    null_count = int(df.isnull().sum().sum())
    completeness = (df.notnull().sum().sum() / df.size * 100) if df.size else 0

    # Format localized summaries based on the calculations
    if outliers:
        anomaly_text = f"Flagged potential anomalies across **{len(outliers)} numeric column(s)** using the Interquartile Range method: \n   $$IQR = Q_3 - Q_1$$"
    else:
        anomaly_text = "Ran an IQR boundary scan across your numeric fields and found **no glaring mathematical outliers**."

    answer = (
        f"### 🧠 My Live Thinking Process: `{rows:,} Rows` × `{cols} Columns`\n\n"
        f"Instead of guessing, here is exactly how I just analyzed your uploaded data using my processing pipelines:\n\n"
        f"1. **Structural Footprint Scan:** I mapped out your data matrix structure. Your file has parsed successfully into "
        f"**{len(num_cols)} numeric attributes** and **{len(_text_cols(df))} categorical text fields**.\n\n"
        f"2. **Data Quality Calculation:** I scanned all {df.size:,} cell coordinates. Data integrity checks show "
        f"**{completeness:.1f}% data completeness** ({null_count:,} total empty cells found).\n\n"
        f"3. **Statistical Anomaly Evaluation:** {anomaly_text}\n\n"
        f"--- \n\n"
        f"### 🚀 Next Step Execution\n"
        f"Because this data context is live in my memory, I am primed to run deeper statistical models. "
        f"Tell me what to execute next:\n"
        f"- *'Run a cluster analysis'* (Applies K-Means segmentation via `scikit-learn` Standard Scaler)\n"
        f"- *'Show me a trendline'* (Calculates a best-fit Linear Regression line: $y = mx + b$)"
    )

    return {
        "type": "text",
        "answer": answer,
        "columns": clickable_columns,
        "suggestions": ["Find trends and outliers", "Calculate key metrics", "Run a cluster segment"],
    }


# ─────────────────────────────────────────────
# Find Column
# ─────────────────────────────────────────────
def _find_column(df: pd.DataFrame, question: str) -> Optional[str]:
    # Try a quick direct match first
    for col in df.columns:
        if col.lower() in question:
            return col
            
    # Fallback to fuzzy matching if the user made a typo
    words = question.split()
    for word in words:
        matches = difflib.get_close_matches(word, [c.lower() for c in df.columns], n=1, cutoff=0.7)
        if matches:
            # Find original case-sensitive column name
            return next(c for c in df.columns if c.lower() == matches[0])
    return None

def _handle_linear_regression(df: pd.DataFrame, question: str, clickable_columns: list) -> dict:
    num_cols = _numeric_cols(df)
    if len(num_cols) < 2:
        return {
            "type": "text",
            "answer": "Linear regression requires at least **two numeric columns** (an independent X variable and a dependent Y variable).",
            "columns": clickable_columns,
            "suggestions": _suggestion_chips()
        }
    
    x_col = _find_column(df, question) or num_cols[0]
    remaining_num = [c for c in num_cols if c != x_col]
    y_col = remaining_num[0] if remaining_num else num_cols[1]
    
    clean_df = df[[x_col, y_col]].dropna()
    if len(clean_df) < 3:
        return {"type": "text", "answer": "Not enough data entries to calculate a trendline.", "columns": clickable_columns, "suggestions": []}
        
    X = clean_df[[x_col]].values
    y = clean_df[y_col].values
    
    model = LinearRegression()
    model.fit(X, y)
    
    slope = model.coef_[0]
    intercept = model.intercept_
    r_squared = model.score(X, y)
    
    answer = (
        f"### 📈 Linear Regression Results\n\n"
        f"I fit a linear model predicting **{y_col}** based on **{x_col}**:\n\n"
        f"- **Equation:** `{y_col} = ({_format_number(slope)} * {x_col}) + {_format_number(intercept)}`\n"
        f"- **R² Score:** `{r_squared:.4f}` ({r_squared*100:.1f}% of the variance explained).\n\n"
        f"> I've pushed a scatter plot with the calculated trendline back to your dashboard viewport."
    )
    
    return {
        "type": "action",
        "action_type": "RENDER_REGRESSION_CHART",
        "chart_config": {
            "type": "scatter_with_line",
            "x_axis_field": x_col,
            "y_axis_field": y_col,
            "slope": float(slope),
            "intercept": float(intercept)
        },
        "answer": answer,
        "columns": clickable_columns,
        "suggestions": _suggestion_chips()
    }


# ─────────────────────────────────────────────
# Main Entry Point
# ─────────────────────────────────────────────

def process_ai_query(payload: dict) -> dict:
    """
    Route a natural-language question about a dataset to the right handler.
    Returns a structured response dict with `answer`, `columns`, and `suggestions`.
    """
    try:
        raw_question = payload.get("question", "").strip()
        question     = raw_question.lower()

        # Pull data — supports two payload shapes
        dashboard = payload.get("dashboard", {})
        raw_data  = dashboard.get("data") or payload.get("dashboard_meta", {}).get("data", [])
        df        = pd.DataFrame(raw_data) if raw_data else pd.DataFrame()
        clickable = list(df.columns) if not df.empty else []
        base_chips = _suggestion_chips()

        # ── Validation ────────────────────────────────
        if not raw_question or len(question) <= 1 or question.isnumeric():
            return {
                "type": "text",
                "answer": (
                    "That message was a little too short for me to work with. "
                    "Try asking something like 'give me an overview' or 'find any outliers'. "
                    "You can also tap one of the suggestions below to get started."
                ),
                "columns": clickable,
                "suggestions": base_chips,
            }

        # ── Meta-Thinking Trigger ────────────────────
        thinking_triggers = ["how do you think", "explain your logic", "how do you work", "what is your algorithm"]
        if any(t in question for t in thinking_triggers):
            return _handle_meta_thinking(df, clickable)
            
        # ── Greetings ─────────────────────────────────
        greetings = {"hi", "hello", "hey", "greetings", "yo", "sup", "howdy"}
        if question in greetings:
            return {
                "type": "text",
                "answer": (
                    "### Hey there! 👋\n\n"
                    "I'm your data analytics assistant. Load up a dataset and I can help you "
                    "explore it, spot outliers, calculate metrics, or generate charts. "
                    "What would you like to know?"
                ),
                "columns": clickable,
                "suggestions": base_chips,
            }

        # ── Identity / Help ───────────────────────────
        help_triggers = ["help", "what can you do", "capabilities", "who are you", "how do you work"]
        if any(t in question for t in help_triggers):
            return {
                "type": "text",
                "answer": (
                    "### What I can help with\n\n"
                    "I'm a conversational analytics assistant. Here's what I do well:\n\n"
                    "- **Overview** — structure, column types, missing data at a glance\n"
                    "- **Metrics** — mean, median, range, and standard deviation for every numeric column\n"
                    "- **Outlier detection** — IQR-based anomaly scanning across your data\n"
                    "- **Show column** — display all raw values in a specific column\n"
                    "- **Show row** — display every field for a specific row by index\n"
                    "- **Column deep-dives** — click any column chip or ask about a specific one\n"
                    "- **Charts** — ask for a bar, line, area, or scatter chart\n\n"
                    "Just ask naturally — no commands needed."
                ),
                "columns": clickable,
                "suggestions": base_chips,
            }

        # ── Closing / Thanks ──────────────────────────
        farewells = {"thanks", "thank you", "cheers", "awesome", "perfect", "great", "cool", "bye", "done"}
        if question in farewells:
            return {
                "type": "text",
                "answer": "Happy to help! Let me know if you want to dig into anything else.",
                "columns": clickable,
                "suggestions": base_chips,
            }

        # ── Empty dataset guard ───────────────────────
        if df.empty:
            return {
                "type": "text",
                "answer": (
                    "There's no data loaded yet. "
                    "Upload a dataset or connect a data source to get started."
                ),
                "columns": [],
                "suggestions": base_chips,
            }

        # ── Intent routing ─────────────────────────────
        # 1. Row display — check before columns so indices don't trip column matches
        if _is_display_row_intent(question):
            return _handle_show_row(df, question, clickable)

        # 2. Column display — show raw values for one column
        if _is_display_column_intent(question):
            return _handle_show_column(df, question, clickable)

        # 3. Machine Learning Algorithms (Linear Regression & K-Means Clustering)
        regression_triggers = ["predict", "regression", "forecast", "line of best fit"]
        clustering_triggers = ["cluster", "group", "kmeans", "segments"]
        
        if any(w in question for w in regression_triggers):
            return _handle_linear_regression(df, question, clickable)

        if any(w in question for w in clustering_triggers):
            return _handle_kmeans_clustering(df, question, clickable)

        # 4. Specific Column Deep Dive / Metrics — PRIORITY CHECK
        if "analyze column" in question or "tell me about" in question or _find_column(df, question):
            return _handle_column_analysis(df, question, clickable)

        # 5. Global Dataset Overview
        if any(w in question for w in ["overview", "summary", "describe", "what's in", "tell me about the data"]):
            return _handle_overview(df, clickable)

        # 6. Global Metrics breakdown (only fires if no specific column is specified)
        if any(w in question for w in ["metric", "statistic", "average", "mean", "calculate"]):
            return _handle_metrics(df, clickable)

        # 7. Global Trends & Outliers
        if any(w in question for w in ["trend", "anomal", "outlier", "unusual", "spike", "drop", "weird"]):
            return _handle_trends(df, clickable)

        # 8. Visualization / Charts
        if any(w in question for w in ["chart", "graph", "plot", "visualize", "show me"]):
            return _handle_chart(df, question, clickable)

        # ── Fallback ──────────────────────────────────
        snapshot = _quick_stats_snapshot(df)
        return {
            "type": "text",
            "answer": (
                f"I wasn't sure exactly what you meant by *\"{raw_question}\"*, "
                f"but here's a quick snapshot of your data to get you oriented:\n\n"
                f"{snapshot}\n\n"
                f"Try one of the suggestions below for a more targeted analysis."
            ),
            "columns": clickable,
            "suggestions": base_chips,
        }

    except Exception as e:
        print(f"[ERROR] process_ai_query failed: {e}")
        traceback.print_exc()
        return {
            "type": "text",
            "answer": "Something went wrong on my end. Try rephrasing your question or reloading the dataset.",
            "columns": [],
            "suggestions": [],
        }