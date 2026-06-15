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


def _date_cols(df: pd.DataFrame) -> list[str]:
    candidates = []
    for col in df.columns:
        if pd.api.types.is_datetime64_any_dtype(df[col]):
            candidates.append(col)
        elif re.search(r"(date|time|month|year|day|period|week)", col, re.I):
            candidates.append(col)
    return candidates


def _find_column(df: pd.DataFrame, question: str) -> Optional[str]:
    sorted_cols = sorted(df.columns, key=len, reverse=True)
    for col in sorted_cols:
        if col.lower() in question:
            return col
    words = question.split()
    for word in words:
        matches = difflib.get_close_matches(word, [c.lower() for c in sorted_cols], n=1, cutoff=0.7)
        if matches:
            return next(c for c in sorted_cols if c.lower() == matches[0])
    return None


# ── NEW: Detect when user clicked an "Available Dataset Columns" chip ──────────
def _is_column_click_intent(df: pd.DataFrame, raw_question: str) -> Optional[str]:
    """
    Returns the matched column name if the question is (or closely matches)
    a column name — i.e. the user clicked a column chip.
    Returns None otherwise.
    """
    if df.empty:
        return None

    # Clean the input: remove enclosing quotes, colons, and prefixes like "analyze column metrics:"
    cleaned = raw_question.strip()
    
    # Strip any specific systemic prefixes often sent by chip actions
    cleaned = re.sub(r"^(analyze column metrics|tell me about|analyze|analyse|show|what is|what's|describe|column|the)\s*[:\-]?\s*", "", cleaned, flags=re.I)
    
    # Strip leading/trailing quotation marks that might wrap the column name
    cleaned = cleaned.strip("'\"` ")

    # 1. Exact match against cleaned string (case-insensitive)
    for col in df.columns:
        if col.lower() == cleaned.lower():
            return col

    # 2. If it still doesn't match exactly, fallback to scanning if any exact column name is wrapped inside
    sorted_cols = sorted(df.columns, key=len, reverse=True)
    for col in sorted_cols:
        if col.lower() in raw_question.lower():
            return col

    # 3. Fuzzy match with high confidence threshold to avoid false positives
    col_names_lower = [c.lower() for c in df.columns]
    matches = difflib.get_close_matches(
        cleaned.lower(), col_names_lower, n=1, cutoff=0.85
    )
    if matches:
        return next(c for c in df.columns if c.lower() == matches[0])

    return None
# ───────────────────────────────────────────────────────────────────────────────


def _format_number(val: float) -> str:
    try:
        return f"{val:,.0f}" if val == int(val) else f"{val:,.2f}"
    except (ValueError, OverflowError, TypeError):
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
# Business Intelligence Engine
# ─────────────────────────────────────────────

def _detect_outliers(df: pd.DataFrame) -> list[dict]:
    results = []
    for col in _numeric_cols(df):
        q1, q3 = df[col].quantile(0.25), df[col].quantile(0.75)
        iqr = q3 - q1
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


def _detect_correlations(df: pd.DataFrame) -> list[dict]:
    """Find strong correlations between numeric columns."""
    num = _numeric_cols(df)
    if len(num) < 2:
        return []
    corr_matrix = df[num].corr()
    pairs = []
    for i in range(len(num)):
        for j in range(i + 1, len(num)):
            val = corr_matrix.iloc[i, j]
            if abs(val) >= 0.65:
                pairs.append({
                    "col_a": num[i],
                    "col_b": num[j],
                    "r":     round(val, 3),
                    "strength": "strong" if abs(val) >= 0.85 else "moderate",
                    "direction": "positive" if val > 0 else "negative",
                })
    return sorted(pairs, key=lambda x: abs(x["r"]), reverse=True)


def _detect_mom_trend(df: pd.DataFrame) -> list[dict]:
    """Detect month-over-month or period-over-period change for numeric columns."""
    date_col = next((_d for _d in _date_cols(df) if _d in df.columns), None)
    if not date_col:
        return []

    trends = []
    try:
        temp = df.copy()
        temp[date_col] = pd.to_datetime(temp[date_col], errors="coerce")
        temp = temp.dropna(subset=[date_col]).sort_values(date_col)
        temp["_period"] = temp[date_col].dt.to_period("M")

        for col in _numeric_cols(df):
            grouped = temp.groupby("_period")[col].sum().reset_index()
            if len(grouped) < 2:
                continue
            last   = float(grouped.iloc[-1][col])
            prev   = float(grouped.iloc[-2][col])
            if prev == 0:
                continue
            pct    = ((last - prev) / prev) * 100
            trends.append({
                "column":  col,
                "current": last,
                "previous": prev,
                "pct_change": round(pct, 1),
                "direction": "up" if pct > 0 else "down",
            })
    except Exception:
        pass
    return sorted(trends, key=lambda x: abs(x["pct_change"]), reverse=True)


def _detect_category_concentration(df: pd.DataFrame) -> list[dict]:
    """Detect if one category dominates a metric (Pareto-style insight)."""
    cat_cols = _text_cols(df)
    num_cols = _numeric_cols(df)
    if not cat_cols or not num_cols:
        return []

    insights = []
    for cat in cat_cols[:2]:
        for num in num_cols[:2]:
            try:
                grouped = df.groupby(cat)[num].sum().sort_values(ascending=False)
                total   = grouped.sum()
                if total == 0:
                    continue
                top_val  = grouped.iloc[0]
                top_pct  = (top_val / total) * 100
                top_name = grouped.index[0]

                top2_pct = (grouped.iloc[:2].sum() / total) * 100 if len(grouped) >= 2 else top_pct

                if top_pct >= 35:
                    insights.append({
                        "category_col": cat,
                        "metric_col":   num,
                        "top_value":    top_name,
                        "top_pct":      round(top_pct, 1),
                        "top2_pct":     round(top2_pct, 1),
                        "total":        total,
                    })
            except Exception:
                continue
    return insights


