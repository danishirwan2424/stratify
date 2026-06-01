import pandas as pd
import traceback
from typing import Optional
import re


# ─────────────────────────────────────────────
# Utility Helpers
# ─────────────────────────────────────────────

def _numeric_cols(df: pd.DataFrame) -> list[str]:
    return df.select_dtypes(include="number").columns.tolist()


def _text_cols(df: pd.DataFrame) -> list[str]:
    return df.select_dtypes(include=["object", "category"]).columns.tolist()


def _find_column(df: pd.DataFrame, question: str) -> Optional[str]:
    """Match a column name from a natural-language question."""
    for col in sorted(df.columns, key=len, reverse=True):
        if col.lower() in question or f'"{col.lower()}"' in question:
            return col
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
        answer += "> ✅ No missing values, clean dataset!\n"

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


# ─────────────────────────────────────────────
# Main Entry Point
# ─────────────────────────────────────────────

def process_ai_query(payload: dict) -> dict:
    """
    Route a natural-language question about a dataset to the right handler.
    Returns a structured response dict with `answer`, `columns`, and `suggestions`.

    Response types:
      - "text"           — standard markdown answer
      - "column_display" — raw values for a single column (+ `column` key)
      - "row_display"    — all fields for a single row   (+ `row_index` key)
      - "action"         — triggers a frontend action    (+ `action_type`, `chart_config`)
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

        # 3. Specific Column Deep Dive / Metrics — PRIORITY CHECK
        # If a specific column name is found, route here even if "metric" is present
        if "analyze column" in question or "tell me about" in question or _find_column(df, question):
            return _handle_column_analysis(df, question, clickable)

        # 4. Global Dataset Overview
        if any(w in question for w in ["overview", "summary", "describe", "what's in", "tell me about the data"]):
            return _handle_overview(df, clickable)

        # 5. Global Metrics breakdown (only fires if no specific column is specified)
        if any(w in question for w in ["metric", "statistic", "average", "mean", "calculate"]):
            return _handle_metrics(df, clickable)

        # 6. Global Trends & Outliers
        if any(w in question for w in ["trend", "anomal", "outlier", "unusual", "spike", "drop", "weird"]):
            return _handle_trends(df, clickable)

        # 7. Visualization / Charts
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
                "Try one of the suggestions below for a more targeted analysis."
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
