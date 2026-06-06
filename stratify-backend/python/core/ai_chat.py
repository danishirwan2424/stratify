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
    """
    Match a column name from a natural language question.
    Sorted longest-first to prevent substring collisions (e.g. 'sales' 
    matching before 'total sales').
    """
    sorted_cols = sorted(df.columns, key=len, reverse=True)

    # 1. Direct lowercase substring match
    for col in sorted_cols:
        if col.lower() in question:
            return col

    # 2. Fuzzy fallback for typos
    words = question.split()
    for word in words:
        matches = difflib.get_close_matches(word, [c.lower() for c in sorted_cols], n=1, cutoff=0.7)
        if matches:
            return next(c for c in sorted_cols if c.lower() == matches[0])

    return None


def _format_number(val: float) -> str:
    """Format numbers naturally — no decimals for whole numbers."""
    try:
        return f"{val:,.0f}" if val == int(val) else f"{val:,.2f}"
    except (ValueError, OverflowError):
        return str(val)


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
    """IQR-based outlier detection across all numeric columns."""
    results = []
    for col in _numeric_cols(df):
        q1, q3 = df[col].quantile(0.25), df[col].quantile(0.75)
        iqr    = q3 - q1
        lower, upper = q1 - 1.5 * iqr, q3 + 1.5 * iqr
        outliers = df[(df[col] < lower) | (df[col] > upper)]
        if not outliers.empty:
            results.append({
                "column": col,
                "count":  len(outliers),
                "lower":  lower,
                "upper":  upper,
            })
    return results


def _is_display_column_intent(question: str) -> bool:
    patterns = [
        r"\b(show|display|list|print|give me|what are)\b.{0,20}\bcolumn\b",
        r"\bcolumn\b.{0,20}\b(values|data|entries|records|content)\b",
        r"\bvalues (in|of|for) (the )?column\b",
        r"\bshow me (the )?(\w+ )?column\b",
    ]
    return any(re.search(p, question) for p in patterns)


def _is_display_row_intent(question: str) -> bool:
    patterns = [
        r"\b(show|display|list|print|give me|fetch|get)\b.{0,20}\brow\b.{0,10}\d+",
        r"\brow\b.{0,10}\d+",
    ]
    return any(re.search(p, question) for p in patterns)


def _extract_row_number(question: str) -> Optional[int]:
    match = re.search(r"\d+", question)
    return int(match.group()) if match else None


def _extract_top_n(question: str, default: int = 5) -> int:
    """Pull 'top N' or 'bottom N' count from a question."""
    match = re.search(r"\b(top|bottom|first|last)\s+(\d+)\b", question)
    return int(match.group(2)) if match else default


# ─────────────────────────────────────────────
# Knowledge Context Integration
# ─────────────────────────────────────────────

def _enrich_answer_with_context(answer: str, question: str, system_context: str) -> str:
    """
    If a learned knowledge context exists and the question seems to ask
    about a metric that has a known baseline, append a grounding note.
    This avoids the AI making up numbers while still being informative.
    """
    if not system_context:
        return answer

    # Look for any numeric baseline values in the context that relate to the question
    # e.g., if context says "total=1,234.00" and question mentions that column
    baseline_match = re.search(r"total=([0-9,\.]+)", system_context)
    if baseline_match and any(w in question for w in ["total", "sum", "overall"]):
        total_val = baseline_match.group(1)
        answer += f"\n\n> 📚 **Cross-reference:** The learned knowledge base recorded a baseline total of **{total_val}** for this metric."

    return answer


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
            "suggestions": _suggestion_chips(),
        }

    features   = num_cols[:4]
    working_df = df[features].dropna()

    if len(working_df) < 5:
        return {
            "type": "text",
            "answer": "Not enough complete data points to cluster accurately.",
            "columns": clickable_columns,
            "suggestions": [],
        }

    scaler      = StandardScaler()
    scaled_data = scaler.fit_transform(working_df)

    # Respect an explicit cluster count; otherwise find the best k via silhouette
    cluster_match = re.search(r"(\d+)\s*cluster", question)
    if cluster_match:
        num_clusters = min(max(int(cluster_match.group(1)), 2), 6)
    else:
        best_k, best_score = 3, -1
        for k in range(2, min(7, len(working_df))):
            km     = KMeans(n_clusters=k, random_state=42, n_init="auto")
            labels = km.fit_predict(scaled_data)
            score  = silhouette_score(scaled_data, labels)
            if score > best_score:
                best_score, best_k = score, k
        num_clusters = best_k

    # Single fit with the chosen k
    kmeans = KMeans(n_clusters=num_clusters, random_state=42, n_init="auto")
    working_df = working_df.copy()
    working_df["cluster_id"] = kmeans.fit_predict(scaled_data)

    counts = working_df["cluster_id"].value_counts()
    cluster_summary_lines = [
        f"| **Cluster {i}** | {counts.get(i, 0):,} rows |"
        for i in range(num_clusters)
    ]

    answer = (
        f"### 🧬 K-Means Clustering\n\n"
        f"Grouped your rows into **{num_clusters} segments** across: "
        f"{', '.join(f'`{f}`' for f in features)}.\n\n"
        f"| Segment | Size |\n|---|---|\n"
        + "\n".join(cluster_summary_lines)
    )

    return {
        "type": "action",
        "action_type": "UPDATE_TABLE_CLUSTERS",
        "cluster_assignments": working_df["cluster_id"].to_dict(),
        "answer": answer,
        "columns": clickable_columns,
        "suggestions": _suggestion_chips(),
    }