def _detect_low_performers(df: pd.DataFrame) -> list[dict]:
    """Identify categories significantly below average."""
    cat_cols = _text_cols(df)
    num_cols = _numeric_cols(df)
    if not cat_cols or not num_cols:
        return []

    findings = []
    for cat in cat_cols[:1]:
        for num in num_cols[:2]:
            try:
                grouped = df.groupby(cat)[num].sum().reset_index()
                mean_val = grouped[num].mean()
                std_val  = grouped[num].std()
                threshold = mean_val - std_val
                low = grouped[grouped[num] < threshold].sort_values(num)
                for _, row in low.iterrows():
                    findings.append({
                        "category_col": cat,
                        "metric_col":   num,
                        "name":         row[cat],
                        "value":        row[num],
                        "mean":         mean_val,
                        "pct_of_avg":   round((row[num] / mean_val) * 100, 1) if mean_val else 0,
                    })
            except Exception:
                continue
    return findings


def _cost_vs_revenue_check(df: pd.DataFrame) -> Optional[dict]:
    """Check if costs are growing faster than revenue — a key risk signal."""
    num_cols = _numeric_cols(df)
    rev_col  = next((c for c in num_cols if re.search(r"revenue|sales|income", c, re.I)), None)
    cost_col = next((c for c in num_cols if re.search(r"cost|expense|spend", c, re.I)), None)
    if not rev_col or not cost_col:
        return None

    rev_total  = df[rev_col].sum()
    cost_total = df[cost_col].sum()
    if rev_total == 0:
        return None

    margin = ((rev_total - cost_total) / rev_total) * 100
    risk   = cost_total > rev_total * 0.85

    return {
        "revenue":  rev_total,
        "cost":     cost_total,
        "margin":   round(margin, 1),
        "risk":     risk,
        "rev_col":  rev_col,
        "cost_col": cost_col,
    }


def _build_auto_insights(df: pd.DataFrame) -> list[str]:
    insights = []

    trends = _detect_mom_trend(df)
    for t in trends[:2]:
        emoji = "📈" if t["direction"] == "up" else "📉"
        sign  = "+" if t["pct_change"] > 0 else ""
        insights.append(
            f"{emoji} **{t['column']}** changed **{sign}{t['pct_change']}%** "
            f"period-over-period "
            f"({_format_number(t['previous'])} → {_format_number(t['current'])})."
        )

    cvr = _cost_vs_revenue_check(df)
    if cvr:
        if cvr["risk"]:
            insights.append(
                f"⚠️ **Margin Alert:** Costs ({_format_number(cvr['cost'])}) "
                f"are consuming **{100 - cvr['margin']:.1f}%** of revenue "
                f"({_format_number(cvr['revenue'])}). "
                f"Profit margin is only **{cvr['margin']:.1f}%**."
            )
        else:
            insights.append(
                f"✅ **Healthy Margin:** Operating at **{cvr['margin']:.1f}%** profit margin."
            )

    concentrations = _detect_category_concentration(df)
    for c in concentrations[:2]:
        insights.append(
            f"🎯 **{c['top_value']}** accounts for **{c['top_pct']}%** of total "
            f"{c['metric_col']} — top 2 combined: {c['top2_pct']}%."
        )

    outliers = _detect_outliers(df)
    for o in outliers[:2]:
        insights.append(
            f"🔍 **{o['count']} outlier(s)** detected in `{o['column']}` "
            f"(expected range: {_format_number(o['lower'])} – {_format_number(o['upper'])})."
        )

    correlations = _detect_correlations(df)
    for c in correlations[:1]:
        insights.append(
            f"🔗 **{c['strength'].title()} {c['direction']} correlation** (r={c['r']}) "
            f"between `{c['col_a']}` and `{c['col_b']}` — "
            f"{'rising together' if c['direction'] == 'positive' else 'inverse relationship'}."
        )

    low = _detect_low_performers(df)
    for lp in low[:1]:
        insights.append(
            f"⬇️ **{lp['name']}** is underperforming — "
            f"{_format_number(lp['value'])} in {lp['metric_col']} "
            f"({lp['pct_of_avg']}% of average)."
        )

    null_pct = (df.isnull().sum().sum() / df.size * 100) if df.size else 0
    if null_pct > 10:
        insights.append(
            f"🚨 **Data Quality Issue:** {null_pct:.1f}% of cells are missing. "
            f"This may skew analysis."
        )

    return insights if insights else [
        "✅ Dataset looks clean with no major anomalies detected."
    ]


def _build_recommendations(df: pd.DataFrame, insights: list[str]) -> list[str]:
    recs = []

    cvr = _cost_vs_revenue_check(df)
    if cvr and cvr["risk"]:
        recs.append(f"💡 **Review cost structure** — expenses are dangerously close to revenue. "
                    f"Identify the top cost drivers and benchmark against industry norms.")

    trends = _detect_mom_trend(df)
    for t in trends[:1]:
        if t["direction"] == "down" and t["pct_change"] < -10:
            recs.append(f"💡 **Investigate the {t['pct_change']}% decline in {t['column']}** — "
                        f"determine if this is seasonal, structural, or driven by a specific segment.")
        elif t["direction"] == "up" and t["pct_change"] > 15:
            recs.append(f"💡 **Capitalise on {t['column']} growth (+{t['pct_change']}%)** — "
                        f"identify what's driving this and scale those activities.")

    concentrations = _detect_category_concentration(df)
    for c in concentrations[:1]:
        recs.append(f"💡 **Reduce concentration risk** — {c['top_value']} drives {c['top_pct']}% of "
                    f"{c['metric_col']}. Diversify or hedge dependency on this segment.")

    low = _detect_low_performers(df)
    for lp in low[:1]:
        recs.append(f"💡 **Investigate {lp['name']}** — performing at only {lp['pct_of_avg']}% of average "
                    f"{lp['metric_col']}. Determine root cause and decide: invest, fix, or exit.")

    outliers = _detect_outliers(df)
    if outliers:
        cols = ", ".join(f"`{o['column']}`" for o in outliers[:2])
        recs.append(f"💡 **Validate outlier data in {cols}** — confirm whether these are "
                    f"legitimate records or data entry errors before making decisions.")

    correlations = _detect_correlations(df)
    for c in correlations[:1]:
        if c["direction"] == "positive":
            recs.append(f"💡 **Leverage the `{c['col_a']}` – `{c['col_b']}` relationship** — "
                        f"a {c['strength']} positive correlation means improving one may lift the other.")
        else:
            recs.append(f"💡 **Investigate the trade-off between `{c['col_a']}` and `{c['col_b']}`** — "
                        f"a {c['strength']} negative correlation may signal a tension to manage.")

    if not recs:
        recs.append("💡 **Continue monitoring** — no critical issues detected. "
                    "Consider setting up period-over-period alerts for key metrics.")

    return recs


