# main.py
# This file is the central backend API for the Stratify system.
from datetime import datetime
import json
import os
import sys
import traceback
import re
from typing import Optional
import anyio

# Continue with your other third-party imports...
from fastapi import FastAPI, File, Form, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv
import numpy as np
import pandas as pd
from openai import OpenAI
import psycopg2

from python.core.chart_recommender import ChartRecommender
from python.core.dashboard_generator import DashboardGenerator
from python.core.data_profiler import DataProfiler
from python.core.engine import Engine
from python.core.parser import Parser
from python.services.excel_service import ExcelService

# (Make sure to remove the old patch code you had down around lines 30-40!)


# 1. Dynamically find the absolute path of the directory containing main.py
current_dir = os.path.dirname(os.path.abspath(__file__))

# 2. Force append it to Python's module lookup array if it isn't there
if current_dir not in sys.path:
    sys.path.insert(0, current_dir)

# Now, your existing import will execute without any hitches:
from python.core.ai_chat import process_ai_query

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

# SINGLE, GLOBAL INSTANCE DEFINED HERE
app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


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


# ---------------------------------------------------------------------------
# Gives Information To Charts
# ---------------------------------------------------------------------------

async def process_upload(
    file: UploadFile,
    project_name: str,
    project_type: str,
    user_id: int,
):
    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        # 1. READ AND STREAM FILE I/O
        file_path = await ExcelService.save_file(file)
        df = await anyio.to_thread.run_sync(ExcelService.read_excel, file_path)

        # 2. AUTO-TRANSPOSE DETECTOR
        if len(df.columns) > 0 and all(isinstance(col, (int, float)) or str(col).isdigit() for col in df.columns):
            df = df.T.reset_index()
            df.columns = df.iloc[0]
            df = df[1:].reset_index(drop=True)

        df = await anyio.to_thread.run_sync(clean_dataframe, df)
        schema = await anyio.to_thread.run_sync(Parser.analyze_dataframe, df)
        profile = await anyio.to_thread.run_sync(DataProfiler.profile, df, schema)

        # 3. RUN CHART DETECTIONS & BLUEPRINTS
        auto = ChartRecommender.recommend(df)
        dashboard = DashboardGenerator.generate(df, schema, profile, project_type)

        existing_charts = dashboard.get("charts", [])
        existing_types = {c.get("type") for c in existing_charts}

        # Merge new auto-recommended charts if they don't exist yet
        if auto:
            for c in auto:
                if c["type"] not in existing_types:
                    c["required"] = False
                    existing_charts.append(c)
                    existing_types.add(c["type"])

        # 🔥 CRITICAL FIX: Loop through ALL final charts safely to calculate metrics
        for c in existing_charts:
            if c.get("type") in ["pie_chart", "donut_chart"] and "x" in c and "y" in c:
                # Only aggregate if the payload doesn't already have it computed
                if "aggregated_data" not in c or not c["aggregated_data"]:
                    cat_col = c["x"]
                    num_col = c["y"]
                    
                    if cat_col in df.columns and num_col in df.columns:
                        # Clean accidental string whitespaces
                        df[cat_col] = df[cat_col].astype(str).str.strip()
                        grouped_df = df.groupby(cat_col, as_index=False)[num_col].sum()
                        
                        # Filter out zero/negative matrix rows and sort descending
                        grouped_df = grouped_df[grouped_df[num_col] > 0]
                        grouped_df = grouped_df.sort_values(by=num_col, ascending=False)
                        
                        # Apply layout limits (Top 5 + Rollup)
                        if len(grouped_df) > 6:
                            top_df = grouped_df.head(5).copy()
                            other_df = grouped_df.tail(len(grouped_df) - 5)
                            other_sum = other_df[num_col].sum()
                            
                            other_row = pd.DataFrame([{cat_col: "Other Categories", num_col: other_sum}])
                            final_df = pd.concat([top_df, other_row], ignore_index=True)
                        else:
                            final_df = grouped_df
                            
                        c["aggregated_data"] = sanitize_records(final_df.to_dict(orient="records"))

        dashboard["charts"] = existing_charts

        # 4. PARSE FILENAME METADATA
        file_type = "csv"
        if file.filename and "." in file.filename:
            ext = file.filename.split(".")[-1].lower()
            if ext in ["csv", "json", "xlsx", "xls"]:
                file_type = ext

        file_size = await anyio.to_thread.run_sync(os.path.getsize, file_path)

        # 5. DATABASE TRANSACTIONS
        def save_to_db():
            cursor.execute(
                """
                INSERT INTO datasets (
                    user_id, dataset_name, file_path, file_type,
                    file_size, row_count, status, created_at
                )
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                RETURNING dataset_id
                """,
                (user_id, project_name, file_path, file_type, file_size, len(df), "processed", datetime.now()),
            )
            ds_id = cursor.fetchone()[0]

            column_data = [(ds_id, col, str(df[col].dtype), idx) for idx, col in enumerate(df.columns)]
            cursor.executemany(
                """
                INSERT INTO dataset_columns (dataset_id, column_name, column_type, column_index)
                VALUES (%s, %s, %s, %s)
                """,
                column_data
            )
            return ds_id

        dataset_id = await anyio.to_thread.run_sync(save_to_db)

        # 6. SANITIZE OVERALL FRONTEND PAYLOAD
        dashboard["data"] = sanitize_records(df.to_dict(orient="records"))

        # 7. COMMIT FINAL DASHBOARD BLUEPRINTS
        def finalize_dashboard():
            cursor.execute(
                """
                INSERT INTO dashboards
                (user_id, dataset_id, title, dashboard_type, layout_config, created_at)
                VALUES (%s, %s, %s, %s, %s, %s)
                RETURNING dashboard_id
                """,
                (user_id, dataset_id, project_name, project_type, json.dumps(dashboard, default=str), datetime.now()),
            )
            db_id = cursor.fetchone()[0]
            conn.commit()
            return db_id

        dashboard_id = await anyio.to_thread.run_sync(finalize_dashboard)
        return {"dashboard_id": dashboard_id, "dashboard": dashboard}

    except Exception as e:
        try:
            conn.rollback()
        except Exception:
            pass
        print("CRITICAL ERROR IN UPLOAD PIPELINE:", str(e))
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Data processing failed: {str(e)}")

    finally:
        cursor.close()
        conn.close()


