import pandas as pd

# ⚡ PERF: mirror the orchestrator's sampling threshold. This function was
# scanning the FULL, unsampled dataframe -- including two separate .quantile()
# calls (each a full sort) per numeric column -- on every request, which is
# almost certainly why total request time went UP after the orchestrator was
# already optimized. A schema/outlier profile doesn't need every row any more
# than the chart-layout profile does.
_SAMPLE_SIZE = 5000


def profile_dataset_with_ml(df: pd.DataFrame) -> dict:
    total_rows, total_cols = df.shape

    # Profile a bounded sample for outlier/quantile math; report true row
    # count separately so the response still reflects the real dataset size.
    profiling_df = df
    if total_rows > _SAMPLE_SIZE:
        profiling_df = df.sample(n=_SAMPLE_SIZE, random_state=42)

    schema_profile = {}
    sample_rows = max(len(profiling_df), 1)

    for col in df.columns:
        series = profiling_df[col]

        if pd.api.types.is_numeric_dtype(series):
            data_type = "Numeric"
            # ⚡ PERF: one .quantile([...]) call sorts the series once and
            # pulls both cut points, instead of two separate .quantile()
            # calls each doing a full independent sort.
            q1, q3 = series.quantile([0.25, 0.75])
            iqr = q3 - q1
            lower, upper = q1 - 1.5 * iqr, q3 + 1.5 * iqr
            # ⚡ PERF: count outliers directly off the boolean mask instead
            # of filtering the entire DataFrame (`df[mask].shape[0]`, which
            # copies every column just to read a row count).
            outliers = int(((series < lower) | (series > upper)).sum())
        else:
            data_type = "Categorical"
            outliers = 0

        schema_profile[col] = {
            "type": data_type,
            "missing_percentage": float((series.isnull().sum() / sample_rows) * 100),
            "unique_values_count": int(series.nunique()),
            "detected_outliers": outliers,
        }

    return {
        "rows": total_rows,
        "columns": total_cols,
        "schema": schema_profile,
    }