def _build_followup_questions(df: pd.DataFrame) -> list[str]:
    questions = []
    num_cols = _numeric_cols(df)
    cat_cols = _text_cols(df)
    date_col = _date_cols(df)

    if date_col and num_cols:
        questions.append(f"What is the {num_cols[0]} trend over time?")

    if cat_cols and num_cols:
        questions.append(f"Which {cat_cols[0]} generates the most {num_cols[0]}?")

    if len(num_cols) >= 2:
        questions.append(f"Is there a relationship between {num_cols[0]} and {num_cols[1]}?")

    cvr = _cost_vs_revenue_check(df)
    if cvr:
        questions.append("Why are costs growing relative to revenue?")
        questions.append("What is driving profit margin changes?")

    concentrations = _detect_category_concentration(df)
    if concentrations:
        c = concentrations[0]
        questions.append(f"What factors drive {c['top_value']}'s dominance in {c['metric_col']}?")

    low = _detect_low_performers(df)
    if low:
        questions.append(f"Why is {low[0]['name']} underperforming?")

    if len(num_cols) > 1:
        questions.append("Run a cluster segmentation on this dataset")

    questions.append("Show me the top 5 performing records")

    return questions[:6]


def _quick_stats_snapshot(df: pd.DataFrame) -> str:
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
    match = re.search(r"\b(top|bottom|first|last)\s+(\d+)\b", question)
    return int(match.group(2)) if match else default


# ─────────────────────────────────────────────
# Intent Handlers
# ─────────────────────────────────────────────

def _handle_auto_analysis(df: pd.DataFrame, clickable_columns: list, system_context: str = "") -> dict:
    rows     = len(df)
    cols     = len(df.columns)
    num_cols = _numeric_cols(df)
    cat_cols = _text_cols(df)
    dt_cols  = _date_cols(df)
    null_pct = (df.isnull().sum().sum() / df.size * 100) if df.size else 0

    insights        = _build_auto_insights(df)
    recommendations = _build_recommendations(df, insights)
    follow_ups      = _build_followup_questions(df)

    col_list = ", ".join(f"`{c}`" for c in df.columns[:8])
    more     = f" _(+{len(df.columns) - 8} more)_" if len(df.columns) > 8 else ""

    answer = (
        f"## 📊 Stratify Analysis Report\n\n"
        f"**{rows:,} rows · {cols} columns · "
        f"{len(num_cols)} numeric · {len(cat_cols)} categorical"
        f"{f' · {len(dt_cols)} date' if dt_cols else ''}**\n\n"
        f"**Columns:** {col_list}{more}\n"
    )

    if null_pct > 0:
        quality_note = f"⚠️ {null_pct:.1f}% missing data" if null_pct > 5 else f"✅ {null_pct:.1f}% missing (clean)"
        answer += f"**Data quality:** {quality_note}\n"

    answer += "\n---\n\n### 🔍 Key Insights\n\n"
    for insight in insights:
        answer += f"{insight}\n\n"

    answer += "---\n\n### 🎯 Recommendations\n\n"
    for rec in recommendations:
        answer += f"{rec}\n\n"

    if system_context and "dataset(s)" in system_context:
        answer += "\n> 📚 **Knowledge base active** — cross-referencing prior dataset learnings.\n"

    return {
        "type":             "auto_analysis",
        "answer":           answer,
        "insights":         insights,
        "recommendations":  recommendations,
        "follow_up_questions": follow_ups,
        "columns":          clickable_columns,
        "suggestions":      follow_ups[:4],
    }


def _handle_overview(df: pd.DataFrame, *args, **kwargs) -> dict:
    row_count = len(df)
    col_count = len(df.columns)
    avg_age = df['age'].mean() if 'age' in df.columns else None
    
    msg = (
        f"Here is the big picture of your dataset:\n\n"
        f"📊 **Dataset Structure:** It contains **{row_count} rows** and **{col_count} columns**.\n"
        f"👥 **Patient Profile:** The average patient age is **{avg_age:.1f} years old**.\n"
        f"💡 **Target Distribution:** Column `target` indicates heart health status across the group.\n\n"
        f"You can ask me to break down specific columns (like 'show cholesterol trends') or filter rows by matching criteria!"
    )
    
    return {
        "text": msg,
        "data": {
            "rows": row_count,
            "columns": col_count
        }
    }


