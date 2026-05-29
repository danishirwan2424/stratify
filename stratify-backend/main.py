# main.py
# This file is the central backend API
# for the Stratify system.
#
# It handles:
# - File uploads
# - Dataset processing
# - Dashboard generation
# - Database storage
# - Chart recommendations
# - AI-powered queries
# - Dashboard CRUD operations
# - Admin actions
#
# ------------------------------------------------
# IMPORTS & CONFIGURATION
# ------------------------------------------------
# Loads required libraries:
# - FastAPI (API framework)
# - Pandas / NumPy (data processing)
# - PostgreSQL (database connection)
# - OpenAI client (DashScope AI API)
# - Core system modules
#   (Parser, Profiler, Dashboard Generator, etc.)
#
# Loads environment variables:
# - API key
# - Database credentials
#
# Creates OpenAI client.
# Creates FastAPI app.
# Configures CORS
# for frontend access.


# ------------------------------------------------
# DATABASE HELPERS
# ------------------------------------------------
# get_db_connection()
# Creates PostgreSQL connection.

# clean_dataframe(df)
# Removes unwanted unnamed columns
# and converts NaN → None.

# sanitize_records(records)
# Cleans row data before JSON storage.


# ------------------------------------------------
# FILE PROCESSING ENGINE
# ------------------------------------------------
# process_upload(...)
#
# Main dataset processing workflow.
#
# Flow:
# Upload file
# → Save Excel/CSV
# → Read dataset
# → Clean dataframe
# → Parse schema
# → Profile data
# → Generate dashboard
# → Recommend charts
# → Save dataset metadata
# → Save columns
# → Save dashboard
# → Return dashboard result


# ------------------------------------------------
# ROOT ROUTE
# ------------------------------------------------
# GET /
# Health check.
#
# Returns:
# "Stratify API running"


# ------------------------------------------------
# DASHBOARD UPLOAD ROUTES
# ------------------------------------------------
# POST /upload-strategic
# Creates strategic dashboard.

# POST /upload-operational
# Creates operational dashboard.

# POST /upload-analytical
# Creates analytical dashboard.

# All use process_upload().


# ------------------------------------------------
# DASHBOARD CRUD ROUTES
# ------------------------------------------------

# GET /dashboards
# Get all dashboards
# for a user.

# GET /dashboards/{dashboard_id}
# Get single dashboard.

# PUT /dashboards/{dashboard_id}
# Update dashboard title/layout.

# DELETE /dashboards/{dashboard_id}
# Delete dashboard + dataset + file.

# POST /restore/{dashboard_id}
# Restore deleted dashboard.

# GET /trash
# View soft-deleted dashboards.

# DELETE /trash/{dashboard_id}
# Permanently delete from trash.


# ------------------------------------------------
# ADMIN ROUTES
# ------------------------------------------------

# GET /admin/dashboards
# View all dashboards
# from all users.

# DELETE /admin/delete-dashboard/{dashboard_id}
# Permanently remove dashboard
# + linked dataset.

# DELETE /admin/workspaces/{workspace_id}
# Remove workspace
# + related dashboards.

# POST /api/admin/promote
# Promote user → admin
# (requires superadmin).


# ------------------------------------------------
# DATASET ANALYSIS ENGINE
# ------------------------------------------------
# POST /analyze/{id}
#
# Auto-insight engine.
#
# Performs:
# - Dataset summary
# - KPI detection
# - Chart recommendations
# - Distribution checks
# - Skew detection
#
# Returns insights
# for dashboard AI suggestions.


# ------------------------------------------------
# AI QUERY ENGINE
# ------------------------------------------------
# POST /ai-query
#
# Natural-language assistant
# for dashboard interaction.
#
# Supports:
# - Show columns
# - KPI requests
# - Total/sum/count
# - Add charts
# - Plot data
# - Visualize trends
#
# Uses ChartRecommender
# for intelligent chart suggestions.


# ------------------------------------------------
# CHART RECOMMENDATION
# ------------------------------------------------
# Uses ChartRecommender
# to automatically detect
# best chart types
# from uploaded datasets.


# ------------------------------------------------
# ERROR HANDLING
# ------------------------------------------------
# Handles:
# - Database rollback
# - File deletion failures
# - Missing dashboard
# - Invalid requests
# - API errors
# - Analysis failures


