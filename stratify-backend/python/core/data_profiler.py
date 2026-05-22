# data_profiler.py
# This file is responsible for profiling
# a dataset and generating detailed
# statistical insights about columns,
# correlations, time-based data,
# and category distributions.

# -----------------------------
# IMPORTS
# -----------------------------

# pandas
# Used for DataFrame analysis.
import pandas as pd

# numpy
# Imported for numerical operations
# (though not directly used here).
import numpy as np


# -----------------------------
# CLASS: DataProfiler
# -----------------------------
# Main class used to inspect
# dataset structure and statistics.

class DataProfiler:

    # -----------------------------
    # profile(df, schema)
    # -----------------------------
    # Main profiling function.
    #
    # Inputs:
    # df     = dataset (Pandas DataFrame)
    # schema = detected schema
    #          (metric/category/time columns)

    @staticmethod
    def profile(df: pd.DataFrame, schema: dict):

        # Step 1:
        # Initialize profile result object.
        profile = {
            "column_stats": {},
            "correlations": {},
            "dataset_summary": {}
        }

        # Step 2:
        # Extract schema groups.
        metrics = schema.get("metric", [])
        categories = schema.get("category", [])
        times = schema.get("time", [])


        # -------------------------
        # DATASET SUMMARY
        # -------------------------
        # Basic overall dataset stats.

        # row_count:
        # Total number of rows.

        # column_count:
        # Total number of columns.

        # missing_cells:
        # Total null / empty cells.

        # duplicate_rows:
        # Number of repeated rows.

        profile["dataset_summary"] = {
            "row_count": len(df),
            "column_count": len(df.columns),
            "missing_cells": int(
                df.isnull().sum().sum()
            ),
            "duplicate_rows": int(
                df.duplicated().sum()
            )
        }


        # -------------------------
        # PER-COLUMN STATISTICS
        # -------------------------
        # Analyze each column individually.

        for col in df.columns:
            col_data = df[col]

            stats = {

                # Data type
                "dtype": str(col_data.dtype),

                # Null count
                "null_count": int(
                    col_data.isnull().sum()
                ),

                # Ratio of missing values
                "null_ratio": round(
                    col_data.isnull().mean(),
                    4
                ),

                # Unique distinct values
                "unique_count": int(
                    col_data.nunique(dropna=True)
                )
            }


            # ---------------------
            # NUMERIC METRICS
            # ---------------------
            # If column is a metric,
            # compute numeric stats.
            if col in metrics:
                numeric = pd.to_numeric(
                    col_data,
                    errors="coerce"
                )

                stats.update({

                    # Smallest value
                    "min":
                    float(numeric.min())
                    if numeric.notnull().any()
                    else None,

                    # Largest value
                    "max":
                    float(numeric.max())
                    if numeric.notnull().any()
                    else None,

                    # Average value
                    "mean":
                    float(numeric.mean())
                    if numeric.notnull().any()
                    else None,

                    # Middle value
                    "median":
                    float(numeric.median())
                    if numeric.notnull().any()
                    else None,

                    # Standard deviation
                    "std":
                    float(numeric.std())
                    if numeric.notnull().any()
                    else None,

                    # Data skewness
                    # (distribution shape)
                    "skew":
                    float(numeric.skew())
                    if numeric.notnull().any()
                    else None
                })

            # Save column stats
            profile["column_stats"][col] = stats


        # -------------------------
        # METRIC CORRELATIONS
        # -------------------------
        # Relationship between
        # numeric metric columns.
        #
        # Only if >= 2 metrics.
        if len(metrics) >= 2:

            # Convert to numeric
            numeric_df = df[metrics].apply(
                pd.to_numeric,
                errors="coerce"
            )

            # Correlation matrix
            corr_matrix = numeric_df.corr()

            for col1 in corr_matrix.columns:
                for col2 in corr_matrix.columns:

                    # Skip self-correlation
                    if col1 == col2:
                        continue

                    corr_value = corr_matrix.loc[
                        col1, col2
                    ]

                    if pd.notnull(corr_value):
                        profile["correlations"][
                            f"{col1}__{col2}"
                        ] = round(
                            float(corr_value),
                            4
                        )


        # -------------------------
        # TIME SERIES ANALYSIS
        # -------------------------
        # Analyze date/time columns.
        if times:
            profile["time_analysis"] = {}

            for time_col in times:
                try:
                    parsed = pd.to_datetime(
                        df[time_col],
                        errors="coerce"
                    )

                    profile["time_analysis"][
                        time_col
                    ] = {

                        # Earliest date
                        "min_date":
                        str(parsed.min())
                        if parsed.notnull().any()
                        else None,

                        # Latest date
                        "max_date":
                        str(parsed.max())
                        if parsed.notnull().any()
                        else None,

                        # Total span
                        # in days
                        "date_span_days":
                        int(
                            (
                                parsed.max()
                                - parsed.min()
                            ).days
                        )
                        if parsed.notnull().any()
                        else None
                    }

                except:
                    continue


        # -------------------------
        # CATEGORY ANALYSIS
        # -------------------------
        # Analyze categorical columns.
        profile["category_analysis"] = {}

        for cat in categories:
            counts = df[cat].value_counts(
                dropna=False
            )

            profile["category_analysis"][cat] = {

                # Top 5 frequent values
                "top_values":
                counts.head(5).to_dict(),

                # Unique category count
                "cardinality":
                int(
                    df[cat].nunique(
                        dropna=True
                    )
                )
            }

        return profile


