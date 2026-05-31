# data_profiler.py
# This file is responsible for profiling
# a dataset and generating detailed
# statistical insights about columns,
# correlations, time-based data,
# and category distributions.

import logging
import numpy as np
import pandas as pd

logger = logging.getLogger(__name__)


class DataProfiler:
    """
    Main class used to inspect dataset structure and statistics.
    Provides downstream recommenders and layout managers with the necessary
    metadata to generate analytical profiles.
    """

    @staticmethod
    def profile(df: pd.DataFrame, schema: dict) -> dict:
        """
        Main profiling function.

        Parameters
        ----------
        df : pd.DataFrame
            The dataset to inspect.
        schema : dict
            The detected column groupings containing keys for 'metric',
            'category', and 'time'.

        Returns
        -------
        dict
            A structured dictionary containing deep analytics summaries.
        """
        # Step 1: Initialize profile result object.
        profile = {
            "column_stats": {},
            "correlations": {},
            "dataset_summary": {},
        }

        if df is None or df.empty:
            logger.warning("DataProfiler received an empty or null DataFrame.")
            return profile

        # Step 2: Extract schema groups safely.
        metrics = schema.get("metric", [])
        categories = schema.get("category", [])
        times = schema.get("time", [])

        # -------------------------------------------------------------------
        # DATASET SUMMARY
        # -------------------------------------------------------------------
        profile["dataset_summary"] = {
            "row_count": len(df),
            "column_count": len(df.columns),
            "missing_cells": int(df.isnull().sum().sum()),
            "duplicate_rows": int(df.duplicated().sum()),
        }

        # -------------------------------------------------------------------
        # PER-COLUMN STATISTICS
        # -------------------------------------------------------------------
        for col in df.columns:
            col_data = df[col]

            stats = {
                "dtype": str(col_data.dtype),
                "null_count": int(col_data.isnull().sum()),
                "null_ratio": round(col_data.isnull().mean(), 4),
                "unique_count": int(col_data.nunique(dropna=True)),
            }

            # If column is a metric, compute numeric statistical ranges
            if col in metrics:
                numeric = pd.to_numeric(col_data, errors="coerce")
                has_valid_data = numeric.notnull().any()

                stats.update({
                    "min": float(numeric.min()) if has_valid_data else None,
                    "max": float(numeric.max()) if has_valid_data else None,
                    "mean": float(numeric.mean()) if has_valid_data else None,
                    "median": float(numeric.median()) if has_valid_data else None,
                    "std": float(numeric.std()) if has_valid_data else None,
                    "skew": float(numeric.skew()) if has_valid_data else None,
                })

            profile["column_stats"][col] = stats

        # -------------------------------------------------------------------
        # METRIC CORRELATIONS
        # -------------------------------------------------------------------
        if len(metrics) >= 2:
            numeric_df = df[metrics].apply(pd.to_numeric, errors="coerce")
            corr_matrix = numeric_df.corr()

            for col1 in corr_matrix.columns:
                for col2 in corr_matrix.columns:
                    if col1 == col2:
                        continue

                    corr_value = corr_matrix.loc[col1, col2]
                    if pd.notnull(corr_value):
                        profile["correlations"][f"{col1}__{col2}"] = round(
                            float(corr_value), 4
                        )

        # -------------------------------------------------------------------
        # TIME SERIES ANALYSIS
        # -------------------------------------------------------------------
        if times:
            profile["time_analysis"] = {}

            for time_col in times:
                try:
                    parsed = pd.to_datetime(df[time_col], errors="coerce")
                    if parsed.notnull().any():
                        profile["time_analysis"][time_col] = {
                            "min_date": str(parsed.min()),
                            "max_date": str(parsed.max()),
                            "date_span_days": int(
                                (parsed.max() - parsed.min()).days
                            ),
                        }
                    else:
                        profile["time_analysis"][time_col] = {
                            "min_date": None,
                            "max_date": None,
                            "date_span_days": None,
                        }
                except Exception as exc:
                    logger.debug("Parsing time column %s failed: %s", time_col, exc)
                    continue

        # -------------------------------------------------------------------
        # CATEGORY ANALYSIS
        # -------------------------------------------------------------------
        profile["category_analysis"] = {}

        for cat in categories:
            if cat in df.columns:
                counts = df[cat].value_counts(dropna=False)
                profile["category_analysis"][cat] = {
                    "top_values": counts.head(5).to_dict(),
                    "cardinality": int(df[cat].nunique(dropna=True)),
                }

        return profile