# ------------------------------------------------
# FINAL PURPOSE
# ------------------------------------------------
# This file is the main backend brain
# of Stratify.
#
# Full Flow:
# User uploads file
# → Dataset processed
# → Schema detected
# → Profile generated
# → Dashboard created
# → Charts recommended
# → Saved in PostgreSQL
# → Retrieved/edited/deleted later
# → AI can analyze and interact
#   with dashboard data
#
# In short:
# This file controls
# the entire dashboard lifecycle
# from upload → analysis → storage → AI → admin management.





from fastapi import FastAPI, UploadFile, File, Form, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from datetime import datetime
import os
import json
import psycopg2
import traceback
from dotenv import load_dotenv
from openai import OpenAI
import pandas as pd
import numpy as np
from python.core.data_profiler import DataProfiler
from python.services.excel_service import ExcelService
from python.core.parser import Parser
from python.core.engine import Engine
from python.core.dashboard_generator import DashboardGenerator
from python.core.chart_recommender import ChartRecommender

load_dotenv()

API_KEY = os.getenv("DASHSCOPE_API_KEY")
DB_HOST = os.getenv("DB_HOST", "localhost")
DB_NAME = os.getenv("DB_NAME", "stratify_db")
DB_USER = os.getenv("DB_USER", "postgres")
DB_PASS = os.getenv("DB_PASS", "abc123")

if not API_KEY:
    raise Exception("DASHSCOPE_API_KEY not found in .env")

client = OpenAI(
    api_key=API_KEY,
    base_url="https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
)

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------------------------------------------------------
# Chart type registry — all supported chart types
# ---------------------------------------------------------------------------

def get_db_connection():
    return psycopg2.connect(
        host=DB_HOST,
        database=DB_NAME,
        user=DB_USER,
        password=DB_PASS,
    )


def clean_dataframe(df: pd.DataFrame) -> pd.DataFrame:
    df = df.loc[:, ~df.columns.str.contains("^Unnamed")]
    df = df.replace({np.nan: None})
    return df


def sanitize_records(records: list[dict]) -> list[dict]:
    return [
        {
            k: (None if (v is not None and isinstance(v, float) and pd.isna(v)) else v)
            for k, v in row.items()
        }
        for row in records
    ]
    


async def process_upload(
    file: UploadFile,
    project_name: str,
    project_type: str,
    user_id: int,
):
    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        file_path = await ExcelService.save_file(file)
        df = ExcelService.read_excel(file_path)
        df = clean_dataframe(df)

        schema = Parser.analyze_dataframe(df)
        profile = DataProfiler.profile(df=df, schema=schema)

        # force dashboard type
        dashboard = DashboardGenerator.generate(
            df,
            schema,
            profile,
            project_type
        )

        auto = ChartRecommender.recommend(df)
        if auto:
            existing_charts = dashboard.get("charts", [])
            existing_types = {c.get("type") for c in existing_charts}

            for c in auto:
                if c["type"] not in existing_types:
                    existing_charts.append(c)
                    existing_types.add(c["type"])

            dashboard["charts"] = existing_charts

        file_type = file.filename.split(".")[-1].lower()
        if file_type not in ["csv", "json"]:
            file_type = "csv"

        cursor.execute(
            """
            INSERT INTO datasets (
                user_id, dataset_name, file_path, file_type,
                file_size, row_count, status, created_at
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
            RETURNING dataset_id
            """,
            (
                user_id,
                project_name,
                file_path,
                file_type,
                os.path.getsize(file_path),
                len(df),
                "processed",
                datetime.now(),
            ),
        )
        dataset_id = cursor.fetchone()[0]

        for idx, col in enumerate(df.columns):
            cursor.execute(
                """
                INSERT INTO dataset_columns
                (dataset_id, column_name, column_type, column_index)
                VALUES (%s, %s, %s, %s)
                """,
                (dataset_id, col, str(df[col].dtype), idx),
            )

        dashboard["data"] = sanitize_records(
            df.to_dict(orient="records")
        )

        cursor.execute(
            """
            INSERT INTO dashboards
            (user_id, dataset_id, title, dashboard_type, layout_config, created_at)
            VALUES (%s, %s, %s, %s, %s, %s)
            RETURNING dashboard_id
            """,
            (
                user_id,
                dataset_id,
                project_name,
                project_type,
                json.dumps(dashboard, default=str),
                datetime.now(),
            ),
        )

        dashboard_id = cursor.fetchone()[0]
        conn.commit()

        return {
            "dashboard_id": dashboard_id,
            "dashboard": dashboard
        }

    except Exception as e:
        conn.rollback()
        print("ERROR:", str(e))
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))

    finally:
        cursor.close()
        conn.close()

# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------

@app.get("/")
def root():
    return {"message": "Stratify API running"}


