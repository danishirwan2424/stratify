"""
column_profiler.py

Shared column profiling used by BarChartAnalyzer, PieChartAnalyzer, and
LineGraphAnalyzer. Swap this for your existing DataProfiler if you already
have one -- the analyzers only depend on the ColumnProfile shape below.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Literal
import pandas as pd

ColumnKind = Literal["numeric", "categorical", "datetime", "boolean", "text"]


@dataclass
class ColumnProfile:
    name: str
    dtype: ColumnKind
    cardinality: int
    null_ratio: float
    is_non_negative: bool = False   # relevant for pie eligibility
    sample_values: list = field(default_factory=list)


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
                sample_values=series.dropna().head(3).tolist(),
            )
        )
    return profiles


def numeric_cols(profiles: list[ColumnProfile]) -> list[ColumnProfile]:
    return [p for p in profiles if p.dtype == "numeric"]


def categorical_cols(profiles: list[ColumnProfile]) -> list[ColumnProfile]:
    return [p for p in profiles if p.dtype == "categorical"]


def datetime_cols(profiles: list[ColumnProfile]) -> list[ColumnProfile]:
    return [p for p in profiles if p.dtype == "datetime"]