def _handle_overview(df: pd.DataFrame, clickable_columns: list, system_context: str = "") -> dict:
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
        answer += "✅ No missing values — clean dataset!\n"

    # If the knowledge store has multi-dataset context, surface it
    if system_context and "dataset(s)" in system_context:
        answer += "\n> 📚 **Knowledge base active** — I have learned context from prior imports to help ground my answers.\n"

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
            "answer": "There aren't any numeric columns in this dataset, so there's nothing to calculate metrics on.",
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
        "Statistical breakdown across all numeric columns:\n\n"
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
            f"IQR scan results across your numeric columns:\n\n"
            f"| Column | Outlier Rows | Expected Range |\n"
            f"|---|---|---|\n"
            f"{table_rows}\n\n"
        )
        if null_total:
            answer += f"Also: **{null_total:,} missing values** found across the dataset.\n"
        answer += (
            "\n> These outliers might be data entry errors, genuinely extreme cases, "
            "or natural variation — worth a closer look!"
        )
    else:
        answer = (
            "### Trends & Outliers\n\n"
            "Good news — your data looks clean! "
            f"No statistical outliers flagged using the IQR method"
            f"{f', though there are **{null_total:,} missing values** to be aware of' if null_total else ''}.\n\n"
            "Distribution across numeric columns appears normal."
        )

    return {
        "type": "text",
        "answer": answer,
        "columns": clickable_columns,
        "suggestions": _suggestion_chips(exclude=["Find trends and outliers"]),
    }


