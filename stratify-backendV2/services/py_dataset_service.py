import pandas as pd

def profile_dataset_with_ml(df: pd.DataFrame) -> dict:
    total_rows, total_cols = df.shape
    schema_profile = {}
    
    for col in df.columns:
        if pd.api.types.is_numeric_dtype(df[col]):
            data_type = "Numeric"
            q1 = df[col].quantile(0.25)
            q3 = df[col].quantile(0.75)
            iqr = q3 - q1
            outliers = df[(df[col] < (q1 - 1.5 * iqr)) | (df[col] > (q3 + 1.5 * iqr))].shape[0]
        else:
            data_type = "Categorical"
            outliers = 0

        schema_profile[col] = {
            "type": data_type,
            "missing_percentage": float((df[col].isnull().sum() / total_rows) * 100),
            "unique_values_count": int(df[col].nunique()),
            "detected_outliers": outliers
        }
        
    return {
        "rows": total_rows,
        "columns": total_cols,
        "schema": schema_profile
    }