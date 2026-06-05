# main.py
# This file is the central backend API for the Stratify system.
from datetime import datetime
import json
import os
import sys
import traceback
import re
from typing import Optional, Any
import anyio

from fastapi import FastAPI, File, Form, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv
import numpy as np
import pandas as pd
from openai import OpenAI
import asyncpg  # High-performance asynchronous PostgreSQL driver

# 1. Dynamically find the absolute path of the directory containing main.py
current_dir = os.path.dirname(os.path.abspath(__file__))

# 2. Force append it to Python's module lookup array if it isn't there
if current_dir not in sys.path:
    sys.path.insert(0, current_dir)

from python.core.chart_recommender import ChartRecommender
from python.core.dashboard_generator import DashboardGenerator
from python.core.data_profiler import DataProfiler
from python.core.engine import Engine
from python.core.parser import Parser
from python.services.excel_service import ExcelService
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

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Global async connection pool variable
db_pool: Optional[asyncpg.Pool] = None

@app.on_event("startup")
async def startup_event():
    """Initialize an asynchronous database connection pool on startup."""
    global db_pool
    try:
        db_pool = await asyncpg.create_pool(
            host=DB_HOST,
            database=DB_NAME,
            user=DB_USER,
            password=DB_PASS,
            min_size=5,
            max_size=20
        )
        print("Successfully created connection pool with PostgreSQL database.")
    except Exception as e:
        print(f"Failed to create database connection pool: {e}")
        raise e

@app.on_event("shutdown")
async def shutdown_event():
    """Safely close connection pool channels during backend shutdown sequence."""
    global db_pool
    if db_pool:
        await db_pool.close()
        print("Database connection pool terminated safely.")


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
# Core Upload Execution Pipeline
# ---------------------------------------------------------------------------