@app.post("/upload-strategic")
async def upload_strategic(
    file: UploadFile = File(...),
    project_name: str = Form(...),
    user_id: int = Form(...),
):
    return await process_upload(
        file,
        project_name,
        "strategic",
        user_id
    )


@app.post("/upload-operational")
async def upload_operational(
    file: UploadFile = File(...),
    project_name: str = Form(...),
    user_id: int = Form(...),
):
    return await process_upload(
        file,
        project_name,
        "operational",
        user_id
    )


@app.post("/upload-analytical")
async def upload_analytical(
    file: UploadFile = File(...),
    project_name: str = Form(...),
    user_id: int = Form(...),
):
    return await process_upload(
        file,
        project_name,
        "analytical",
        user_id
    )






@app.get("/dashboards")
def get_dashboards(user_id: int = Query(...)):
    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        cursor.execute(
            """
            SELECT dashboard_id, title, dashboard_type, created_at, layout_config, user_id
            FROM dashboards
            WHERE deleted_at IS NULL AND user_id = %s
            ORDER BY created_at DESC
            """,
            (user_id,),
        )

        rows = cursor.fetchall()
        dashboards = []

        for row in rows:
            layout = row[3]
            if isinstance(layout, str):
                layout = json.loads(layout)

            dashboards.append({
                "dashboard_id": row[0],
                "title": row[1],
                "dashboard_type": row[2],
                "created_at": row[3].isoformat(),
                "layout_config": layout,
                "user_id": row[5],
            })

        return dashboards

    finally:
        cursor.close()
        conn.close()


@app.get("/admin/dashboards")
def get_all_dashboards():
    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        cursor.execute("""
            SELECT
                d.dashboard_id, d.title, d.created_at, d.last_accessed,
                u.user_id, u.username, u.email,
                ds.dataset_name, ds.file_size, ds.row_count,
                w.name AS workspace_name
            FROM dashboards d
            JOIN users u ON d.user_id = u.user_id
            LEFT JOIN datasets ds ON d.dataset_id = ds.dataset_id
            LEFT JOIN workspaces w ON d.workspace_id = w.workspace_id
            WHERE d.deleted_at IS NULL
            ORDER BY d.created_at DESC
        """)

        return [
            {
                "dashboard_id": row[0],
                "title": row[1],
                "created_at": row[2].isoformat(),
                "last_accessed": row[3].isoformat() if row[3] else None,
                "user": {
                    "user_id": row[4],
                    "username": row[5],
                    "email": row[6],
                },
                "dataset": {
                    "name": row[7],
                    "file_size": row[8],
                    "row_count": row[9],
                },
                "workspace": row[10],
            }
            for row in cursor.fetchall()
        ]

    finally:
        cursor.close()
        conn.close()


@app.get("/dashboards/{dashboard_id}")
def get_dashboard(dashboard_id: int, user_id: int = Query(default=None)):
    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        if user_id is not None:
            cursor.execute(
                """
                SELECT title, dashboard_type, layout_config FROM dashboards
                WHERE dashboard_id = %s AND user_id = %s
                """,
                (dashboard_id, user_id),
            )
        else:
            cursor.execute(
                "SELECT title, dashboard_type, layout_config FROM dashboards WHERE dashboard_id = %s",
                (dashboard_id,),
            )

        row = cursor.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Dashboard not found")

        title, dashboard_type, layout = row
        if isinstance(layout, str):
            layout = json.loads(layout)

        return {
            "dashboard_id": dashboard_id, 
            "dashboard_type": dashboard_type,
            "title": title, 
            "dashboard": layout
        }

    except HTTPException:
        raise
    except Exception as e:
        print("ERROR:", str(e))
        raise HTTPException(status_code=500, detail=str(e))

    finally:
        cursor.close()
        conn.close()



@app.put("/dashboards/{dashboard_id}")
def update_dashboard(dashboard_id: int, payload: dict):
    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        dashboard = payload.get("dashboard")
        title = payload.get("title")

        if not dashboard:
            raise HTTPException(status_code=400, detail="Dashboard data required")

        cursor.execute(
            """
            UPDATE dashboards
            SET title = %s,
                layout_config = %s
            WHERE dashboard_id = %s
            RETURNING dashboard_id
            """,
            (
                title,
                json.dumps(dashboard, default=str),
                dashboard_id,
            ),
        )

        row = cursor.fetchone()

        if not row:
            raise HTTPException(status_code=404, detail="Dashboard not found")

        conn.commit()

        return {
            "message": "Dashboard updated successfully",
            "dashboard_id": dashboard_id,
        }

    except HTTPException:
        raise
    except Exception as e:
        conn.rollback()
        print("UPDATE ERROR:", str(e))
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))

    finally:
        cursor.close()
        conn.close()