def _handle_kmeans_clustering(df: pd.DataFrame, question: str, clickable_columns: list) -> dict:
    num_cols = _numeric_cols(df)
    if len(num_cols) < 2:
        return {
            "type": "text",
            "answer": "Clustering requires at least two numeric features.",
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

    kmeans = KMeans(n_clusters=num_clusters, random_state=42, n_init="auto")
    working_df = working_df.copy()
    working_df["cluster_id"] = kmeans.fit_predict(scaled_data)

    counts = working_df["cluster_id"].value_counts()

    cluster_rows = []
    for i in range(num_clusters):
        cluster_data = working_df[working_df["cluster_id"] == i]
        means        = cluster_data[features].mean()
        dominant     = means.idxmax()
        cluster_rows.append(
            f"| **Segment {i + 1}** | {counts.get(i, 0):,} | "
            f"High `{dominant}` ({_format_number(means[dominant])}) |"
        )

    answer = (
        f"### 🧬 K-Means Segmentation — {num_clusters} Segments\n\n"
        f"Clustered **{len(working_df):,} rows** across: "
        f"{', '.join(f'`{f}`' for f in features)}.\n\n"
        f"| Segment | Size | Characteristic |\n|---|---|---|\n"
        + "\n".join(cluster_rows)
        + f"\n\n**Recommendation:** Use these segments to personalise strategy — "
        f"high-value segments may warrant more investment; low-value ones may need intervention."
    )

    return {
        "type": "action",
        "action_type": "UPDATE_TABLE_CLUSTERS",
        "cluster_assignments": working_df["cluster_id"].to_dict(),
        "answer": answer,
        "columns": clickable_columns,
        "follow_up_questions": [
            f"What are the characteristics of each cluster?",
            f"Which cluster has the highest {_numeric_cols(df)[0] if _numeric_cols(df) else 'value'}?",
            "Show me a chart of cluster distribution",
        ],
        "suggestions": _suggestion_chips(),
    }


def _handle_metrics(df: pd.DataFrame, clickable_columns: list) -> dict:
    numeric_df = df.select_dtypes(include="number")

    if numeric_df.empty:
        return {
            "type":        "text",
            "answer":      "There aren't any numeric columns in this dataset.",
            "columns":     clickable_columns,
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

    interpretation = ""
    cvr = _cost_vs_revenue_check(df)
    if cvr:
        interpretation = (
            f"\n\n**Margin snapshot:** Revenue {_format_number(cvr['revenue'])} · "
            f"Cost {_format_number(cvr['cost'])} · "
            f"Margin **{cvr['margin']}%** {'⚠️ at risk' if cvr['risk'] else '✅'}."
        )

    answer = (
        "### 📐 Key Metrics\n\n"
        "| Column | Mean | Median | Range | Std Dev |\n"
        "|---|---|---|---|---|\n"
        + "\n".join(rows)
        + interpretation
    )

    return {
        "type":    "text",
        "answer":  answer,
        "columns": clickable_columns,
        "follow_up_questions": _build_followup_questions(df)[:3],
        "suggestions": _suggestion_chips(exclude=["Calculate key metrics"]),
    }


def _handle_trends(df: pd.DataFrame, clickable_columns: list) -> dict:
    null_total = int(df.isnull().sum().sum())
    outliers   = _detect_outliers(df)
    trends     = _detect_mom_trend(df)

    answer = "### 📈 Trends & Anomaly Report\n\n"

    if trends:
        answer += "**Period-over-Period Changes:**\n\n"
        for t in trends[:3]:
            emoji = "📈" if t["direction"] == "up" else "📉"
            sign  = "+" if t["pct_change"] > 0 else ""
            answer += (
                f"- {emoji} `{t['column']}`: **{sign}{t['pct_change']}%** "
                f"({_format_number(t['previous'])} → {_format_number(t['current'])})\n"
            )
        answer += "\n"

    if outliers:
        answer += "**Outliers Detected (IQR Method):**\n\n"
        answer += "| Column | Outlier Rows | Expected Range |\n|---|---|---|\n"
        for o in outliers:
            answer += (
                f"| `{o['column']}` | {o['count']} rows | "
                f"{_format_number(o['lower'])} – {_format_number(o['upper'])} |\n"
            )
        answer += "\n> Investigate whether outliers are data errors or genuine business events.\n"
    else:
        answer += "✅ **No statistical outliers detected** across numeric columns.\n"

    if null_total:
        answer += f"\n⚠️ **{null_total:,} missing values** found — may affect trend accuracy.\n"

    return {
        "type":    "text",
        "answer":  answer,
        "columns": clickable_columns,
        "follow_up_questions": [
            "What is causing these outliers?",
            "Show me the top 5 records by value",
            "Run a cluster analysis",
        ],
        "suggestions": _suggestion_chips(exclude=["Find trends and outliers"]),
    }


def _handle_show_column(df: pd.DataFrame, question: str, clickable_columns: list) -> dict:
    col = _find_column(df, question)
    if not col:
        return {
            "type":        "text",
            "answer":      "I couldn't tell which column you wanted. Try 'show column Sales' or click a chip below.",
            "columns":     clickable_columns,
            "suggestions": _suggestion_chips(),
        }

    series   = df[col].reset_index(drop=True)
    total    = len(series)
    missing  = int(series.isnull().sum())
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
        "type":    "column_display",
        "column":  col,
        "answer":  answer,
        "columns": clickable_columns,
        "suggestions": _suggestion_chips(),
    }


def _handle_show_row(df: pd.DataFrame, question: str, clickable_columns: list) -> dict:
    row_number = _extract_row_number(question)
    total_rows = len(df)

    if row_number is None:
        return {
            "type":        "text",
            "answer":      "I need a row number. Try 'show row 3' or 'display row 0'.",
            "columns":     clickable_columns,
            "suggestions": _suggestion_chips(),
        }

    if row_number < 0 or row_number >= total_rows:
        return {
            "type":        "text",
            "answer":      f"Row **{row_number}** doesn't exist — this dataset has **{total_rows:,} rows** (0 to {total_rows - 1}).",
            "columns":     clickable_columns,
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
        "type":      "row_display",
        "row_index": row_number,
        "answer":    answer,
        "columns":   clickable_columns,
        "suggestions": _suggestion_chips(),
    }


def _handle_aggregation(df: pd.DataFrame, question: str, clickable_columns: list) -> dict:
    num_cols = _numeric_cols(df)

    if any(w in question for w in ["how many rows", "row count", "count rows", "number of rows", "how many records"]):
        return {
            "type":        "text",
            "answer":      f"This dataset has **{len(df):,} rows** and **{len(df.columns)} columns**.",
            "columns":     clickable_columns,
            "suggestions": _suggestion_chips(),
        }

    col = _find_column(df, question)
    if not col or col not in num_cols:
        col = num_cols[0] if num_cols else None

    if not col:
        return {
            "type":        "text",
            "answer":      "I couldn't find a numeric column to aggregate. Mention the column name explicitly.",
            "columns":     clickable_columns,
            "suggestions": _suggestion_chips(),
        }

    series  = df[col].dropna()
    total   = series.sum()
    maximum = series.max()
    minimum = series.min()
    mean    = series.mean()

    if any(w in question for w in ["sum", "total", "overall", "combined", "aggregate"]):
        primary = f"The total **{col}** is **{_format_number(total)}**."
    elif any(w in question for w in ["max", "maximum", "highest", "largest", "biggest", "peak", "top"]):
        primary = f"The maximum **{col}** is **{_format_number(maximum)}**."
    elif any(w in question for w in ["min", "minimum", "lowest", "smallest", "bottom"]):
        primary = f"The minimum **{col}** is **{_format_number(minimum)}**."
    elif any(w in question for w in ["average", "mean", "avg"]):
        primary = f"The average **{col}** is **{_format_number(mean)}**."
    else:
        primary = f"**{col}** totals **{_format_number(total)}** with an average of **{_format_number(mean)}**."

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
        "type":    "text",
        "answer":  answer,
        "columns": clickable_columns,
        "follow_up_questions": [
            f"Which {_text_cols(df)[0] if _text_cols(df) else 'category'} has the highest {col}?",
            f"What is the trend in {col} over time?",
            f"Show me the top 5 by {col}",
        ],
        "suggestions": _suggestion_chips(),
    }