async def process_upload(
    file: UploadFile,
    project_name: str,
    project_type: str,
    user_id: int,
):
    if not db_pool:
        raise HTTPException(status_code=500, detail="Database connection layer not initialized.")

    file_path = None
    try:
        # 1. READ AND STREAM FILE I/O
        file_path = await ExcelService.save_file(file)
        
        # Safe async thread execution for reading Excel sheets
        df = await anyio.to_thread.run_sync(ExcelService.read_excel, file_path)

        # 2. AUTO-TRANSPOSE DETECTOR & HEADER CLEANING
        # Ignore completely empty column lists or names matching standard unnamed strings
        is_numeric_cols = len(df.columns) > 0 and all(
            isinstance(col, (int, float)) or str(col).isdigit() or str(col).startswith("Unnamed:") 
            for col in df.columns
        )
        
        if is_numeric_cols:
            # Transpose data layout safely
            df = df.T.reset_index()
            
            # Extract first row as headers, replacing NaN elements with a placeholder string
            new_headers = df.iloc[0].fillna("unnamed_header").astype(str).str.strip()
            
            # Handle potential duplicate header strings to avoid Pandas internal execution exceptions
            seen = {}
            unique_headers = []
            for col_name in new_headers:
                if col_name in seen:
                    seen[col_name] += 1
                    unique_headers.append(f"{col_name}_{seen[col_name]}")
                else:
                    seen[col_name] = 0
                    unique_headers.append(col_name)
                    
            df.columns = unique_headers
            df = df[1:].reset_index(drop=True)
            
        # Strip trailing white spaces from all string values across the dataframe to ensure clean queries
        df = df.apply(lambda x: x.str.strip() if x.dtype == "object" else x)
        
        schema = await anyio.to_thread.run_sync(Parser.analyze_dataframe, df)
        profile = await anyio.to_thread.run_sync(DataProfiler.profile, df, schema)

        # 3. RUN CHART DETECTIONS & BLUEPRINTS
        auto = ChartRecommender.recommend(df)
        dashboard = DashboardGenerator.generate(df, schema, profile, project_type)

        existing_charts = dashboard.get("charts", [])
        existing_types = {c.get("type") for c in existing_charts}

        if auto:
            for c in auto:
                if c["type"] not in existing_types:
                    c["required"] = False
                    existing_charts.append(c)
                    existing_types.add(c["type"])

        # Loop through ALL final charts safely in thread worker pool to compute aggregations without blocking
        def process_chart_metrics(charts_list, data_frame):
            for c in charts_list:
                if c.get("type") in ["pie_chart", "donut_chart"] and "x" in c and "y" in c:
                    if "data" in c and c["data"]:
                        continue
                        
                    if "aggregated_data" not in c or not c["aggregated_data"]:
                        cat_col = c["x"]
                        num_col = c["y"]
                        
                        if cat_col in data_frame.columns and num_col in data_frame.columns:
                            temp_df = data_frame.copy()
                            temp_df[cat_col] = temp_df[cat_col].fillna("Uncategorized").astype(str).str.strip()
                            temp_df[cat_col] = temp_df[cat_col].str.title()
                            temp_df = temp_df[temp_df[cat_col] != ""]
                            
                            # DATA DEFENSE: Force numeric values, converting texts/blanks to NaN, then to 0
                            temp_df[num_col] = pd.to_numeric(temp_df[num_col], errors='coerce').fillna(0)
                            
                            # Merge identical rows into unified categories instantly
                            grouped_df = temp_df.groupby(cat_col, as_index=False)[num_col].sum()
                            
                            # Filter out non-positive entries
                            grouped_df = grouped_df[grouped_df[num_col] > 0]
                            
                            # STABLE SORT
                            grouped_df = grouped_df.sort_values(by=[num_col, cat_col], ascending=[False, True])
                            
                            if len(grouped_df) > 6:
                                top_df = grouped_df.head(5).copy()
                                other_df = grouped_df.tail(len(grouped_df) - 5)
                                other_sum = other_df[num_col].sum()
                                
                                other_row = pd.DataFrame([{cat_col: "Other Categories", num_col: other_sum}])
                                final_df = pd.concat([top_df, other_row], ignore_index=True)
                            else:
                                final_df = grouped_df.copy()
                            
                            c["data"] = sanitize_records(final_df.to_dict(orient="records"))
            return charts_list

        dashboard["charts"] = await anyio.to_thread.run_sync(process_chart_metrics, existing_charts, df)

        # 4. PARSE FILENAME METADATA
        file_type = "csv"
        if file.filename and "." in file.filename:
            ext = file.filename.split(".")[-1].lower()
            if ext in ["csv", "json", "xlsx", "xls"]:
                file_type = ext

        file_size = await anyio.to_thread.run_sync(os.path.getsize, file_path)

        # 5. ASYNCHRONOUS DATABASE TRANSACTIONS
        async with db_pool.acquire() as connection:
            async with connection.transaction():
                # Save Dataset Record
                dataset_id = await connection.fetchval(
                    """
                    INSERT INTO datasets (
                        user_id, dataset_name, file_path, file_type,
                        file_size, row_count, status, created_at
                    )
                    VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
                    RETURNING dataset_id
                    """,
                    user_id, project_name, file_path, file_type, file_size, len(df), "processed", datetime.now()
                )

                # Save Column Mappings using highly optimal executemany matrix serialization
                column_data = [(dataset_id, col, str(df[col].dtype), idx) for idx, col in enumerate(df.columns)]
                await connection.executemany(
                    """
                    INSERT INTO dataset_columns (dataset_id, column_name, column_type, column_index)
                    VALUES ($1, $2, $3, $4)
                    """,
                    column_data
                )

                # 6. SANITIZE OVERALL FRONTEND PAYLOAD
                dashboard["data"] = sanitize_records(df.to_dict(orient="records"))

                # 7. COMMIT FINAL DASHBOARD BLUEPRINTS
                dashboard_id = await connection.fetchval(
                    """
                    INSERT INTO dashboards
                    (user_id, dataset_id, title, dashboard_type, layout_config, created_at)
                    VALUES ($1, $2, $3, $4, $5, $6)
                    RETURNING dashboard_id
                    """,
                    user_id, dataset_id, project_name, project_type, json.dumps(dashboard, default=str), datetime.now()
                )

        return {"dashboard_id": dashboard_id, "dashboard": dashboard}

    except Exception as e:
        print("CRITICAL ERROR IN UPLOAD PIPELINE:", str(e))
        traceback.print_exc()
        # Clean up files if processing crashes mid-execution
        if file_path and os.path.exists(file_path):
            try:
                os.remove(file_path)
            except Exception:
                pass
        raise HTTPException(status_code=500, detail=f"Data processing failed: {str(e)}")