# Final Purpose:
# This file acts as a dataset
# profiling engine.
#
# Flow:
# Dataset loaded
# → Detect schema groups
# → Summarize dataset
# → Analyze columns
# → Compute numeric stats
# → Detect correlations
# → Analyze date ranges
# → Analyze categories
# → Return profile report
#
# Output Includes:
# ✔ Dataset summary
# ✔ Column statistics
# ✔ Numeric metrics
# ✔ Correlations
# ✔ Time analysis
# ✔ Category analysis
#
# Used for:
# data quality checks,
# exploratory analysis,
# dashboard intelligence,
# automated reporting.




import pandas as pd
import numpy as np


class DataProfiler:

    @staticmethod
    def profile(df: pd.DataFrame, schema: dict):
        profile = {
            "column_stats": {},
            "correlations": {},
            "dataset_summary": {}
        }

        metrics = schema.get("metric", [])
        categories = schema.get("category", [])
        times = schema.get("time", [])

        # -------------------------
        # Dataset Summary
        # -------------------------
        profile["dataset_summary"] = {
            "row_count": len(df),
            "column_count": len(df.columns),
            "missing_cells": int(df.isnull().sum().sum()),
            "duplicate_rows": int(df.duplicated().sum())
        }

        # -------------------------
        # Per-Column Statistics
        # -------------------------
        for col in df.columns:
            col_data = df[col]

            stats = {
                "dtype": str(col_data.dtype),
                "null_count": int(col_data.isnull().sum()),
                "null_ratio": round(col_data.isnull().mean(), 4),
                "unique_count": int(col_data.nunique(dropna=True))
            }

            if col in metrics:
                numeric = pd.to_numeric(col_data, errors="coerce")

                stats.update({
                    "min": float(numeric.min()) if numeric.notnull().any() else None,
                    "max": float(numeric.max()) if numeric.notnull().any() else None,
                    "mean": float(numeric.mean()) if numeric.notnull().any() else None,
                    "median": float(numeric.median()) if numeric.notnull().any() else None,
                    "std": float(numeric.std()) if numeric.notnull().any() else None,
                    "skew": float(numeric.skew()) if numeric.notnull().any() else None
                })

            profile["column_stats"][col] = stats

        # -------------------------
        # Metric Correlations
        # -------------------------
        if len(metrics) >= 2:
            numeric_df = df[metrics].apply(pd.to_numeric, errors="coerce")

            corr_matrix = numeric_df.corr()

            for col1 in corr_matrix.columns:
                for col2 in corr_matrix.columns:
                    if col1 == col2:
                        continue

                    corr_value = corr_matrix.loc[col1, col2]

                    if pd.notnull(corr_value):
                        profile["correlations"][f"{col1}__{col2}"] = round(float(corr_value), 4)

        # -------------------------
        # Time Series Analysis
        # -------------------------
        if times:
            profile["time_analysis"] = {}

            for time_col in times:
                try:
                    parsed = pd.to_datetime(df[time_col], errors="coerce")

                    profile["time_analysis"][time_col] = {
                        "min_date": str(parsed.min()) if parsed.notnull().any() else None,
                        "max_date": str(parsed.max()) if parsed.notnull().any() else None,
                        "date_span_days": int((parsed.max() - parsed.min()).days) if parsed.notnull().any() else None
                    }

                except:
                    continue

        # -------------------------
        # Category Analysis
        # -------------------------
        profile["category_analysis"] = {}

        for cat in categories:
            counts = df[cat].value_counts(dropna=False)

            profile["category_analysis"][cat] = {
                "top_values": counts.head(5).to_dict(),
                "cardinality": int(df[cat].nunique(dropna=True))
            }

        return profile