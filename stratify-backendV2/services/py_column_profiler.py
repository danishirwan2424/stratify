"""
column_profiler.py

Shared column profiling used by BarChartAnalyzer, PieChartAnalyzer, 
LineGraphAnalyzer, and StackedBarChartAnalyzer.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Literal
import pandas as pd

ColumnKind = Literal["numeric", "categorical", "datetime", "boolean", "text"]
ColumnRole = Literal["label", "identifier", "measure", "date"]

_ID_TOKENS = ("id", "uuid", "_key", "code", "index", "no.", "number", "ref")
_LABEL_TOKENS = (
    "name", "category", "type", "region", "product", "department",
    "status", "group", "title", "segment", "brand", "team", "channel",
    "location", "state", "city", "country",
)


@dataclass
class ColumnProfile:
    name: str
    dtype: ColumnKind
    cardinality: int
    null_ratio: float
    is_non_negative: bool = False   # relevant for pie eligibility
    role: ColumnRole = "label"      # semantic role, distinct from raw dtype
    sample_values: list = field(default_factory=list)


def _infer_role(col_name: str, dtype: ColumnKind, cardinality: int, n_rows: int) -> ColumnRole:
    """
    Classifies WHY a column has the dtype it does, so analyzers can tell a
    genuine category label ('Region') apart from a low-cardinality
    identifier ('store_id') that happens to share the same dtype.
    """
    name = col_name.lower().strip()
    cardinality_ratio = cardinality / n_rows if n_rows else 0

    if dtype == "datetime":
        return "date"
    if dtype == "numeric":
        return "measure"
    if dtype == "boolean":
        return "label"

    # categorical or text from here on
    looks_like_id = any(tok in name for tok in _ID_TOKENS)
    looks_like_label = any(tok in name for tok in _LABEL_TOKENS)

    if dtype == "text":
        return "identifier"  # too many unique values to be a bar-chart axis
    if looks_like_id and not looks_like_label:
        return "identifier"
    if cardinality_ratio > 0.9 and not looks_like_label:
        return "identifier"  # near-unique values, e.g. free text with no repeats

    return "label"


def profile_dataframe(df: pd.DataFrame) -> list[ColumnProfile]:
    profiles: list[ColumnProfile] = []
    n_rows = max(len(df), 1)

    for col in df.columns:
        series = df[col]
        null_ratio = series.isna().mean()
        cardinality = series.nunique(dropna=True)

        if pd.api.types.is_bool_dtype(series):
            dtype: ColumnKind = "boolean"
        elif pd.api.types.is_datetime64_any_dtype(series):
            dtype = "datetime"
        elif pd.api.types.is_numeric_dtype(series):
            dtype = "numeric"
        else:
            coerced = pd.to_datetime(series, errors="coerce", format="mixed")
            if coerced.notna().mean() > 0.85:
                dtype = "datetime"
            elif cardinality <= max(20, int(n_rows * 0.5)):
                dtype = "categorical"
            else:
                dtype = "text"

        is_non_negative = False
        if dtype == "numeric":
            numeric_series = pd.to_numeric(series, errors="coerce")
            is_non_negative = bool((numeric_series.dropna() >= 0).all())

        profiles.append(
            ColumnProfile(
                name=col,
                dtype=dtype,
                cardinality=int(cardinality),
                null_ratio=float(null_ratio),
                is_non_negative=is_non_negative,
                role=_infer_role(col, dtype, int(cardinality), n_rows),
                sample_values=series.dropna().head(3).tolist(),
            )
        )
    return profiles


def numeric_cols(profiles: list[ColumnProfile]) -> list[ColumnProfile]:
    return [p for p in profiles if p.dtype == "numeric"]


def categorical_cols(profiles: list[ColumnProfile]) -> list[ColumnProfile]:
    """
    Returns columns behaving as categorical properties.
    🔥 MODIFICATION: Includes 'boolean' columns since they act as perfect 
    2-cardinality groups for flat bars, pie segments, and stacked bars.
    """
    return [p for p in profiles if p.dtype in ("categorical", "boolean")]


def datetime_cols(profiles: list[ColumnProfile]) -> list[ColumnProfile]:
    return [p for p in profiles if p.dtype == "datetime"]


def label_cols(profiles: list[ColumnProfile]) -> list[ColumnProfile]:
    """Categorical columns that are genuine row/category titles, not identifiers."""
    return [p for p in profiles if p.dtype in ("categorical", "boolean") and p.role == "label"]