def _handle_top_n(df: pd.DataFrame, question: str, clickable_columns: list) -> dict:
    n         = _extract_top_n(question)
    is_bottom = any(w in question for w in ["bottom", "lowest", "worst", "last", "minimum"])
    num_cols  = _numeric_cols(df)
    col       = _find_column(df, question)

    if not col or col not in num_cols:
        col = num_cols[0] if num_cols else None

    if not col:
        return {
            "type":        "text",
            "answer":      "I need a numeric column to rank by. Try 'top 5 by Sales'.",
            "columns":     clickable_columns,
            "suggestions": _suggestion_chips(),
        }

    ranked    = df.nsmallest(n, col) if is_bottom else df.nlargest(n, col)
    cat_col   = next((c for c in _text_cols(df)), None)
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
        "type":    "text",
        "answer":  answer,
        "columns": clickable_columns,
        "follow_up_questions": [
            f"Why is the top performer leading?",
            f"Compare all {cat_col or col} performance",
            "Show me a bar chart of this",
        ],
        "suggestions": _suggestion_chips(),
    }


def _handle_comparison(df: pd.DataFrame, question: str, clickable_columns: list) -> dict:
    num_cols = _numeric_cols(df)
    cat_cols = _text_cols(df)

    if not num_cols or not cat_cols:
        return {
            "type":        "text",
            "answer":      "Comparison requires at least one category and one numeric column.",
            "columns":     clickable_columns,
            "suggestions": _suggestion_chips(),
        }

    metric_col = _find_column(df, question)
    if not metric_col or metric_col not in num_cols:
        metric_col = num_cols[0]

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

    total    = grouped[metric_col].sum()
    rows_out = []
    for _, row in grouped.iterrows():
        pct = (row[metric_col] / total * 100) if total else 0
        rows_out.append(
            f"| {row[group_col]} | {_format_number(row[metric_col])} | {pct:.1f}% |"
        )

    winner = grouped.iloc[0]
    loser  = grouped.iloc[-1]
    gap    = float(winner[metric_col]) - float(loser[metric_col])

    answer = (
        f"### Comparison: `{metric_col}` by `{group_col}`\n\n"
        f"**{winner[group_col]}** leads with **{_format_number(winner[metric_col])}**, "
        f"while **{loser[group_col]}** trails at **{_format_number(loser[metric_col])}** "
        f"— a gap of **{_format_number(gap)}**.\n\n"
        f"| {group_col} | {metric_col} | Share |\n|---|---|---|\n"
        + "\n".join(rows_out)
    )

    return {
        "type":       "action",
        "action_type": "RENDER_CHART",
        "chart_config": {"type": "bar", "x_axis_field": group_col, "y_axis_field": metric_col},
        "answer":     answer,
        "columns":    clickable_columns,
        "follow_up_questions": [
            f"Why is {winner[group_col]} performing best?",
            f"What can {loser[group_col]} do to improve?",
            f"Show {metric_col} trend over time",
        ],
        "suggestions": _suggestion_chips(),
    }


def _handle_filter(df: pd.DataFrame, question: str, clickable_columns: list) -> dict:
    match = re.search(
        r"\b(?:where|filter by|filter|with)\b\s+(\w[\w\s]*?)\s+(?:is|=|equals|==)\s+[\"']?(\w[\w\s]*?)[\"']?(?:\s|$)",
        question
    )

    if not match:
        return {
            "type":  "text",
            "answer": (
                "I couldn't parse a filter condition. Try:\n"
                "- *'filter by Region = North'*\n"
                "- *'show rows where Status is Active'*"
            ),
            "columns":     clickable_columns,
            "suggestions": _suggestion_chips(),
        }

    filter_col_hint = match.group(1).strip()
    filter_val      = match.group(2).strip()
    col             = _find_column(df, filter_col_hint)

    if not col:
        return {
            "type":        "text",
            "answer":      f"I couldn't find a column matching **'{filter_col_hint}'**.",
            "columns":     clickable_columns,
            "suggestions": _suggestion_chips(),
        }

    mask         = df[col].astype(str).str.lower() == filter_val.lower()
    filtered     = df[mask]
    result_count = len(filtered)

    if result_count == 0:
        return {
            "type":        "text",
            "answer":      f"No rows found where **{col}** = **'{filter_val}'**.",
            "columns":     clickable_columns,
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
        "type":    "text",
        "answer":  answer,
        "columns": clickable_columns,
        "suggestions": _suggestion_chips(),
    }