def _handle_show_column(df: pd.DataFrame, question: str, clickable_columns: list) -> dict:
    col = _find_column(df, question)

    if not col:
        return {
            "type": "text",
            "answer": (
                "I couldn't tell which column you wanted. "
                "Try 'show column Sales' or click a column chip below."
            ),
            "columns": clickable_columns,
            "suggestions": _suggestion_chips(),
        }

    series  = df[col].reset_index(drop=True)
    total   = len(series)
    missing = int(series.isnull().sum())
    MAX_ROWS = 100

    table_rows = "\n".join(
        f"| {i} | {'' if pd.isna(v) else v} |"
        for i, v in series.head(MAX_ROWS).items()
    )
    truncation_note = (
        f"\n\n> Showing first {MAX_ROWS} of {total:,} rows."
        if total > MAX_ROWS else ""
    )

    answer = (
        f"### Column: `{col}`\n\n"
        f"**{total:,} entries** — "
        f"{'no missing values' if missing == 0 else f'{missing:,} missing ({missing/total*100:.1f}%)'}\n\n"
        f"| # | {col} |\n|---|---|\n"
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
    row_number = _extract_row_number(question)
    total_rows = len(df)

    if row_number is None:
        return {
            "type": "text",
            "answer": "I need a row number. Try 'show row 3' or 'display row 0'.",
            "columns": clickable_columns,
            "suggestions": _suggestion_chips(),
        }

    if row_number < 0 or row_number >= total_rows:
        return {
            "type": "text",
            "answer": (
                f"Row **{row_number}** doesn't exist — this dataset has "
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
        f"All **{len(df.columns)} fields** for row **{row_number}**:\n\n"
        f"| Column | Value |\n|---|---|\n"
        f"{table_rows}"
    )

    return {
        "type": "row_display",
        "row_index": row_number,
        "answer": answer,
        "columns": clickable_columns,
        "suggestions": _suggestion_chips(),
    }


def _handle_aggregation(df: pd.DataFrame, question: str, clickable_columns: list) -> dict:
    """
    Handle sum, total, count, max, min questions.
    Examples: 'total sales', 'sum of revenue', 'count rows', 'max profit'
    """
    num_cols = _numeric_cols(df)

    # Count / row questions
    if any(w in question for w in ["how many rows", "row count", "count rows", "number of rows", "how many records"]):
        return {
            "type": "text",
            "answer": f"This dataset has **{len(df):,} rows** and **{len(df.columns)} columns**.",
            "columns": clickable_columns,
            "suggestions": _suggestion_chips(),
        }

    col = _find_column(df, question)

    if not col or col not in num_cols:
        # Try to find any numeric column if none matched specifically
        col = num_cols[0] if num_cols else None

    if not col:
        return {
            "type": "text",
            "answer": "I couldn't find a numeric column to aggregate. Try mentioning the column name explicitly.",
            "columns": clickable_columns,
            "suggestions": _suggestion_chips(),
        }

    series  = df[col].dropna()
    total   = series.sum()
    maximum = series.max()
    minimum = series.min()
    mean    = series.mean()

    # Determine which aggregation was asked for
    if any(w in question for w in ["sum", "total", "overall", "combined", "aggregate"]):
        primary = f"The total sum of **{col}** is **{_format_number(total)}**."
    elif any(w in question for w in ["max", "maximum", "highest", "largest", "biggest", "peak", "top"]):
        primary = f"The maximum value in **{col}** is **{_format_number(maximum)}**."
    elif any(w in question for w in ["min", "minimum", "lowest", "smallest", "bottom"]):
        primary = f"The minimum value in **{col}** is **{_format_number(minimum)}**."
    elif any(w in question for w in ["average", "mean", "avg"]):
        primary = f"The average of **{col}** is **{_format_number(mean)}**."
    else:
        primary = f"For **{col}**: total is **{_format_number(total)}**, average is **{_format_number(mean)}**."

    answer = (
        f"### Aggregation: `{col}`\n\n"
        f"{primary}\n\n"
        f"| Metric | Value |\n|---|---|\n"
        f"| Sum | {_format_number(total)} |\n"
        f"| Mean | {_format_number(mean)} |\n"
        f"| Max | {_format_number(maximum)} |\n"
        f"| Min | {_format_number(minimum)} |\n"
    )

    return {
        "type": "text",
        "answer": answer,
        "columns": clickable_columns,
        "suggestions": _suggestion_chips(),
    }


def _handle_top_n(df: pd.DataFrame, question: str, clickable_columns: list) -> dict:
    """
    Handle 'top 5 by sales', 'bottom 10 by profit', etc.
    """
    n         = _extract_top_n(question)
    is_bottom = any(w in question for w in ["bottom", "lowest", "worst", "last", "minimum"])
    num_cols  = _numeric_cols(df)
    col       = _find_column(df, question)

    if not col or col not in num_cols:
        col = num_cols[0] if num_cols else None

    if not col:
        return {
            "type": "text",
            "answer": "I need a numeric column to rank by. Mention a column name like 'top 5 by Sales'.",
            "columns": clickable_columns,
            "suggestions": _suggestion_chips(),
        }

    ranked  = df.nsmallest(n, col) if is_bottom else df.nlargest(n, col)
    cat_col = next((c for c in _text_cols(df)), None)
    direction = "Bottom" if is_bottom else "Top"

    if cat_col:
        rows = "\n".join(
            f"| {i + 1} | {row.get(cat_col, '—')} | {_format_number(row[col])} |"
            for i, (_, row) in enumerate(ranked.iterrows())
        )
        answer = (
            f"### {direction} {n} by `{col}`\n\n"
            f"| Rank | {cat_col} | {col} |\n|---|---|---|\n"
            f"{rows}"
        )
    else:
        rows = "\n".join(
            f"| {i + 1} | {_format_number(row[col])} |"
            for i, (_, row) in enumerate(ranked.iterrows())
        )
        answer = (
            f"### {direction} {n} values in `{col}`\n\n"
            f"| Rank | {col} |\n|---|---|\n"
            f"{rows}"
        )

    return {
        "type": "text",
        "answer": answer,
        "columns": clickable_columns,
        "suggestions": _suggestion_chips(),
    }


def _handle_comparison(df: pd.DataFrame, question: str, clickable_columns: list) -> dict:
    """
    Handle 'compare X vs Y', 'which region has the highest profit', etc.
    """
    num_cols = _numeric_cols(df)
    cat_cols = _text_cols(df)

    if not num_cols or not cat_cols:
        return {
            "type": "text",
            "answer": "Comparison requires at least one category column and one numeric column.",
            "columns": clickable_columns,
            "suggestions": _suggestion_chips(),
        }

    # Find the metric column from the question, fall back to first numeric
    metric_col = _find_column(df, question)
    if not metric_col or metric_col not in num_cols:
        metric_col = num_cols[0]

    # Find the grouping column from the question, fall back to first categorical
    group_col = None
    for cat in cat_cols:
        if cat.lower() in question:
            group_col = cat
            break
    if not group_col:
        group_col = cat_cols[0]

    grouped = (
        df.groupby(group_col)[metric_col]
        .sum()
        .sort_values(ascending=False)
        .head(10)
        .reset_index()
    )

    rows = "\n".join(
        f"| {row[group_col]} | {_format_number(row[metric_col])} |"
        for _, row in grouped.iterrows()
    )

    winner = grouped.iloc[0]
    answer = (
        f"### Comparison: `{metric_col}` by `{group_col}`\n\n"
        f"**{winner[group_col]}** leads with **{_format_number(winner[metric_col])}**.\n\n"
        f"| {group_col} | {metric_col} |\n|---|---|\n"
        f"{rows}"
    )

    return {
        "type": "action",
        "action_type": "RENDER_CHART",
        "chart_config": {"type": "bar", "x_axis_field": group_col, "y_axis_field": metric_col},
        "answer": answer,
        "columns": clickable_columns,
        "suggestions": _suggestion_chips(),
    }


def _handle_filter(df: pd.DataFrame, question: str, clickable_columns: list) -> dict:
    """
    Handle 'filter by region = North', 'show rows where status is active', etc.
    """
    # Look for patterns like "where X is Y" or "filter by X = Y"
    match = re.search(
        r"\b(?:where|filter by|filter|with)\b\s+(\w[\w\s]*?)\s+(?:is|=|equals|==)\s+[\"']?(\w[\w\s]*?)[\"']?(?:\s|$)",
        question
    )

    if not match:
        return {
            "type": "text",
            "answer": (
                "I couldn't parse a filter condition. Try something like:\n"
                "- *'filter by Region = North'*\n"
                "- *'show rows where Status is Active'*"
            ),
            "columns": clickable_columns,
            "suggestions": _suggestion_chips(),
        }

    filter_col_hint = match.group(1).strip()
    filter_val      = match.group(2).strip()

    col = _find_column(df, filter_col_hint)
    if not col:
        return {
            "type": "text",
            "answer": f"I couldn't find a column matching **'{filter_col_hint}'** in your dataset.",
            "columns": clickable_columns,
            "suggestions": _suggestion_chips(),
        }

    # Case-insensitive filter
    mask       = df[col].astype(str).str.lower() == filter_val.lower()
    filtered   = df[mask]
    result_count = len(filtered)

    if result_count == 0:
        return {
            "type": "text",
            "answer": f"No rows found where **{col}** = **'{filter_val}'**.",
            "columns": clickable_columns,
            "suggestions": _suggestion_chips(),
        }

    preview = filtered.head(10)
    header  = " | ".join(f"**{c}**" for c in df.columns)
    divider = "|".join(["---"] * len(df.columns))
    rows    = "\n".join(
        "| " + " | ".join(str(v) if not pd.isna(v) else "" for v in row) + " |"
        for _, row in preview.iterrows()
    )

    truncation = f"\n\n> Showing first 10 of **{result_count:,}** matching rows." if result_count > 10 else ""

    answer = (
        f"### Filter: `{col}` = '{filter_val}'\n\n"
        f"Found **{result_count:,} matching rows**.\n\n"
        f"| {header} |\n| {divider} |\n{rows}"
        f"{truncation}"
    )

    return {
        "type": "text",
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
                "Try clicking a column chip below or mention the column name explicitly."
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
            f"**Numeric column** — {total:,} entries "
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
                f"\n> The mean is notably {direction} than the median — "
                "suggests skewed data, possibly driven by a few extreme values."
            )

        if any(w in question for w in ["highest", "top", "peak", "maximum", "best"]):
            top       = df.nlargest(3, col)
            label_col = next((c for c in df.columns if c != col), col)
            answer   += "\n\n**Top 3 records:**\n"
            for _, row in top.iterrows():
                answer += f"- {row.get(label_col, '—')}: **{_format_number(row[col])}**\n"

        elif any(w in question for w in ["lowest", "bottom", "minimum", "worst"]):
            bot       = df.nsmallest(3, col)
            label_col = next((c for c in df.columns if c != col), col)
            answer   += "\n\n**Bottom 3 records:**\n"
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
            f"**Categorical column** — {total:,} entries "
            f"({'no missing values' if missing == 0 else f'{missing:,} missing ({missing_pct:.1f}%)'}).\n\n"
            f"- **{unique}** unique values\n"
            f"- Most common: **\"{top_val}\"** — {top_freq:,} times ({top_pct:.1f}%)\n"
        )

        if unique <= 10:
            counts = series.value_counts().head(5)
            answer += "\n**Value breakdown:**\n"
            for val, cnt in counts.to_dict().items():
                bar    = "█" * int(cnt / total * 20) if total else ""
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
                "To generate a chart I need at least one text column (X-axis) "
                "and one numeric column (Y-axis)."
            ),
            "columns": clickable_columns,
            "suggestions": _suggestion_chips(),
        }

    x = cat[0]
    y = num[0]
    chart_type = (
        "bar"     if any(w in question for w in ["bar", "column"]) else
        "scatter" if "scatter" in question else
        "area"    if "area"    in question else
        "pie"     if "pie"     in question else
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


def _handle_linear_regression(df: pd.DataFrame, question: str, clickable_columns: list) -> dict:
    num_cols = _numeric_cols(df)
    if len(num_cols) < 2:
        return {
            "type": "text",
            "answer": "Linear regression requires at least **two numeric columns**.",
            "columns": clickable_columns,
            "suggestions": _suggestion_chips(),
        }

    x_col     = _find_column(df, question) or num_cols[0]
    remaining = [c for c in num_cols if c != x_col]
    y_col     = remaining[0] if remaining else num_cols[1]

    clean_df = df[[x_col, y_col]].dropna()
    if len(clean_df) < 3:
        return {
            "type": "text",
            "answer": "Not enough data points to calculate a trendline.",
            "columns": clickable_columns,
            "suggestions": [],
        }

    X     = clean_df[[x_col]].values
    y     = clean_df[y_col].values
    model = LinearRegression()
    model.fit(X, y)

    slope     = model.coef_[0]
    intercept = model.intercept_
    r_squared = model.score(X, y)

    answer = (
        f"### 📈 Linear Regression: `{y_col}` ~ `{x_col}`\n\n"
        f"- **Equation:** `{y_col} = ({_format_number(slope)} × {x_col}) + {_format_number(intercept)}`\n"
        f"- **R²:** `{r_squared:.4f}` — explains **{r_squared*100:.1f}%** of the variance\n\n"
        f"> Scatter plot with trendline pushed to your dashboard."
    )

    return {
        "type": "action",
        "action_type": "RENDER_REGRESSION_CHART",
        "chart_config": {
            "type":         "scatter_with_line",
            "x_axis_field": x_col,
            "y_axis_field": y_col,
            "slope":        float(slope),
            "intercept":    float(intercept),
        },
        "answer": answer,
        "columns": clickable_columns,
        "suggestions": _suggestion_chips(),
    }


def _handle_meta_thinking(df: pd.DataFrame, clickable_columns: list) -> dict:
    if df.empty:
        return {
            "type": "text",
            "answer": (
                "### 🧠 How I Think\n\n"
                "I use Python (`pandas` + `scikit-learn`) to run intent parsing, "
                "outlier detection, regression, and clustering on your data.\n\n"
                "⚠️ Upload an Excel or CSV file to see this in action."
            ),
            "columns": [],
            "suggestions": _suggestion_chips(),
        }

    rows         = len(df)
    cols         = len(df.columns)
    num_cols     = _numeric_cols(df)
    outliers     = _detect_outliers(df)
    null_count   = int(df.isnull().sum().sum())
    completeness = (df.notnull().sum().sum() / df.size * 100) if df.size else 0

    anomaly_text = (
        f"Flagged anomalies in **{len(outliers)} column(s)** via IQR: $$IQR = Q_3 - Q_1$$"
        if outliers else
        "No mathematical outliers found after IQR boundary scan."
    )

    answer = (
        f"### 🧠 Live Analysis: `{rows:,} rows` × `{cols} columns`\n\n"
        f"1. **Structural Scan:** {len(num_cols)} numeric + {len(_text_cols(df))} categorical columns detected.\n\n"
        f"2. **Data Quality:** {completeness:.1f}% complete ({null_count:,} empty cells).\n\n"
        f"3. **Anomaly Check:** {anomaly_text}\n\n"
        f"---\n\n"
        f"**Try next:**\n"
        f"- *'Run a cluster analysis'* — K-Means segmentation\n"
        f"- *'Show me a trendline'* — Linear regression: $y = mx + b$"
    )

    return {
        "type": "text",
        "answer": answer,
        "columns": clickable_columns,
        "suggestions": ["Find trends and outliers", "Calculate key metrics", "Run a cluster segment"],
    }


# ─────────────────────────────────────────────
# Main Entry Point
# ─────────────────────────────────────────────

def process_ai_query(payload: dict) -> dict:
    """
    Route a natural-language question to the right analytics handler.
    Accepts an optional 'system_context' key from the knowledge learning layer.
    """
    try:
        raw_question   = payload.get("question", "").strip()
        question       = raw_question.lower()
        system_context = payload.get("system_context", "")  # injected by /ai-query in main.py

        # Pull data — supports two payload shapes
        dashboard = payload.get("dashboard", {})
        raw_data  = dashboard.get("data") or payload.get("dashboard_meta", {}).get("data", [])
        df        = pd.DataFrame(raw_data) if raw_data else pd.DataFrame()
        clickable = list(df.columns) if not df.empty else []
        base_chips = _suggestion_chips()

        # ── Validation ────────────────────────────────────────────────────────
        if not raw_question or len(question) <= 1 or question.isnumeric():
            return {
                "type": "text",
                "answer": (
                    "That message was a little too short. "
                    "Try 'give me an overview' or tap a suggestion below."
                ),
                "columns": clickable,
                "suggestions": base_chips,
            }

        # ── Greetings ─────────────────────────────────────────────────────────
        greetings = {"hi", "hello", "hey", "greetings", "yo", "sup", "howdy"}
        if question in greetings:
            return {
                "type": "text",
                "answer": (
                    "### Hey there! 👋\n\n"
                    "I'm your data analytics assistant. Upload a dataset and ask me anything "
                    "overviews, outliers, metrics, charts, comparisons, filters, and more."
                ),
                "columns": clickable,
                "suggestions": base_chips,
            }

        # ── Help / Identity ───────────────────────────────────────────────────
        help_triggers = ["help", "what can you do", "capabilities", "who are you"]
        if any(t in question for t in help_triggers):
            return {
                "type": "text",
                "answer": (
                    "### What I can help with\n\n"
                    "- **Overview** — structure, types, missing data\n"
                    "- **Metrics** — mean, median, range, std dev\n"
                    "- **Aggregations** — sum, total, max, min of any column\n"
                    "- **Top / Bottom N** — 'top 5 by Sales', 'bottom 10 by profit'\n"
                    "- **Comparisons** — 'compare revenue by region'\n"
                    "- **Filters** — 'show rows where Status is Active'\n"
                    "- **Outlier detection** — IQR-based anomaly scanning\n"
                    "- **Column deep-dives** — click any chip or ask by name\n"
                    "- **Row lookup** — 'show row 3'\n"
                    "- **Charts** — bar, line, scatter, area, pie\n"
                    "- **Regression** — linear trendlines\n"
                    "- **Clustering** — K-Means segmentation\n\n"
                    "Just ask naturally — no commands needed."
                ),
                "columns": clickable,
                "suggestions": base_chips,
            }

        # ── Farewells ─────────────────────────────────────────────────────────
        farewells = {"thanks", "thank you", "cheers", "awesome", "perfect", "great", "cool", "bye", "done"}
        if question in farewells:
            return {
                "type": "text",
                "answer": "Happy to help! Let me know if you want to dig into anything else.",
                "columns": clickable,
                "suggestions": base_chips,
            }

        # ── Meta-Thinking ─────────────────────────────────────────────────────
        thinking_triggers = ["how do you think", "explain your logic", "how do you work", "what is your algorithm"]
        if any(t in question for t in thinking_triggers):
            return _handle_meta_thinking(df, clickable)

        # ── Empty dataset guard ───────────────────────────────────────────────
        if df.empty:
            return {
                "type": "text",
                "answer": "There's no data loaded yet. Upload a dataset or connect a data source to get started.",
                "columns": [],
                "suggestions": base_chips,
            }

        # ── Intent Routing ────────────────────────────────────────────────────

        # 1. Row display — before column check to avoid index/column collisions
        if _is_display_row_intent(question):
            return _handle_show_row(df, question, clickable)

        # 2. Column display — raw values for one column
        if _is_display_column_intent(question):
            return _handle_show_column(df, question, clickable)

        # 3. ML: Regression
        regression_triggers = ["predict", "regression", "forecast", "trendline", "line of best fit"]
        if any(w in question for w in regression_triggers):
            return _handle_linear_regression(df, question, clickable)

        # 4. ML: Clustering
        clustering_triggers = ["cluster", "segment", "group", "kmeans"]
        if any(w in question for w in clustering_triggers):
            return _handle_kmeans_clustering(df, question, clickable)

        # 5. Comparison — 'compare X vs Y', 'which region has highest...'
        comparison_triggers = ["compare", "vs", "versus", "by region", "by category", "by type",
                               "which region", "which category", "which department", "breakdown by",
                               "group by", "split by"]
        if any(w in question for w in comparison_triggers):
            return _handle_comparison(df, question, clickable)

        # 6. Filter — 'where X = Y', 'filter by...'
        filter_triggers = ["where", "filter", "only show", "show rows where"]
        if any(w in question for w in filter_triggers):
            return _handle_filter(df, question, clickable)

        # 7. Top/Bottom N — 'top 5 by', 'bottom 10'
        topn_triggers = ["top ", "bottom ", "highest ", "lowest ", "best ", "worst ", "largest ", "smallest "]
        if any(w in question for w in topn_triggers):
            return _handle_top_n(df, question, clickable)

        # 8. Aggregations — sum, total, count, max, min, average
        agg_triggers = ["sum", "total", "count", "how many", "maximum", "minimum",
                        "max ", "min ", "average", "avg "]
        if any(w in question for w in agg_triggers):
            return _handle_aggregation(df, question, clickable)

        # 9. Dataset Overview
        overview_triggers = ["overview", "summary", "describe", "what's in", "tell me about the data",
                             "what do i have", "what columns"]
        if any(w in question for w in overview_triggers):
            return _handle_overview(df, clickable, system_context)

        # 10. Global Metrics
        metrics_triggers = ["metric", "statistic", "stat ", "std dev", "standard deviation",
                            "mean", "median", "calculate"]
        if any(w in question for w in metrics_triggers):
            return _handle_metrics(df, clickable)

        # 11. Trends & Outliers
        trends_triggers = ["trend", "anomal", "outlier", "unusual", "spike", "drop", "weird",
                           "skew", "distribution"]
        if any(w in question for w in trends_triggers):
            return _handle_trends(df, clickable)

        # 12. Visualizations / Charts
        chart_triggers = ["chart", "graph", "plot", "visualize", "visualization", "show me a"]
        if any(w in question for w in chart_triggers):
            return _handle_chart(df, question, clickable)

        # 13. Specific column deep-dive (fires last so broader intents win first)
        if "analyze column" in question or "tell me about" in question or _find_column(df, question):
            return _handle_column_analysis(df, question, clickable)

        # ── Fallback ──────────────────────────────────────────────────────────
        snapshot = _quick_stats_snapshot(df)
        return {
            "type": "text",
            "answer": (
                f"I wasn't sure what you meant by *\"{raw_question}\"*, "
                f"but here's a quick snapshot:\n\n"
                f"{snapshot}\n\n"
                f"Try one of the suggestions below, or ask about a specific column."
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