@app.delete("/dashboards/{dashboard_id}")
def delete_dashboard(dashboard_id: int, user_id: int):
    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        # Check dashboard exists and belongs to user
        cursor.execute(
            """
            SELECT dashboard_id, deleted_at
            FROM dashboards
            WHERE dashboard_id = %s
              AND user_id = %s
            """,
            (dashboard_id, user_id),
        )

        row = cursor.fetchone()

        if not row:
            raise HTTPException(
                status_code=404,
                detail="Dashboard not found"
            )

        _, deleted_at = row

        # Prevent deleting twice
        if deleted_at is not None:
            raise HTTPException(
                status_code=400,
                detail="Dashboard already in trash"
            )

        # Soft delete → move to trash
        cursor.execute(
            """
            UPDATE dashboards
            SET deleted_at = NOW()
            WHERE dashboard_id = %s
              AND user_id = %s
            """,
            (dashboard_id, user_id),
        )

        conn.commit()

        return {
            "message": "Dashboard moved to trash successfully",
            "dashboard_id": dashboard_id
        }

    except HTTPException:
        raise

    except Exception as e:
        conn.rollback()
        print("DELETE ERROR:", str(e))
        traceback.print_exc()
        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

    finally:
        cursor.close()
        conn.close()


@app.post("/restore/{dashboard_id}")
def restore_dashboard(dashboard_id: int, user_id: int):
    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        cursor.execute(
            """
            UPDATE dashboards SET deleted_at = NULL
            WHERE dashboard_id = %s AND user_id = %s
            """,
            (dashboard_id, user_id),
        )
        conn.commit()
        return {"message": "Restored"}

    finally:
        cursor.close()
        conn.close()


@app.get("/trash")
def get_trash(user_id: int = Query(...)):
    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        cursor.execute(
            """
            SELECT dashboard_id, title, deleted_at
            FROM dashboards
            WHERE deleted_at IS NOT NULL AND user_id = %s
            ORDER BY deleted_at DESC
            """,
            (user_id,),
        )

        return [
            {
                "id": row[0],
                "name": row[1],
                "deletedAt": row[2].isoformat() if row[2] else None,
            }
            for row in cursor.fetchall()
        ]

    finally:
        cursor.close()
        conn.close()


@app.delete("/admin/delete-dashboard/{dashboard_id}")
def admin_delete_dashboard(dashboard_id: int):
    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        cursor.execute(
            """
            SELECT d.dataset_id, ds.file_path
            FROM dashboards d
            LEFT JOIN datasets ds ON d.dataset_id = ds.dataset_id
            WHERE d.dashboard_id = %s
            """,
            (dashboard_id,),
        )
        row = cursor.fetchone()

        if not row:
            raise HTTPException(status_code=404, detail="Dashboard not found")

        dataset_id, file_path = row

        if file_path and os.path.exists(file_path):
            try:
                os.remove(file_path)
            except Exception as e:
                print(f"File delete failed: {e}")

        if dataset_id:
            cursor.execute("DELETE FROM datasets WHERE dataset_id = %s", (dataset_id,))

        cursor.execute("DELETE FROM dashboards WHERE dashboard_id = %s", (dashboard_id,))

        conn.commit()
        return {"message": "Dashboard and all related data permanently deleted"}

    except Exception as e:
        conn.rollback()
        raise HTTPException(status_code=500, detail=str(e))

    finally:
        cursor.close()
        conn.close()


@app.delete("/admin/workspaces/{workspace_id}")
def delete_workspace(workspace_id: int):
    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        cursor.execute("DELETE FROM dashboards WHERE workspace_id = %s", (workspace_id,))
        cursor.execute("DELETE FROM workspaces WHERE workspace_id = %s", (workspace_id,))

        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="Workspace not found")

        conn.commit()
        return {"message": "Workspace deleted"}

    except Exception as e:
        conn.rollback()
        raise HTTPException(status_code=500, detail=str(e))

    finally:
        cursor.close()
        conn.close()


