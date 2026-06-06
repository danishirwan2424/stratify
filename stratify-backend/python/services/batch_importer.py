import os
import re
import sys
import json
import glob
import math
import argparse
import hashlib
import logging
from datetime import datetime
from collections import defaultdict
from typing import Any
from datetime import timezone

import numpy as np
import pandas as pd
import requests

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------

DATA_FOLDER       = "./data"
API_BASE_URL      = "http://127.0.0.1:8000"
API_INGEST_URL    = f"{API_BASE_URL}/api/ingest-dataset"
API_LEARN_URL     = f"{API_BASE_URL}/api/learn"          # implemented below in main.py patch
KNOWLEDGE_STORE   = "./knowledge_store.json"             # local fallback
DEFAULT_USER_ID   = 1
REQUEST_TIMEOUT   = 30  # seconds

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(levelname)-8s  %(message)s",
    datefmt="%H:%M:%S",
)
log = logging.getLogger("batch_importer")


# ---------------------------------------------------------------------------
# Semantic Column Classifier
# Detects what a column *means* without being told — date, currency, ID, etc.
# ---------------------------------------------------------------------------

SEMANTIC_PATTERNS: dict[str, list[str]] = {
    "date":       [r"date", r"time", r"year", r"month", r"day", r"period", r"quarter", r"week"],
    "revenue":    [r"revenue", r"sales", r"income", r"earning", r"turnover", r"gmv", r"arpu"],
    "cost":       [r"cost", r"expense", r"spend", r"expenditure", r"opex", r"capex", r"cogs"],
    "profit":     [r"profit", r"margin", r"ebitda", r"ebit", r"net"],
    "quantity":   [r"qty", r"quantity", r"count", r"units", r"volume", r"amount", r"num"],
    "identifier": [r"id$", r"_id$", r"^id", r"code", r"ref", r"key", r"sku", r"serial"],
    "category":   [r"type", r"category", r"class", r"group", r"segment", r"tier", r"region",
                   r"country", r"department", r"status", r"stage", r"label"],
    "rate":       [r"rate", r"ratio", r"pct", r"percent", r"%", r"growth", r"churn", r"cvr",
                   r"ctr", r"roi", r"roas"],
    "person":     [r"name", r"customer", r"client", r"user", r"employee", r"agent", r"rep",
                   r"owner", r"manager"],
}

def classify_column_semantic(col_name: str, series: pd.Series) -> str:
    """Return the best semantic tag for a column based on name + dtype."""
    lower = col_name.lower().strip()

    for tag, patterns in SEMANTIC_PATTERNS.items():
        if any(re.search(p, lower) for p in patterns):
            return tag

    # Fallback: infer from dtype
    if pd.api.types.is_datetime64_any_dtype(series):
        return "date"
    if pd.api.types.is_numeric_dtype(series):
        nunique = series.nunique()
        if nunique / max(len(series), 1) < 0.05:   # < 5% unique → likely category code
            return "category"
        return "metric"
    if series.dtype == object:
        nunique = series.nunique()
        if nunique / max(len(series), 1) < 0.15:
            return "category"
        return "text"

    return "unknown"


# ---------------------------------------------------------------------------
# Statistical Baseline Extractor
# Produces per-column knowledge that the AI can reference in /ai-query answers
# ---------------------------------------------------------------------------

def _safe_float(v: Any) -> Any:
    """Convert numpy scalars to Python floats; return None for NaN/Inf."""
    try:
        f = float(v)
        return None if (math.isnan(f) or math.isinf(f)) else round(f, 4)
    except Exception:
        return None


def extract_column_profile(col_name: str, series: pd.Series) -> dict:
    """Build a rich statistical + semantic profile for one column."""
    semantic = classify_column_semantic(col_name, series)
    base = {
        "column":   col_name,
        "semantic": semantic,
        "dtype":    str(series.dtype),
        "count":    int(series.count()),
        "nulls":    int(series.isna().sum()),
        "unique":   int(series.nunique()),
    }

    if pd.api.types.is_numeric_dtype(series):
        clean = series.dropna()
        base.update({
            "min":      _safe_float(clean.min()),
            "max":      _safe_float(clean.max()),
            "mean":     _safe_float(clean.mean()),
            "median":   _safe_float(clean.median()),
            "std":      _safe_float(clean.std()),
            "skewness": _safe_float(clean.skew()),
            "q1":       _safe_float(clean.quantile(0.25)),
            "q3":       _safe_float(clean.quantile(0.75)),
            "total":    _safe_float(clean.sum()),
            "is_currency_likely": semantic in ("revenue", "cost", "profit"),
        })
    elif series.dtype == object or isinstance(series.dtype, pd.CategoricalDtype):
        freq = series.value_counts(normalize=True).head(10)
        base["top_values"] = [
            {"value": str(k), "frequency": round(float(v), 4)}
            for k, v in freq.items()
        ]
        base["sample_values"] = [str(x) for x in series.dropna().unique()[:5]]

    return base


