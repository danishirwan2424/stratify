from fastapi import APIRouter, UploadFile, File, Form
from fastapi.responses import JSONResponse
import pandas as pd

from services.py_dataset_service import profile_dataset_with_ml
from services.py_dashboard_orchestrator import generate_dashboard_layout

router = APIRouter(prefix="/analytics", tags=["Analytics"])


def _optimize_data_types(df: pd.DataFrame) -> pd.DataFrame:
    """
    Scans the DataFrame and automatically casts columns to their true semantic type
    without needing adjustments in the raw spreadsheet file.
    """
    optimized_df = df.copy()
    
    for col in optimized_df.columns:
        # 1. Catch Numeric Categoricals (e.g., Sex: 0/1, ChestPain: 0/1/2/3)
        # If an integer column has a very low number of unique variations (cardinality),
        # it functions semantically as a Category rather than a raw metric value.
        if pd.api.types.is_integer_dtype(optimized_df[col]):
            unique_count = optimized_df[col].nunique()
            # If a column has between 2 and 10 unique values, make it a string label
            if 1 < unique_count <= 10:
                optimized_df[col] = optimized_df[col].astype(str)
                
        # 2. String Cleanliness fallback
        # Strip trailing white spaces from any native string columns that confuse matchers
        elif pd.api.types.is_object_dtype(optimized_df[col]):
            try:
                optimized_df[col] = optimized_df[col].str.strip()
            except Exception:
                pass
                
    return optimized_df


def _rows_for_frontend(df: pd.DataFrame) -> list[dict]:
    """
    BarChartRender.tsx does Number(row[yAxis] || 0) and String(row[xAxis]),
    so this just needs to be JSON-safe: swap NaN -> None, and stringify any
    datetime columns (raw Timestamps aren't JSON serializable).
    """
    safe_df = df.copy()
    for col in safe_df.columns:
        if pd.api.types.is_datetime64_any_dtype(safe_df[col]):
            safe_df[col] = safe_df[col].dt.strftime("%Y-%m-%d")
    safe_df = safe_df.where(pd.notnull(safe_df), None)
    return safe_df.to_dict(orient="records")


@router.post("/analyze-and-layout")
async def analyze_and_layout(
    file: UploadFile = File(...),
    objective: str = Form(...),
    instructions: str = Form(""),
):
    try:
        # Load raw bytes safely
        if file.filename.endswith(".csv"):
            df = pd.read_csv(file.file)
        else:
            df = pd.read_excel(file.file)

        # 🚀 Optimize types seamlessly before sending data to the AI agents
        df = _optimize_data_types(df)

        data_profile = profile_dataset_with_ml(df)

        # Real axis selection via BarChartAnalyzer / PieChartAnalyzer /
        # LineGraphAnalyzer, instead of grabbing the first two column names.
        ai_suggested_widgets = generate_dashboard_layout(df, max_widgets=6)

        if not ai_suggested_widgets:
            return JSONResponse(
                status_code=200,
                content={
                    "status": "no_chartable_columns",
                    "profile": data_profile,
                    "widgets": [],
                    "rows": [],
                },
            )

        return JSONResponse(
            status_code=200,
            content={
                "status": "success",
                "profile": data_profile,
                "widgets": ai_suggested_widgets,
                "rows": _rows_for_frontend(df),
            },
        )

    except Exception as e:
        return JSONResponse(status_code=500, content={"error": str(e)})