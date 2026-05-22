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
            (user_id, dataset_id, title, layout_config, created_at)
            VALUES (%s, %s, %s, %s, %s)
            RETURNING dashboard_id
            """,
            (
                user_id,
                dataset_id,
                project_name,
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
            SELECT dashboard_id, title, created_at, layout_config, user_id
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
                "created_at": row[2].isoformat(),
                "layout_config": layout,
                "user_id": row[4],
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
                SELECT title, layout_config FROM dashboards
                WHERE dashboard_id = %s AND user_id = %s
                """,
                (dashboard_id, user_id),
            )
        else:
            cursor.execute(
                "SELECT title, layout_config FROM dashboards WHERE dashboard_id = %s",
                (dashboard_id,),
            )

        row = cursor.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Dashboard not found")

        title, layout = row
        if isinstance(layout, str):
            layout = json.loads(layout)

        return {"dashboard_id": dashboard_id, "title": title, "dashboard": layout}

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
        # Get linked dataset + uploaded file
        cursor.execute(
            """
            SELECT d.dataset_id, ds.file_path
            FROM dashboards d
            LEFT JOIN datasets ds
                ON d.dataset_id = ds.dataset_id
            WHERE d.dashboard_id = %s
              AND d.user_id = %s
            """,
            (dashboard_id, user_id),
        )

        row = cursor.fetchone()

        if not row:
            raise HTTPException(
                status_code=404,
                detail="Dashboard not found"
            )

        dataset_id, file_path = row

        # 1) Delete dashboard first
        cursor.execute(
            """
            DELETE FROM dashboards
            WHERE dashboard_id = %s
              AND user_id = %s
            """,
            (dashboard_id, user_id),
        )

        # 2) Delete dataset
        # PostgreSQL auto deletes dataset_columns (CASCADE)
        if dataset_id:
            cursor.execute(
                """
                DELETE FROM datasets
                WHERE dataset_id = %s
                """,
                (dataset_id,),
            )

        # 3) Delete uploaded Excel file
        if file_path and os.path.exists(file_path):
            try:
                os.remove(file_path)
            except Exception as e:
                print(f"FILE DELETE ERROR: {e}")

        conn.commit()

        return {
            "message": "Dashboard, dataset, columns and file deleted successfully"
        }

    except Exception as e:
        conn.rollback()
        print("DELETE ERROR:", str(e))
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))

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
    "bar": "bar_chart",
    "line": "line_chart",
    "pie": "pie_chart",
    "scatter": "scatter_chart",
    "area": "area_chart",
    "stacked": "stacked_bar_chart",
}


@app.post("/ai-query")
async def ai_query(payload: dict):
    try:
        question = payload.get("question", "").lower()
        dashboard = payload.get("dashboard", {})
        data = dashboard.get("data", [])

        if not data:
            return {
                "type": "text",
                "answer": "No data available. Please upload a dataset."
            }

        df = pd.DataFrame(data)

        numeric_cols = df.select_dtypes(include="number").columns.tolist()

        if not numeric_cols:
            return {
                "type": "text",
                "answer": "No numeric columns found for charting."
            }

        recommended_charts = ChartRecommender.recommend(df)

        # =========================
        # COLUMN LISTING
        # =========================
        if "column" in question:
            return {
                "type": "text",
                "answer": f"Columns: {list(df.columns)}"
            }

        # =========================
        # KPI REQUESTS
        # =========================
        if any(word in question for word in ["kpi", "total", "sum", "count"]):
            metric = numeric_cols[0]

            return {
                "type": "action",
                "action": "add_kpi",
                "metric": metric,
                "answer": f"Total {metric} is {round(df[metric].sum(), 2)}"
            }

        # =========================
        # SPECIFIC CHART REQUESTS
        # =========================
        

        for keyword, chart_type in _CHART_KEYWORD_MAP.items():
            if keyword in question:
                chart = next(
                    (c for c in recommended_charts if c["type"] == chart_type),
                    None
                )

                if chart:
                    return {
                        "type": "action",
                        "action": "add_chart",
                        "chart": chart,
                        "answer": f"Added {chart_type.replace('_', ' ')}."
                    }

        # =========================
        # GENERIC CHART REQUEST
        # =========================
        if any(word in question for word in ["chart", "visualize", "plot", "show"]):
            if recommended_charts:
                return {
                    "type": "action",
                    "action": "add_chart",
                    "chart": recommended_charts[0],
                    "answer": f"Added recommended {recommended_charts[0]['type'].replace('_', ' ')}."
                }

        # =========================
        # DEFAULT FALLBACK
        # =========================
        return {
            "type": "text",
            "answer": (
                "I can help with charts, KPIs, trends, correlations, and distributions. "
                "Try asking: 'show bar chart', 'add pie chart', 'scatter plot', or 'total revenue'."
            )
        }

    except Exception as e:
        print("AI ERROR:", str(e))
        traceback.print_exc()

        return {
            "type": "text",
            "answer": "Error analyzing data."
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