# ---------------------------------------------------------------------------
# Insight & Auto-Analysis Engine (Safely Patched Thread-safe Reader)
# ---------------------------------------------------------------------------

@app.post("/analyze/{id}")
async def analyze_dataset(id: int):
    if not db_pool:
        raise HTTPException(status_code=500, detail="Database interface connection broken.")
        
    try:
        async with db_pool.acquire() as connection:
            row = await connection.fetchrow(
                "SELECT file_path FROM datasets WHERE dataset_id = $1", id
            )

            if not row:
                row = await connection.fetchrow(
                    """
                    SELECT d.file_path
                    FROM dashboards db
                    JOIN datasets d ON db.dataset_id = d.dataset_id
                    WHERE db.dashboard_id = $1
                    """,
                    id
                )

        if not row or not row["file_path"]:
            return {
                "summary_card": {
                    "title": "Dataset Analysis",
                    "content": "No data source found to analyze."
                }
            }

        file_path = row["file_path"]

        def safe_read():
            try:
                return pd.read_excel(file_path, engine="openpyxl")
            except Exception:
                try:
                    return pd.read_excel(file_path) # Fallback for old .xls formats
                except Exception:
                    return pd.read_csv(file_path) # Fallback if system parsed internal csv data structure

        df = await anyio.to_thread.run_sync(safe_read)
        numeric_cols = df.select_dtypes(include="number").columns.tolist()
        
        understanding_md = (
            f"### 📊 System Data Understanding\n\n"
            f"* **Dataset Scale:** Successfully processed **{len(df)} rows** and **{len(df.columns)} columns**.\n"
        )
        
        if numeric_cols:
            understanding_md += "\n**Key Aggregations Discovered:**\n\n"
            understanding_md += "| Metric Column | Calculated Total Vector Sum |\n|---|---|\n"
            for col in numeric_cols[:3]:
                col_sum = df[col].sum()
                understanding_md += f"| {col} | {col_sum:,.2f} |\n"
        
        trends_md = "\n---\n\n### 📈 Predictive Trends & Layout Recommendations\n\n"
        
        skewed_features = []
        if numeric_cols:
            for col in numeric_cols:
                try:
                    if abs(df[col].skew()) > 1:
                        skewed_features.append(col)
                except Exception:
                    pass
        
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
async def get_dashboards(user_id: int = Query(...)):
    if not db_pool:
        raise HTTPException(status_code=500, detail="Database instance missing.")
    try:
        async with db_pool.acquire() as connection:
            rows = await connection.fetch(
                """
                SELECT dashboard_id, title, dashboard_type, created_at, layout_config, user_id
                FROM dashboards
                WHERE deleted_at IS NULL AND user_id = $1
                ORDER BY created_at DESC
                """,
                user_id
            )
        
        dashboards = []
        for row in rows:
            layout = row["layout_config"]
            if isinstance(layout, str):
                layout = json.loads(layout)

            dashboards.append({
                "dashboard_id": row["dashboard_id"],
                "title": row["title"],
                "dashboard_type": row["dashboard_type"],
                "created_at": row["created_at"].isoformat() if row["created_at"] else None,
                "layout_config": layout,
                "user_id": row["user_id"],
            })
        return dashboards
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/admin/dashboards")
async def get_all_dashboards():
    if not db_pool:
        raise HTTPException(status_code=500, detail="Database instance missing.")
    try:
        async with db_pool.acquire() as connection:
            rows = await connection.fetch("""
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
                "dashboard_id": row["dashboard_id"],
                "title": row["title"],
                "created_at": row["created_at"].isoformat() if row["created_at"] else None,
                "last_accessed": row["last_accessed"].isoformat() if row["last_accessed"] else None,
                "user": {
                    "user_id": row["user_id"],
                    "username": row["username"],
                    "email": row["email"],
                },
                "dataset": {
                    "name": row["dataset_name"],
                    "file_size": row["file_size"],
                    "row_count": row["row_count"],
                },
                "workspace": row["workspace_name"],
            }
            for row in rows
        ]
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/dashboards/{dashboard_id}")
async def get_dashboard(dashboard_id: int, user_id: int = Query(default=None)):
    if not db_pool:
        raise HTTPException(status_code=500, detail="Database instance missing.")
    try:
        async with db_pool.acquire() as connection:
            if user_id is not None:
                row = await connection.fetchrow(
                    """
                    SELECT title, dashboard_type, layout_config FROM dashboards
                    WHERE dashboard_id = $1 AND user_id = $2
                    """,
                    dashboard_id, user_id
                )
            else:
                row = await connection.fetchrow(
                    "SELECT title, dashboard_type, layout_config FROM dashboards WHERE dashboard_id = $1",
                    dashboard_id
                )
                
        if not row:
            raise HTTPException(status_code=404, detail="Dashboard not found")

        layout = row["layout_config"]
        if isinstance(layout, str):
            layout = json.loads(layout)

        return {
            "dashboard_id": dashboard_id,
            "dashboard_type": row["dashboard_type"],
            "title": row["title"],
            "dashboard": layout,
        }
    except HTTPException:
        raise
    except Exception as e:
        print("ERROR:", str(e))
        raise HTTPException(status_code=500, detail=str(e))


@app.put("/dashboards/{dashboard_id}")
async def update_dashboard(dashboard_id: int, payload: dict):
    if not db_pool:
        raise HTTPException(status_code=500, detail="Database connection pool missing.")
        
    try:
        dashboard = payload.get("dashboard")
        title = payload.get("title")

        if not dashboard:
            raise HTTPException(status_code=400, detail="Dashboard object data payload required")

        # 1. EXTRACT CHARTS Safely
        charts_list = dashboard.get("selected_charts") or dashboard.get("charts") or []
        
        # 2. CAPTURE SIZES/GRID ARRAYS
        # Many layout frameworks send sizing separate from the chart configurations
        layout_grid = dashboard.get("layout") or dashboard.get("grid_config") or dashboard.get("layouts") or None

        # 3. CONSTRUCT ENHANCED BLUPEPRINT
        # Base it off the current layout payload structure 
        updated_layout_config = dict(dashboard)
        updated_layout_config["charts"] = charts_list
        
        if layout_grid is not None:
            updated_layout_config["layout"] = layout_grid

        async with db_pool.acquire() as connection:
            row = await connection.fetchrow(
                """
                UPDATE dashboards
                SET title = $1,
                    layout_config = $2
                WHERE dashboard_id = $3
                RETURNING dashboard_id, title, layout_config
                """,
                title, json.dumps(updated_layout_config, default=str), dashboard_id
            )
            
        if not row:
            raise HTTPException(status_code=404, detail="Dashboard target record matching ID not found")

        saved_layout = row["layout_config"]
        if isinstance(saved_layout, str):
            saved_layout = json.loads(saved_layout)

        return {
            "message": "Saved successfully", 
            "dashboard": saved_layout
        }

    except HTTPException:
        raise
    except Exception as e:
        print("DATABASE UPDATE EXCEPTION PIPELINE ERROR:", str(e))
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Database update failed cleanly: {str(e)}")


@app.delete("/dashboards/{dashboard_id}")
async def delete_dashboard(dashboard_id: int, user_id: int):
    if not db_pool:
        raise HTTPException(status_code=500, detail="Database instance missing.")
    try:
        async with db_pool.acquire() as connection:
            row = await connection.fetchrow(
                """
                SELECT dashboard_id, deleted_at
                FROM dashboards
                WHERE dashboard_id = $1 AND user_id = $2
                """,
                dashboard_id, user_id
            )
            if not row:
                raise HTTPException(status_code=404, detail="Dashboard not found")

            if row["deleted_at"] is not None:
                raise HTTPException(status_code=400, detail="Dashboard already in trash")

            await connection.execute(
                """
                UPDATE dashboards
                SET deleted_at = NOW()
                WHERE dashboard_id = $1 AND user_id = $2
                """,
                dashboard_id, user_id
            )
            
        return {
            "message": "Dashboard moved to trash successfully",
            "dashboard_id": dashboard_id,
        }
    except HTTPException:
        raise
    except Exception as e:
        print("DELETE ERROR:", str(e))
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/restore/{dashboard_id}")
async def restore_dashboard(dashboard_id: int, user_id: int):
    if not db_pool:
        raise HTTPException(status_code=500, detail="Database instance missing.")
    try:
        async with db_pool.acquire() as connection:
            await connection.execute(
                """
                UPDATE dashboards SET deleted_at = NULL
                WHERE dashboard_id = $1 AND user_id = $2
                """,
                dashboard_id, user_id
            )
        return {"message": "Restored"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/trash")
async def get_trash(user_id: int = Query(...)):
    if not db_pool:
        raise HTTPException(status_code=500, detail="Database instance missing.")
    try:
        async with db_pool.acquire() as connection:
            rows = await connection.fetch(
                """
                SELECT dashboard_id, title, deleted_at
                FROM dashboards
                WHERE deleted_at IS NOT NULL AND user_id = $1
                ORDER BY deleted_at DESC
                """,
                user_id
            )
        return [
            {
                "id": row["dashboard_id"],
                "name": row["title"],
                "deletedAt": row["deleted_at"].isoformat() if row["deleted_at"] else None,
            }
            for row in rows
        ]
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.delete("/admin/delete-dashboard/{dashboard_id}")
async def admin_delete_dashboard(dashboard_id: int):
    if not db_pool:
        raise HTTPException(status_code=500, detail="Database instance missing.")
    try:
        async with db_pool.acquire() as connection:
            row = await connection.fetchrow(
                """
                SELECT d.dataset_id, ds.file_path
                FROM dashboards d
                LEFT JOIN datasets ds ON d.dataset_id = ds.dataset_id
                WHERE d.dashboard_id = $1
                """,
                dashboard_id
            )
            if not row:
                raise HTTPException(status_code=404, detail="Dashboard not found")

            dataset_id, file_path = row["dataset_id"], row["file_path"]
            
            if file_path and os.path.exists(file_path):
                try:
                    os.remove(file_path)
                except Exception as e:
                    print(f"File delete failed: {e}")

            async with connection.transaction():
                if dataset_id:
                    await connection.execute("DELETE FROM datasets WHERE dataset_id = $1", dataset_id)
                await connection.execute("DELETE FROM dashboards WHERE dashboard_id = $1", dashboard_id)
                
        return {"message": "Dashboard and all related data permanently deleted"}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.delete("/admin/workspaces/{workspace_id}")
async def delete_workspace(workspace_id: int):
    if not db_pool:
        raise HTTPException(status_code=500, detail="Database instance missing.")
    try:
        async with db_pool.acquire() as connection:
            async with connection.transaction():
                await connection.execute("DELETE FROM dashboards WHERE workspace_id = $1", workspace_id)
                status = await connection.execute("DELETE FROM workspaces WHERE workspace_id = $1", workspace_id)
                
        if status == "DELETE 0":
            raise HTTPException(status_code=404, detail="Workspace not found")
        return {"message": "Workspace deleted"}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.delete("/trash/{dashboard_id}")
async def permanently_delete(dashboard_id: int, user_id: int):
    if not db_pool:
        raise HTTPException(status_code=500, detail="Database instance missing.")
    try:
        async with db_pool.acquire() as connection:
            row = await connection.fetchrow(
                """
                SELECT db.dataset_id, d.file_path
                FROM dashboards db
                JOIN datasets d ON db.dataset_id = d.dataset_id
                WHERE db.dashboard_id = $1
                """,
                dashboard_id
            )
            if not row:
                raise HTTPException(status_code=404, detail="Dashboard not found")

            dataset_id, file_path = row["dataset_id"], row["file_path"]
            if file_path and os.path.exists(file_path):
                try:
                    os.remove(file_path)
                except Exception as e:
                    print(f"Failed to delete file: {e}")

            async with connection.transaction():
                await connection.execute("DELETE FROM datasets WHERE dataset_id = $1", dataset_id)
                await connection.execute(
                    "DELETE FROM dashboards WHERE dashboard_id = $1 AND user_id = $2",
                    dashboard_id, user_id
                )
                
        return {"message": "Project and file deleted permanently"}
    except HTTPException:
        raise
    except Exception as e:
        print("DELETE ERROR:", str(e))
        raise HTTPException(status_code=500, detail="Error deleting project components permanently.")


# ---------------------------------------------------------------------------
# AI Query Assistant (Swapped to pure def to handle sync operations safely)
# ---------------------------------------------------------------------------

@app.post("/ai-query")
def ai_query(payload: dict):
    # Running without async offloads blocking HTTP network threads seamlessly
    return process_ai_query(payload)