# ---------------------------------------------------------------------------
# Dashboard CRUD & Application Routes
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
    return await process_upload(file, project_name, "strategic", user_id)


@app.post("/upload-operational")
async def upload_operational(
    file: UploadFile = File(...),
    project_name: str = Form(...),
    user_id: int = Form(...),
):
    return await process_upload(file, project_name, "operational", user_id)


@app.post("/upload-analytical")
async def upload_analytical(
    file: UploadFile = File(...),
    project_name: str = Form(...),
    user_id: int = Form(...),
):
    return await process_upload(file, project_name, "analytical", user_id)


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
            layout = row[4]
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
            "dashboard": layout,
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
            (title, json.dumps(dashboard, default=str), dashboard_id),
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
        cursor.execute(
            """
            SELECT dashboard_id, deleted_at
            FROM dashboards
            WHERE dashboard_id = %s AND user_id = %s
            """,
            (dashboard_id, user_id),
        )
        row = cursor.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Dashboard not found")

        _, deleted_at = row
        if deleted_at is not None:
            raise HTTPException(
                status_code=400, detail="Dashboard already in trash"
            )

        cursor.execute(
            """
            UPDATE dashboards
            SET deleted_at = NOW()
            WHERE dashboard_id = %s AND user_id = %s
            """,
            (dashboard_id, user_id),
        )
        conn.commit()
        return {
            "message": "Dashboard moved to trash successfully",
            "dashboard_id": dashboard_id,
        }
    except HTTPException:
        raise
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
            cursor.execute(
                "DELETE FROM datasets WHERE dataset_id = %s", (dataset_id,)
            )

        cursor.execute(
            "DELETE FROM dashboards WHERE dashboard_id = %s", (dashboard_id,)
        )
        conn.commit()
        return {
            "message": "Dashboard and all related data permanently deleted"
        }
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
        cursor.execute(
            "DELETE FROM dashboards WHERE workspace_id = %s", (workspace_id,)
        )
        cursor.execute(
            "DELETE FROM workspaces WHERE workspace_id = %s", (workspace_id,)
        )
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
            SELECT db.dataset_id, d.file_path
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

        cursor.execute(
            "DELETE FROM datasets WHERE dataset_id = %s", (dataset_id,)
        )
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
# Insight & Auto-Analysis Engine
# ---------------------------------------------------------------------------

@app.post("/analyze/{id}")
async def analyze_dataset(id: int):
    conn = get_db_connection()
    cursor = conn.cursor()
    try:
        cursor.execute(
            "SELECT file_path FROM datasets WHERE dataset_id = %s", (id,)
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
                (id,),
            )
            row = cursor.fetchone()

        if not row:
            return {
                "summary_card": {
                    "title": "Dataset Analysis",
                    "content": "No data source found to analyze."
                }
            }

        df = pd.read_excel(row[0])
        numeric_cols = df.select_dtypes(include="number").columns.tolist()
        
        understanding_md = (
            f"### 📊 System Data Understanding\n\n"
            f"* **Dataset Scale:** Successfully processed **{len(df)} rows** and **{len(df.columns)} columns**.\n"
        )
        
        if numeric_cols:
            understanding_md += "\n**Key Aggregations Discovered:**\n\n"
            understanding_md += "| Metric Column | Calculated Total Vector Sum |\n|---|---|\n"
            for col in numeric_cols[:3]:
                understanding_md += f"| {col} | {df[col].sum():,.2f} |\n"
        
        trends_md = "\n---\n\n### 📈 Predictive Trends & Layout Recommendations\n\n"
        
        skewed_features = []
        if numeric_cols:
            for col in numeric_cols:
                if abs(df[col].skew()) > 1:
                    skewed_features.append(col)
        
        if skewed_features:
            trends_md += "**Distribution Trends Flagged:**\n"
            for col in skewed_features[:2]:
                trends_md += f"* ⚠️ `{col}` shows high statistical skewness. The system predicts potential reporting bias unless normalized.\n"
        else:
            trends_md += "* ✅ **Data Stability:** Values are evenly distributed with steady, predictable trend lines.\n"
            
        recommended_charts = ChartRecommender.recommend(df)
        if recommended_charts:
            trends_md += "\n**Predicted Optimal Visualization Layout:**\n"
            for chart in recommended_charts[:3]:
                chart_name = chart["type"].replace("_", " ").title()
                trends_md += f"* 💡 **{chart_name}** is highly predicted to reveal hidden correlations between your metrics.\n"

        full_markdown_content = understanding_md + trends_md

        return {
            "summary_card": {
                "title": "Dataset Intelligence Hub",
                "content": full_markdown_content
            }
        }

    except Exception as e:
        print("ANALYZE ERROR:", str(e))
        traceback.print_exc()
        return {
            "summary_card": {
                "title": "Analysis Error",
                "content": "An internal exception occurred while attempting to parse this matrix layer."
            }
        }
    finally:
        cursor.close()
        conn.close()


# ---------------------------------------------------------------------------
# AI Query Assistant
# ---------------------------------------------------------------------------

@app.post("/ai-query")
async def ai_query(payload: dict):
    # Call the outsourced processing module directly
    return process_ai_query(payload)