def _handle_column_analysis(df: pd.DataFrame, question: str, clickable_columns: list) -> dict:
    # Support being called with either the raw column name or a natural-language question
    col = _find_column(df, question)

    if not col:
        return {
            "type":        "text",
            "answer":      "I couldn't figure out which column you meant. Click a chip below or mention the column name.",
            "columns":     clickable_columns,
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

        # Check for outliers in this specific column
        q1, q3 = series.quantile(0.25), series.quantile(0.75)
        iqr    = q3 - q1
        n_outliers = int(((series < q1 - 1.5 * iqr) | (series > q3 + 1.5 * iqr)).sum())

        # Check correlation with other numeric cols
        other_num = [c for c in _numeric_cols(df) if c != col]
        corr_note = ""
        if other_num:
            corr_vals = df[[col] + other_num].corr()[col].drop(col)
            strongest = corr_vals.abs().idxmax()
            r_val     = corr_vals[strongest]
            if abs(r_val) >= 0.5:
                direction = "positive" if r_val > 0 else "negative"
                corr_note = (
                    f"\n\n🔗 **Correlation:** Strong {direction} relationship with "
                    f"`{strongest}` (r={r_val:.2f})."
                )

        answer = (
            f"### 🔬 Column Insight: `{col}`\n\n"
            f"**Numeric** · {total:,} entries · "
            f"{'no missing values ✅' if missing == 0 else f'{missing:,} missing ({missing_pct:.1f}%) ⚠️'}\n\n"
            f"| Stat | Value |\n|---|---|\n"
            f"| Mean | {_format_number(mean)} |\n"
            f"| Median | {_format_number(med)} |\n"
            f"| Min | {_format_number(mn)} |\n"
            f"| Max | {_format_number(mx)} |\n"
            f"| Std Dev | {_format_number(std)} |\n"
            f"| Outliers | {n_outliers} row(s) |\n"
        )

        if abs(mean - med) > std * 0.5:
            direction = "higher" if mean > med else "lower"
            answer += (
                f"\n> ⚠️ Mean is notably {direction} than median — "
                "suggests skewed data or outliers pulling the average."
            )

        answer += corr_note

        # Top 3 records
        label_col = next((c for c in df.columns if c != col), None)
        if label_col:
            top = df.nlargest(3, col)
            answer += f"\n\n**🏆 Top 3 by `{col}`:**\n"
            for _, row in top.iterrows():
                answer += f"- {row[label_col]}: **{_format_number(row[col])}**\n"

    else:
        unique   = series.nunique()
        modes    = series.mode()
        top_val  = modes[0] if not modes.empty else "N/A"
        top_freq = int((series == top_val).sum()) if top_val != "N/A" else 0
        top_pct  = (top_freq / total * 100) if total else 0

        answer = (
            f"### 🔬 Column Insight: `{col}`\n\n"
            f"**Categorical** · {total:,} entries · "
            f"{'no missing values ✅' if missing == 0 else f'{missing:,} missing ({missing_pct:.1f}%) ⚠️'}\n\n"
            f"- **{unique}** unique values\n"
            f"- Most common: **\"{top_val}\"** — {top_freq:,} times ({top_pct:.1f}%)\n"
        )

        if unique <= 15:
            counts = series.value_counts().head(8)
            answer += "\n**📊 Value breakdown:**\n"
            
            # Unicode smooth block characters
            blocks = ["", "▏", "▎", "▍", "▌", "▋", "▊", "▉", "█"]
            
            for val, cnt in counts.to_dict().items():
                pct = cnt / total if total else 0
                # Scale to a maximum length of 15 characters
                total_segments = pct * 15 
                full_blocks = int(total_segments)
                remainder = int((total_segments - full_blocks) * 8)
                
                bar = "█" * full_blocks + blocks[remainder]
                answer += f"- `{val}`: {cnt:,} ({pct*100:.1f}%)  `{bar}`\n"

            # Check if this categorical col relates to a numeric one
            num_cols = _numeric_cols(df)
            if num_cols:
                related = num_cols[0]
                grouped = df.groupby(col)[related].sum().sort_values(ascending=False)
                g_total = grouped.sum()
                if g_total > 0:
                    top_cat     = grouped.index[0]
                    top_cat_pct = grouped.iloc[0] / g_total * 100
                    answer += (
                        f"\n💡 **`{top_cat}`** contributes **{top_cat_pct:.1f}%** "
                        f"of total `{related}`."
                    )

    return {
        "type":    "text",
        "answer":  answer,
        "columns": clickable_columns,
        "follow_up_questions": [
            f"Show me the top 10 by {col}",
            f"Find outliers in {col}",
            f"Compare {col} across categories",
        ],
        "suggestions": _suggestion_chips(),
    }


def _handle_chart(df: pd.DataFrame, question: str, clickable_columns: list) -> dict:
    num = _numeric_cols(df)
    cat = _text_cols(df)

    if not num or not cat:
        return {
            "type":        "text",
            "answer":      "To generate a chart I need at least one text column (X) and one numeric column (Y).",
            "columns":     clickable_columns,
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
        "type":        "action",
        "action_type": "RENDER_CHART",
        "chart_config": {"type": chart_type, "x_axis_field": x, "y_axis_field": y},
        "answer":      (
            f"### Chart Ready\n\n"
            f"Plotting **{y}** by **{x}** as a **{chart_type} chart**."
        ),
        "columns":     clickable_columns,
        "follow_up_questions": [
            f"Compare {y} across all {cat[0]} values",
            f"What is driving the highest {y}?",
        ],
        "suggestions": _suggestion_chips(exclude=["Show me a chart"]),
    }


def _handle_linear_regression(df: pd.DataFrame, question: str, clickable_columns: list) -> dict:
    num_cols = _numeric_cols(df)
    if len(num_cols) < 2:
        return {
            "type":        "text",
            "answer":      "Linear regression requires at least **two numeric columns**.",
            "columns":     clickable_columns,
            "suggestions": _suggestion_chips(),
        }

    x_col     = _find_column(df, question) or num_cols[0]
    remaining = [c for c in num_cols if c != x_col]
    y_col     = remaining[0] if remaining else num_cols[1]

    clean_df = df[[x_col, y_col]].dropna()
    if len(clean_df) < 3:
        return {
            "type":        "text",
            "answer":      "Not enough data points to calculate a trendline.",
            "columns":     clickable_columns,
            "suggestions": [],
        }

    X     = clean_df[[x_col]].values
    y     = clean_df[y_col].values
    model = LinearRegression()
    model.fit(X, y)

    slope     = model.coef_[0]
    intercept = model.intercept_
    r_squared = model.score(X, y)
    fit       = "strong" if r_squared > 0.7 else "moderate" if r_squared > 0.4 else "weak"

    answer = (
        f"### 📈 Linear Regression: `{y_col}` ~ `{x_col}`\n\n"
        f"- **Equation:** `{y_col} = ({_format_number(slope)} × {x_col}) + {_format_number(intercept)}`\n"
        f"- **R²:** `{r_squared:.4f}` — {fit} fit, explains **{r_squared*100:.1f}%** of variance\n\n"
        f"**Interpretation:** {'`' + x_col + '` is a reliable predictor of `' + y_col + '`' if r_squared > 0.6 else 'The relationship exists but other factors also influence `' + y_col + '`'}.\n\n"
        f"> Scatter plot with trendline pushed to your dashboard."
    )

    return {
        "type":        "action",
        "action_type": "RENDER_REGRESSION_CHART",
        "chart_config": {
            "type":         "scatter_with_line",
            "x_axis_field": x_col,
            "y_axis_field": y_col,
            "slope":        float(slope),
            "intercept":    float(intercept),
        },
        "answer":  answer,
        "columns": clickable_columns,
        "follow_up_questions": [
            f"What other factors influence {y_col}?",
            "Run a cluster segmentation",
        ],
        "suggestions": _suggestion_chips(),
    }


def _handle_meta_thinking(df: pd.DataFrame, clickable_columns: list) -> dict:
    if df.empty:
        return {
            "type":        "text",
            "answer":      (
                "### 🧠 How Stratify AI Thinks\n\n"
                "I use Python (`pandas` + `scikit-learn`) for intent parsing, "
                "outlier detection, regression, clustering, and business insight generation.\n\n"
                "Upload a dataset to see this in action."
            ),
            "columns":     [],
            "suggestions": _suggestion_chips(),
        }

    rows         = len(df)
    cols         = len(df.columns)
    num_cols     = _numeric_cols(df)
    outliers     = _detect_outliers(df)
    null_count   = int(df.isnull().sum().sum())
    completeness = (df.notnull().sum().sum() / df.size * 100) if df.size else 0

    answer = (
        f"### 🧠 Live Analysis Pipeline\n\n"
        f"1. **Structural Scan:** {len(num_cols)} numeric + {len(_text_cols(df))} categorical columns.\n\n"
        f"2. **Data Quality:** {completeness:.1f}% complete ({null_count:,} empty cells).\n\n"
        f"3. **Anomaly Check:** {'Flagged in ' + str(len(outliers)) + ' column(s) via IQR' if outliers else 'No outliers found'}.\n\n"
        f"4. **Correlation Engine:** Scanning for cross-column relationships.\n\n"
        f"5. **Business Intelligence:** Generating insights, recommendations, and follow-ups.\n\n"
        f"---\n**Try:** *'Run a cluster analysis'* or *'Find trends and outliers'*"
    )

    return {
        "type":    "text",
        "answer":  answer,
        "columns": clickable_columns,
        "suggestions": ["Find trends and outliers", "Calculate key metrics", "Run a cluster segment"],
    }


# ─────────────────────────────────────────────
# Main Entry Point
# ─────────────────────────────────────────────

def process_ai_query(payload: dict) -> dict:
    try:
        raw_question   = payload.get("question", "").strip()
        question       = raw_question.lower()
        system_context = payload.get("system_context", "")
        is_auto        = payload.get("auto_analyze", False)

        dashboard = payload.get("dashboard", {})
        raw_data  = dashboard.get("data") or payload.get("dashboard_meta", {}).get("data", [])
        df        = pd.DataFrame(raw_data) if raw_data else pd.DataFrame()
        clickable = list(df.columns) if not df.empty else []
        base_chips = _suggestion_chips()

        # ── Auto-analysis on upload ───────────────────────────────────────────
        if is_auto and not df.empty:
            return _handle_auto_analysis(df, clickable, system_context)

        # ── Validation ────────────────────────────────────────────────────────
        if not raw_question or len(question) <= 1 or question.isnumeric():
            return {
                "type":        "text",
                "answer":      "That message was a little too short. Try 'give me an overview' or tap a suggestion.",
                "columns":     clickable,
                "suggestions": base_chips,
            }

        # ── Greetings ─────────────────────────────────────────────────────────
        if question in {"hi", "hello", "hey", "greetings", "yo", "sup", "howdy"}:
                    return {
                        "type":  "text",
                        "answer": (
                            "![Stratify Logo](/STRATIFY_3.svg)\n\n"
                            "### Hello! How can I help you analyze today? 👋\n\n"
                            "I'm **Stratify AI**, your data assistant. Here are a few ways we can       work together:\n"
                            "- 📊 **Upload a dataset** to generate an automatic overview, risk      analysis, and insights.\n"
                            "- 📈 **Ask questions** about your metrics, trends, or segments to      build customized charts.\n"
                            "- 🧬 **Run advanced models** like linear regression or K-Means         clustering in seconds.\n\n"
                            "What would you like to explore first? You can choose an action below       or type a question."
                        ),
                        "columns":     clickable,
                        "suggestions": base_chips,
                    }

        # ── Help ──────────────────────────────────────────────────────────────
        if any(t in question for t in ["help", "what can you do", "capabilities", "who are you"]):
            return {
                "type":  "text",
                "answer": (
                    "### Stratify AI Capabilities\n\n"
                    "**🔍 Auto-Analysis** — Upload any dataset and I'll immediately surface:\n"
                    "- Key insights (trends, anomalies, concentrations, risks)\n"
                    "- Actionable recommendations\n"
                    "- Smart follow-up questions\n\n"
                    "**📊 On-Demand Analytics**\n"
                    "- Metrics, aggregations, top/bottom N\n"
                    "- Comparisons, filters, column deep-dives\n"
                    "- Charts, regression, K-Means clustering\n\n"
                    "**🎯 Business Intelligence**\n"
                    "- Margin & cost risk detection\n"
                    "- Category concentration (Pareto) analysis\n"
                    "- Period-over-period trend detection\n"
                    "- Low performer identification\n\n"
                    "Just ask naturally — no commands needed."
                ),
                "columns":     clickable,
                "suggestions": base_chips,
            }

        # ── Farewells ─────────────────────────────────────────────────────────
        if question in {"thanks", "thank you", "cheers", "awesome", "perfect", "great", "cool", "bye", "done"}:
            return {
                "type":        "text",
                "answer":      "Happy to help! Let me know if you want to dig into anything else.",
                "columns":     clickable,
                "suggestions": base_chips,
            }

        # ── Meta ──────────────────────────────────────────────────────────────
        if any(t in question for t in ["how do you think", "explain your logic", "how do you work"]):
            return _handle_meta_thinking(df, clickable)

        # ── Empty dataset guard ───────────────────────────────────────────────
        if df.empty:
            return {
                "type":        "text",
                "answer":      "There's no data loaded yet. Upload a dataset to get started.",
                "columns":     [],
                "suggestions": base_chips,
            }

        # ── Intent Routing ────────────────────────────────────────────────────

        # ── FIXED: Intercept column click intent first before broad keyword matching ──
        clicked_column = _is_column_click_intent(df, raw_question)
        if clicked_column:
            return _handle_column_analysis(df, clicked_column, clickable)

        if _is_display_row_intent(question):
            return _handle_show_row(df, question, clickable)

        if _is_display_column_intent(question):
            return _handle_show_column(df, question, clickable)

        if any(w in question for w in ["predict", "regression", "forecast", "trendline", "line of best fit"]):
            return _handle_linear_regression(df, question, clickable)

        if any(w in question for w in ["cluster", "segment", "group", "kmeans"]):
            return _handle_kmeans_clustering(df, question, clickable)

        if any(w in question for w in ["compare", "vs", "versus", "by region", "by category", "by type",
                                        "which region", "which category", "which department",
                                        "breakdown by", "group by", "split by"]):
            return _handle_comparison(df, question, clickable)

        if any(w in question for w in ["where", "filter", "only show", "show rows where"]):
            return _handle_filter(df, question, clickable)

        if any(w in question for w in ["top ", "bottom ", "highest ", "lowest ",
                                        "best ", "worst ", "largest ", "smallest "]):
            return _handle_top_n(df, question, clickable)

        if any(w in question for w in ["sum", "total", "count", "how many", "maximum",
                                        "minimum", "max ", "min ", "average", "avg "]):
            return _handle_aggregation(df, question, clickable)

        if any(w in question for w in ["overview", "summary", "describe", "what's in",
                                        "tell me about the data", "what do i have",
                                        "what columns", "analyze", "analyse", "insights"]):
            return _handle_overview(df, clickable, system_context)

        if any(w in question for w in ["metric", "statistic", "stat ", "std dev",
                                        "standard deviation", "mean", "median", "calculate"]):
            return _handle_metrics(df, clickable)

        if any(w in question for w in ["trend", "anomal", "outlier", "unusual", "spike",
                                        "drop", "weird", "skew", "distribution"]):
            return _handle_trends(df, clickable)

        if any(w in question for w in ["chart", "graph", "plot", "visualize",
                                        "visualization", "show me a"]):
            return _handle_chart(df, question, clickable)

        if "analyze column" in question or "tell me about" in question or _find_column(df, question):
            return _handle_column_analysis(df, question, clickable)

        # ── Fallback ──────────────────────────────────────────────────────────
        snapshot = _quick_stats_snapshot(df)
        follow_ups = _build_followup_questions(df)
        return {
            "type":  "text",
            "answer": (
                f"I wasn't sure what you meant by *\"{raw_question}\"*, "
                f"but here's a quick snapshot:\n\n"
                f"{snapshot}\n\n"
                f"Try one of the suggestions below, or ask about a specific column."
            ),
            "columns":             clickable,
            "follow_up_questions": follow_ups[:4],
            "suggestions":         base_chips,
        }

    except Exception as e:
        print(f"[ERROR] process_ai_query failed: {e}")
        traceback.print_exc()
        return {
            "type":        "text",
            "answer":      "Something went wrong on my end. Try rephrasing your question or reloading the dataset.",
            "columns":     [],
            "suggestions": [],
        }