# ---------------------------------------------------------------------------
# Domain Vocabulary Builder
# Learns the business language embedded in the data so the AI can map
# natural language questions (e.g. "show me revenue") to actual columns.
# ---------------------------------------------------------------------------

def build_domain_vocabulary(df: pd.DataFrame, source_label: str) -> dict:
    """
    Returns a vocabulary dict mapping semantic roles → column names.
    This gets merged into knowledge_store.json and sent to /api/learn.
    """
    vocab: dict[str, list[str]] = defaultdict(list)
    column_profiles = []

    for col in df.columns:
        profile = extract_column_profile(col, df[col])
        column_profiles.append(profile)
        sem = profile["semantic"]
        if col not in vocab[sem]:
            vocab[sem].append(col)

    # Derive the most likely "date axis" and "primary metric" for chart defaults
    date_candidates   = vocab.get("date", [])
    metric_candidates = [
        p["column"] for p in column_profiles
        if p["semantic"] in ("revenue", "profit", "cost", "quantity", "metric", "rate")
    ]
    category_candidates = vocab.get("category", [])

    return {
        "source":              source_label,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "row_count":           len(df),
        "column_count":        len(df.columns),
        "column_profiles":     column_profiles,
        "vocabulary":          dict(vocab),
        "recommended_x_axis":  date_candidates[0]       if date_candidates   else None,
        "recommended_metrics": metric_candidates[:5],
        "recommended_dims":    category_candidates[:3],
    }


# ---------------------------------------------------------------------------
# Knowledge Store (local JSON accumulator)
# Acts as an offline context bank the AI query endpoint can load at runtime.
# ---------------------------------------------------------------------------

def load_knowledge_store() -> dict:
    if os.path.exists(KNOWLEDGE_STORE):
        with open(KNOWLEDGE_STORE, "r", encoding="utf-8") as f:
            return json.load(f)
    return {"datasets": [], "global_vocabulary": {}, "last_updated": None}


def merge_into_knowledge_store(knowledge: dict, store: dict) -> dict:
    """Merge a new dataset's knowledge into the global store."""
    # De-duplicate by source label
    store["datasets"] = [
        d for d in store["datasets"]
        if d.get("source") != knowledge["source"]
    ]
    store["datasets"].append(knowledge)

    # Merge vocabularies: union all column names per semantic role
    for role, cols in knowledge.get("vocabulary", {}).items():
        existing = store["global_vocabulary"].get(role, [])
        store["global_vocabulary"][role] = list(set(existing + cols))

    store["last_updated"] = datetime.now(timezone.utc).isoformat()
    store["total_datasets"] = len(store["datasets"])
    store["total_rows_learned"] = sum(d.get("row_count", 0) for d in store["datasets"])
    return store


def save_knowledge_store(store: dict):
    with open(KNOWLEDGE_STORE, "w", encoding="utf-8") as f:
        json.dump(store, f, indent=2, default=str)
    log.info(f"📚 Knowledge store updated → {KNOWLEDGE_STORE}  "
             f"({store['total_datasets']} datasets, "
             f"{store.get('total_rows_learned', 0):,} total rows learned)")


# ---------------------------------------------------------------------------
# API Calls
# ---------------------------------------------------------------------------

def post_ingest(payload: dict, dry_run: bool) -> bool:
    # Recursively convert any Pandas Timestamps to ISO string format
    def clean_timestamps(obj):
        if isinstance(obj, dict):
            return {k: clean_timestamps(v) for k, v in obj.items()}
        elif isinstance(obj, list):
            return [clean_timestamps(i) for i in obj]
        elif isinstance(obj, pd.Timestamp):
            return obj.isoformat()
        return obj

    payload = clean_timestamps(payload)

    if dry_run:
        log.info(f"   [DRY-RUN] Would POST to {API_INGEST_URL}  title={payload['title']!r}")
        return True
    try:
        r = requests.post(API_INGEST_URL, json=payload, timeout=REQUEST_TIMEOUT)
        if r.status_code in (200, 201):
            data = r.json()
            log.info(f"   ✅ Ingested → dashboard_id={data.get('dashboard_id')}")
            return True
        log.error(f"   ❌ Ingest failed [{r.status_code}]: {r.text[:200]}")
        return False
    except requests.exceptions.ConnectionError:
        log.error(f"   ❌ Cannot reach {API_INGEST_URL} — is the FastAPI server running?")
        return False