@app.delete("/trash/{dashboard_id}")
def permanently_delete(dashboard_id: int, user_id: int):
    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        cursor.execute(
            """
            SELECT d.dataset_id, d.file_path
            FROM dashboards db
            JOIN datasets d ON db.dataset_id = d.dataset_id
            WHERE db.dashboard_id = %s
            """,
            (dashboard_id,),
        )
        row = cursor.fetchone()

        if not row:
            return {"message": "Dashboard not found"}

        dataset_id, file_path = row

        if file_path and os.path.exists(file_path):
            try:
                os.remove(file_path)
            except Exception as e:
                print(f"Failed to delete file: {e}")

        cursor.execute("DELETE FROM datasets WHERE dataset_id = %s", (dataset_id,))
        cursor.execute(
            "DELETE FROM dashboards WHERE dashboard_id = %s AND user_id = %s",
            (dashboard_id, user_id),
        )

        conn.commit()
        return {"message": "Project and file deleted permanently"}

    except Exception as e:
        conn.rollback()
        print("DELETE ERROR:", str(e))
        return {"message": "Error deleting project"}

    finally:
        cursor.close()
        conn.close()


# ---------------------------------------------------------------------------
# /analyze  — auto-insight engine with full chart type coverage
# ---------------------------------------------------------------------------

@app.post("/analyze/{id}")
async def analyze_dataset(id: int):
    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        # Find dataset file path
        cursor.execute(
            "SELECT file_path FROM datasets WHERE dataset_id = %s",
            (id,)
        )
        row = cursor.fetchone()

        if not row:
            cursor.execute(
                """
                SELECT d.file_path
                FROM dashboards db
                JOIN datasets d ON db.dataset_id = d.dataset_id
                WHERE db.dashboard_id = %s
                """,
                (id,)
            )
            row = cursor.fetchone()

        if not row:
            return {"insights": []}

        df = pd.read_excel(row[0])

        numeric_cols = df.select_dtypes(include="number").columns.tolist()

        insights = []

        # =========================
        # INTRO
        # =========================
        insights.append({
            "id": 1,
            "type": "intro",
            "context_text": f"This dataset has {len(df)} rows and {len(df.columns)} columns."
        })

        # =========================
        # KPI INSIGHTS
        # =========================
        for i, col in enumerate(numeric_cols[:2]):
            insights.append({
                "id": 10 + i,
                "type": "kpi",
                "context_text": f"{col} total is {round(df[col].sum(), 2)}",
                "action": {
                    "action": "add_kpi",
                    "metric": col
                }
            })

        # =========================
        # CHART RECOMMENDATIONS
        # =========================
        recommended_charts = ChartRecommender.recommend(df)

        for i, chart in enumerate(recommended_charts):
            chart_name = chart["type"].replace("_", " ").title()

            insights.append({
                "id": 20 + i,
                "type": "recommendation",
                "context_text": f"Recommended {chart_name}",
                "action": {
                    "action": "add_chart",
                    "chart": chart
                }
            })

        # =========================
        # DISTRIBUTION / SKEW NOTES
        # =========================
        skew_id = 100

        for col in numeric_cols[:2]:
            if abs(df[col].skew()) > 1:
                insights.append({
                    "id": skew_id,
                    "type": "distribution",
                    "context_text": f"{col} is skewed — consider log scale / normalization"
                })
                skew_id += 1

        return {"insights": insights}

    except Exception as e:
        print("ANALYZE ERROR:", str(e))
        traceback.print_exc()
        return {"insights": []}

    finally:
        cursor.close()
        conn.close()

# ---------------------------------------------------------------------------
# /ai-query — natural language chart & insight engine
# ---------------------------------------------------------------------------

# Keyword → chart type mapping
_CHART_KEYWORD_MAP = {
    "bar":        "bar_chart",
    "column":     "bar_chart",
    "line":       "line_chart",
    "trend":      "line_chart",
    "pie":        "pie_chart",
    "donut":      "pie_chart",
    "scatter":    "scatter_chart",
    "dot plot":   "scatter_chart",
    "area":       "area_chart",
    "stacked":    "stacked_bar_chart",
    "histogram":  "histogram",
    "distribut":  "histogram",
    "heatmap":    "heatmap",
    "heat map":   "heatmap",
}


def _build_suggestions(
    df: pd.DataFrame,
    recommended_charts: list[dict],
    numeric_cols: list[str],
) -> list[str]:
    """Build a concise, deduplicated suggestion list."""
    suggestions = ["Show columns", "Show KPI", "Profile data"]

    if numeric_cols:
        suggestions.append(f"Total {numeric_cols[0]}")
        suggestions.append(f"Outliers in {numeric_cols[0]}")

    for chart in recommended_charts[:3]:
        label = chart.get("label") or chart["type"].replace("_", " ")
        suggestions.append(f"Show {label}")

    if len(numeric_cols) >= 2:
        suggestions.append("Show correlations")

    return list(dict.fromkeys(suggestions))[:8]


def _target_numeric_col(question: str, numeric_cols: list[str]) -> str:
    """Return whichever numeric column is mentioned in the question, else first."""
    for col in numeric_cols:
        if col.lower() in question:
            return col
    return numeric_cols[0]


def _profile_df(df: pd.DataFrame) -> dict:
    """Real per-column statistics."""
    result: dict = {
        "row_count": len(df),
        "col_count": len(df.columns),
        "columns": {},
    }
    for col in df.columns:
        s = df[col]
        info: dict = {
            "dtype":        str(s.dtype),
            "null_count":   int(s.isna().sum()),
            "null_pct":     round(s.isna().mean() * 100, 2),
            "unique_count": int(s.nunique()),
        }
        if pd.api.types.is_numeric_dtype(s):
            nn = s.dropna()
            if len(nn):
                info.update({
                    "min":    round(float(nn.min()), 4),
                    "max":    round(float(nn.max()), 4),
                    "mean":   round(float(nn.mean()), 4),
                    "median": round(float(nn.median()), 4),
                    "std":    round(float(nn.std()), 4),
                    "sum":    round(float(nn.sum()), 4),
                    "q25":    round(float(nn.quantile(0.25)), 4),
                    "q75":    round(float(nn.quantile(0.75)), 4),
                })
        else:
            top = s.value_counts().head(5).to_dict()
            info["top_values"] = {str(k): int(v) for k, v in top.items()}
        result["columns"][col] = info
    return result


def _correlations(df: pd.DataFrame) -> dict:
    """Top-5 Pearson correlation pairs."""
    num_df = df.select_dtypes(include="number")
    if num_df.shape[1] < 2:
        return {}
    matrix = num_df.corr()
    cols = matrix.columns.tolist()
    pairs = []
    for i, c1 in enumerate(cols):
        for c2 in cols[i + 1:]:
            val = matrix.loc[c1, c2]
            if not np.isnan(val):
                pairs.append({"col_a": c1, "col_b": c2, "r": round(float(val), 4)})
    pairs.sort(key=lambda p: abs(p["r"]), reverse=True)
    return {"top_pairs": pairs[:5]}


def _outliers(df: pd.DataFrame, col: str) -> dict:
    """IQR-based outlier detection."""
    s = df[col].dropna()
    q1, q3 = s.quantile(0.25), s.quantile(0.75)
    iqr = q3 - q1
    lower, upper = q1 - 1.5 * iqr, q3 + 1.5 * iqr
    mask = (s < lower) | (s > upper)
    outlier_vals = s[mask]
    return {
        "lower_fence":   round(float(lower), 4),
        "upper_fence":   round(float(upper), 4),
        "outlier_count": int(len(outlier_vals)),
        "outlier_pct":   round(float(len(outlier_vals) / len(s) * 100), 2),
        "outlier_values": [round(float(v), 4) for v in outlier_vals.values[:10]],
    }


def _trend(df: pd.DataFrame, date_col: str, metric_col: str) -> dict:
    """Period-over-period deltas sorted by date_col."""
    tmp = df[[date_col, metric_col]].dropna().copy()
    tmp = tmp.sort_values(date_col).reset_index(drop=True)
    tmp["delta"]      = tmp[metric_col].diff()
    tmp["pct_change"] = tmp[metric_col].pct_change() * 100
    overall_change    = float(tmp[metric_col].iloc[-1] - tmp[metric_col].iloc[0]) if len(tmp) >= 2 else 0.0
    return {
        "periods":           int(len(tmp)),
        "overall_change":    round(overall_change, 4),
        "overall_pct":       round(float(tmp["pct_change"].dropna().sum()), 2),
        "avg_period_change": round(float(tmp["delta"].dropna().mean()), 4),
        "positive_periods":  int((tmp["delta"] > 0).sum()),
        "negative_periods":  int((tmp["delta"] < 0).sum()),
        "series": (
            tmp[[date_col, metric_col]]
            .rename(columns={date_col: "label", metric_col: "value"})
            .to_dict(orient="records")
        ),
    }


def _find_date_col(df: pd.DataFrame, hint: str | None = None) -> str | None:
    """Return the best date/time column, or None."""
    if hint and hint in df.columns:
        return hint
    for col in df.columns:
        if any(k in col.lower() for k in ["date", "time", "month", "year", "week", "day"]):
            return col
    # fallback: first string column (acts as ordinal label)
    str_cols = df.select_dtypes(include="object").columns.tolist()
    return str_cols[0] if str_cols else None