def post_learn(knowledge: dict, dry_run: bool) -> bool:
    if dry_run:
        log.info(f"   [DRY-RUN] Would POST learned profile to {API_LEARN_URL}")
        return True
    try:
        r = requests.post(API_LEARN_URL, json=knowledge, timeout=REQUEST_TIMEOUT)
        if r.status_code in (200, 201):
            log.info("   🧠 Learning profile accepted by API")
            return True
        # Non-fatal: the /api/learn endpoint may not be deployed yet
        log.warning(f"   ⚠️  /api/learn returned [{r.status_code}] — saved locally only")
        return False
    except requests.exceptions.ConnectionError:
        log.warning("   ⚠️  /api/learn unreachable — saved locally only")
        return False


# ---------------------------------------------------------------------------
# Per-file Processing
# ---------------------------------------------------------------------------

def process_file(file_path: str, store: dict, dry_run: bool) -> dict:
    """Ingest all sheets from one file and return updated knowledge store."""
    file_name = os.path.basename(file_path)
    log.info(f"\n⚡ Processing: {file_name}")

    try:
        xl = pd.ExcelFile(file_path)
    except Exception as e:
        log.error(f"   💥 Cannot open file: {e}")
        return store

    for sheet_name in xl.sheet_names:
        label = f"{os.path.splitext(file_name)[0]} › {sheet_name}"
        log.info(f"   📄 Sheet: {sheet_name!r}")

        try:
            df = pd.read_excel(file_path, sheet_name=sheet_name)
            df = df.dropna(how="all")
            df = df.map(lambda x: x.isoformat() if isinstance(x, pd.Timestamp) else x)

            if df.empty:
                log.warning(f"   ⚠️  Sheet {sheet_name!r} is empty — skipping")
                continue

            # --- Try to parse date columns automatically ---
            for col in df.columns:
                if classify_column_semantic(col, df[col]) == "date":
                    try:
                        df[col] = pd.to_datetime(df[col], errors="coerce")
                    except Exception:
                        pass

            # --- Build learning profile BEFORE filling NaNs (stats need real NaNs) ---
            knowledge = build_domain_vocabulary(df, source_label=label)
            knowledge["source_file"] = file_name
            knowledge["sheet_name"]  = sheet_name

            # --- Now fill NaNs for safe JSON serialization ---
            df_clean = df.fillna("")

            records = df_clean.to_dict(orient="records")
            columns = list(df_clean.columns)

            # 1. Ingest data
            ingest_payload = {
                "title":             label,
                "dashboard_type":    "analytical",
                "columns_available": columns,
                "data":              records,
                "user_id":           DEFAULT_USER_ID,
                "metadata": {
                    "source_file": file_name,
                    "sheet_name":  sheet_name,
                    "row_count":   len(df),
                    # Embed a compact knowledge summary so the backend
                    # can immediately use it without a second /api/learn call
                    "domain_hints": {
                        "recommended_x":       knowledge["recommended_x_axis"],
                        "recommended_metrics": knowledge["recommended_metrics"],
                        "recommended_dims":    knowledge["recommended_dims"],
                        "semantic_roles":      knowledge["vocabulary"],
                    },
                },
            }
            post_ingest(ingest_payload, dry_run)

            # 2. Push learned profile to API
            post_learn(knowledge, dry_run)

            # 3. Merge into local store
            store = merge_into_knowledge_store(knowledge, store)

        except Exception as e:
            import traceback
            log.error(f"   💥 Crash on sheet {sheet_name!r}: {e}")
            traceback.print_exc()

    return store


# ---------------------------------------------------------------------------
# Main Entry Point
# ---------------------------------------------------------------------------

def batch_process(folder: str, dry_run: bool):
    excel_files = (
        glob.glob(os.path.join(folder, "*.xlsx"))
        + glob.glob(os.path.join(folder, "*.xls"))
        + glob.glob(os.path.join(folder, "*.csv"))
    )

    if not excel_files:
        log.warning(f"No Excel/CSV files found in {folder!r}")
        return

    log.info(f"📂 Found {len(excel_files)} file(s) in {folder!r}")
    if dry_run:
        log.info("🔍 DRY-RUN mode — no API calls will be made")

    store = load_knowledge_store()

    for file_path in sorted(excel_files):
        store = process_file(file_path, store, dry_run)

    save_knowledge_store(store)

    log.info("\n" + "="*55)
    log.info(f"  ✅ Batch complete.  Datasets learned: {store['total_datasets']}")
    log.info(f"  📊 Total rows in knowledge base:     {store.get('total_rows_learned', 0):,}")
    log.info(f"  🗂  Semantic roles discovered:        "
             f"{list(store['global_vocabulary'].keys())}")
    log.info("="*55)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Stratify batch importer + learning layer")
    parser.add_argument("--folder",  default=DATA_FOLDER, help="Folder containing data files")
    parser.add_argument("--dry-run", action="store_true",  help="Parse only, no API calls")
    args = parser.parse_args()

    batch_process(args.folder, args.dry_run)