@app.post("/ai-query")
async def ai_query(payload: dict):
    try:
        question  = payload.get("question", "").lower().strip()
        dashboard = payload.get("dashboard", {})
        data      = dashboard.get("data", [])
        meta      = dashboard.get("meta", {})          # optional metadata block
        date_hint = meta.get("date_column")            # explicit date col name

        # ── No data ──────────────────────────────────────────────────────────
        if not data:
            return {
                "type":        "text",
                "answer":      "No data available. Please upload a dataset.",
                "suggestions": ["Upload dataset"],
            }

        df = pd.DataFrame(data)

        # Auto-parse obvious date columns
        for col in df.columns:
            if any(k in col.lower() for k in ["date", "time", "month", "year"]):
                try:
                    df[col] = pd.to_datetime(df[col])
                except Exception:
                    pass

        numeric_cols       = df.select_dtypes(include="number").columns.tolist()
        all_cols           = df.columns.tolist()
        recommended_charts = ChartRecommender.recommend(df)
        suggestions        = _build_suggestions(df, recommended_charts, numeric_cols)

        # ── No numeric columns ───────────────────────────────────────────────
        if not numeric_cols:
            return {
                "type":        "text",
                "answer":      "No numeric columns found. Add at least one numeric column to enable analysis.",
                "suggestions": ["Show columns"],
            }

        # ── Schema / column listing ──────────────────────────────────────────
        if any(w in question for w in ["column", "columns", "fields", "schema"]):
            return {
                "type":         "columns",
                "answer":       f"Your dataset has {len(all_cols)} columns and {len(df)} rows.",
                "columns":      all_cols,
                "column_types": {col: str(df[col].dtype) for col in all_cols},
                "suggestions":  suggestions,
            }

        # ── Full profile / describe ──────────────────────────────────────────
        if any(w in question for w in ["profile", "describe", "overview", "summary stat", "stats"]):
            profile = _profile_df(df)
            return {
                "type":        "profile",
                "answer":      f"Dataset: {profile['row_count']} rows × {profile['col_count']} cols. Numeric: {', '.join(numeric_cols)}.",
                "profile":     profile,
                "suggestions": suggestions,
            }

        # ── Correlations ─────────────────────────────────────────────────────
        if any(w in question for w in ["correlat", "relationship", "relate"]):
            corr = _correlations(df)
            if not corr:
                return {
                    "type":        "text",
                    "answer":      "Need at least 2 numeric columns to compute correlations.",
                    "suggestions": suggestions,
                }
            top    = corr["top_pairs"][0] if corr["top_pairs"] else None
            answer = (
                f"Strongest correlation: {top['col_a']} ↔ {top['col_b']} (r = {top['r']})."
                if top else "No strong correlations found."
            )
            return {
                "type":         "correlations",
                "answer":       answer,
                "correlations": corr,
                "suggestions":  suggestions,
            }

        # ── Outliers ─────────────────────────────────────────────────────────
        if any(w in question for w in ["outlier", "anomal", "unusual"]):
            col    = _target_numeric_col(question, numeric_cols)
            result = _outliers(df, col)
            return {
                "type":             "outliers",
                "column":           col,
                "answer":           f"Found {result['outlier_count']} outliers ({result['outlier_pct']}%) in '{col}' (IQR fence: {result['lower_fence']} – {result['upper_fence']}).",
                "outlier_analysis": result,
                "suggestions":      suggestions,
            }

        # ── KPI / total / sum / count ─────────────────────────────────────────
        if any(w in question for w in ["kpi", "total", "sum", "count", "how many", "how much"]):
            col = _target_numeric_col(question, numeric_cols)
            return {
                "type":   "action",
                "action": "add_kpi",
                "metric": col,
                "answer": (
                    f"'{col}': total = {round(float(df[col].sum()), 2):,}, "
                    f"avg = {round(float(df[col].mean()), 2):,}, "
                    f"max = {round(float(df[col].max()), 2):,}, "
                    f"min = {round(float(df[col].min()), 2):,}."
                ),
                "kpi": {
                    "column": col,
                    "sum":    round(float(df[col].sum()),    4),
                    "mean":   round(float(df[col].mean()),   4),
                    "max":    round(float(df[col].max()),    4),
                    "min":    round(float(df[col].min()),    4),
                    "count":  int(df[col].count()),
                },
                "suggestions": suggestions,
            }

        # ── Trend / growth / over time ────────────────────────────────────────
        if any(w in question for w in ["trend", "over time", "growth", "performance", "progress", "summary", "summarize"]):
            date_col   = _find_date_col(df, date_hint)
            metric_col = _target_numeric_col(question, numeric_cols)

            if date_col:
                t         = _trend(df, date_col, metric_col)
                direction = "↑ upward" if t["overall_change"] > 0 else "↓ downward"
                return {
                    "type":   "trend",
                    "answer": (
                        f"'{metric_col}' shows a {direction} trend over {t['periods']} periods "
                        f"(net change: {t['overall_change']:+,.2f}, {t['overall_pct']:+.1f}%)."
                    ),
                    "trend": t,
                    "suggested_chart": {
                        "type":  "line_chart",
                        "x":     date_col,
                        "y":     metric_col,
                        "label": f"{metric_col} over {date_col}",
                    },
                    "suggestions": suggestions,
                }

            # No date column — fall back to stats summary
            return {
                "type":   "text",
                "answer": (
                    f"No date/time column found. '{metric_col}' — "
                    f"avg: {round(float(df[metric_col].mean()), 2)}, "
                    f"max: {round(float(df[metric_col].max()), 2)}, "
                    f"min: {round(float(df[metric_col].min()), 2)}."
                ),
                "suggestions": suggestions,
            }

        # ── Top / bottom N ranking ────────────────────────────────────────────
        if any(w in question for w in ["top", "bottom", "highest", "lowest", "best", "worst", "rank"]):
            numbers   = re.findall(r"\b(\d+)\b", question)
            n         = int(numbers[0]) if numbers else 5
            col       = _target_numeric_col(question, numeric_cols)
            ascending = any(w in question for w in ["bottom", "lowest", "worst"])
            ranked    = df.nsmallest(n, col) if ascending else df.nlargest(n, col)
            direction = "bottom" if ascending else "top"
            return {
                "type":   "ranking",
                "answer": f"{direction.capitalize()} {n} rows by '{col}'.",
                "ranking": {
                    "direction": direction,
                    "n":         n,
                    "column":    col,
                    "rows":      ranked.to_dict(orient="records"),
                },
                "suggestions": suggestions,
            }

        # ── Specific chart type ───────────────────────────────────────────────
        for keyword, chart_type in _CHART_KEYWORD_MAP.items():
            if keyword in question:
                chart = next(
                    (c for c in recommended_charts if c["type"] == chart_type),
                    None,
                )
                if chart:
                    return {
                        "type":   "action",
                        "action": "add_chart",
                        "chart":  chart,
                        "answer": f"Added {chart_type.replace('_', ' ')} — {chart.get('label', '')}.",
                        "suggestions": suggestions,
                    }

        # ── Generic chart / visualize request ────────────────────────────────
        if any(w in question for w in ["chart", "visualize", "plot", "show", "graph"]):
            if recommended_charts:
                best = recommended_charts[0]
                return {
                    "type":   "action",
                    "action": "add_chart",
                    "chart":  best,
                    "answer": f"Added {best['type'].replace('_', ' ')} — {best.get('label', '')}.",
                    "suggestions": suggestions,
                }

        # ── Default fallback with quick stats ─────────────────────────────────
        return {
            "type":   "text",
            "answer": (
                f"Dataset loaded: {len(df)} rows, {len(all_cols)} columns ({len(numeric_cols)} numeric). "
                "Try: 'profile data', 'show correlations', 'trend', 'top 10', 'outliers in <column>', or name a specific column."
            ),
            "quick_stats": {
                col: {
                    "sum":  round(float(df[col].sum()),  4),
                    "mean": round(float(df[col].mean()), 4),
                }
                for col in numeric_cols[:4]
            },
            "suggestions": suggestions,
        }

    except Exception as e:
        print("AI ERROR:", str(e))
        traceback.print_exc()
        return {
            "type":        "error",
            "answer":      f"Error analyzing data: {str(e)}",
            "suggestions": [],
        }


@app.post("/api/admin/promote")
def promote_user(user_id: int, admin_user_id: int):
    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        cursor.execute("SELECT role FROM users WHERE user_id = %s", (admin_user_id,))
        row = cursor.fetchone()

        if not row or row[0] != "superadmin":
            raise HTTPException(status_code=403, detail="Forbidden")

        cursor.execute(
            "UPDATE users SET role = 'admin' WHERE user_id = %s", (user_id,)
        )
        conn.commit()
        return {"message": "User promoted to admin"}

    except Exception as e:
        conn.rollback()
        raise HTTPException(status_code=500, detail=str(e))

    finally:
        cursor.close()
        conn.close()
