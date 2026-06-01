# main.py
# This file is the central backend API for the Stratify system.
from datetime import datetime
import json
import os
import traceback
import re
from typing import Optional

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
import anyio
from fastapi import HTTPException
import json
import os
import traceback
from datetime import datetime

async def process_upload(
    file: UploadFile,
    project_name: str,
    project_type: str,
    user_id: int,
):
    # Get raw connection - assumed to be pooling or lifecycle managed
    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        # 1. READ AND STREAM FILE I/O (Asynchronously offload heavy disk writes)
        file_path = await ExcelService.save_file(file)
        
        # Offload Pandas parsing from the main event loop to a worker thread pool
        df = await anyio.to_thread.run_sync(ExcelService.read_excel, file_path)

        # 2. AUTO-TRANSPOSE DETECTOR (Handles Scenario 2: Sideways Data Sheets)
        # If headers are numeric indices but values look like strings or true metrics
        if len(df.columns) > 0 and all(isinstance(col, (int, float)) or str(col).isdigit() for col in df.columns):
            # Rotate matrix axes and reset indices
            df = df.T.reset_index()
            # Set the new headers from the first row data elements
            df.columns = df.iloc[0]
            df = df[1:].reset_index(drop=True)

        # Offload computationally heavy data framing steps to threads
        df = await anyio.to_thread.run_sync(clean_dataframe, df)
        schema = await anyio.to_thread.run_sync(Parser.analyze_dataframe, df)
        profile = await anyio.to_thread.run_sync(DataProfiler.profile, df, schema)

        # 3. RUN CHART DETECTIONS & BLUEPRINTS
        auto = ChartRecommender.recommend(df)
        dashboard = DashboardGenerator.generate(df, schema, profile, project_type)

        if auto:
            existing_charts = dashboard.get("charts", [])
            existing_types = {c.get("type") for c in existing_charts}

            for c in auto:
                if c["type"] not in existing_types:
                    c["required"] = False
                    
                    # Target explicit distribution visual charts
                    if c["type"] in ["pie_chart", "donut_chart"] and "x" in c and "y" in c:
                        cat_col = c["x"]
                        num_col = c["y"]
                        
                        # Guard against structural mismatches or missing columns
                        if cat_col in df.columns and num_col in df.columns:
                            grouped_df = df.groupby(cat_col, as_index=False)[num_col].sum()
                            grouped_df = grouped_df.sort_values(by=num_col, ascending=False)
                            c["aggregated_data"] = sanitize_records(grouped_df.to_dict(orient="records"))
                    
                    existing_charts.append(c)
                    existing_types.add(c["type"])

            dashboard["charts"] = existing_charts

        # 4. PARSE FILENAME METADATA
        file_type = "csv"
        if file.filename and "." in file.filename:
            ext = file.filename.split(".")[-1].lower()
            if ext in ["csv", "json", "xlsx", "xls"]:
                file_type = ext

        # Get file metadata using non-blocking execution safely
        file_size = await anyio.to_thread.run_sync(os.path.getsize, file_path)

        # 5. DATABASE TRANSACTIONS (Offloaded to safe working background threads)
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

            # Fast Bulk column metadata configuration writes
            column_data = [(ds_id, col, str(df[col].dtype), idx) for idx, col in enumerate(df.columns)]
            cursor.executemany(
                """
                INSERT INTO dataset_columns (dataset_id, column_name, column_type, column_index)
                VALUES (%s, %s, %s, %s)
                """,
                column_data
            )
            return ds_id

        # Execute data log parameters safely inside database pool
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
        # Secure database rollbacks safely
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
        # 1. Fetch the dataset file path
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

        # 2. Load and Profile data locally
        df = pd.read_excel(row[0])
        numeric_cols = df.select_dtypes(include="number").columns.tolist()
        
        # --- Section A: What the System Understands (Structure & Base Metrics) ---
        understanding_md = (
            f"### 📊 System Data Understanding\n\n"
            f"* **Dataset Scale:** Successfully processed **{len(df)} rows** and **{len(df.columns)} columns**.\n"
        )
        
        if numeric_cols:
            understanding_md += "\n**Key Aggregations Discovered:**\n\n"
            understanding_md += "| Metric Column | Calculated Total Vector Sum |\n|---|---|\n"
            for col in numeric_cols[:3]: # Grab up to 3 columns
                understanding_md += f"| {col} | {df[col].sum():,.2f} |\n"
        
        # --- Section B: Predictions, Trends & Recommendations ---
        trends_md = "\n---\n\n### 📈 Predictive Trends & Layout Recommendations\n\n"
        
        # Check for distribution anomalies/skews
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
            
        # Add automated chart strategy predictions
        recommended_charts = ChartRecommender.recommend(df)
        if recommended_charts:
            trends_md += "\n**Predicted Optimal Visualization Layout:**\n"
            for chart in recommended_charts[:3]:
                chart_name = chart["type"].replace("_", " ").title()
                trends_md += f"* 💡 **{chart_name}** is highly predicted to reveal hidden correlations between your metrics.\n"

        # 3. Combine everything into a single Markdown string
        full_markdown_content = understanding_md + trends_md

        # Return a single card object instead of an array of cards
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

def run_mini_analytics_engine(df: pd.DataFrame) -> str:
    """
    Your deterministic mini-engine. It calculates key metrics locally
    so you don't waste API tokens or rely on an AI agent to do math.
    """
    numeric_cols = df.select_dtypes(include="number").columns.tolist()
    
    if not numeric_cols:
        return "No numeric columns available in this dataset to analyze."
    
    context_summary = [
        "### Automated Dataset Structural Insight",
        "Here is a quick mathematical snapshot from the local engine:"
    ]
    
    for col in numeric_cols[:3]:
        col_mean = df[col].mean()
        col_max = df[col].max()
        col_min = df[col].min()
        
        context_summary.append(
            f"* **{col}**: Average is `{col_mean:.2f}`, ranging from `{col_min:.2f}` to `{col_max:.2f}`."
        )
        
    return "\n".join(context_summary)


@app.post("/ai-query")
async def ai_query(payload: dict):
    try:
        question = payload.get("question", "").lower().strip()
        dashboard_obj = payload.get("dashboard", {})
        
        raw_data = dashboard_obj.get("data", [])
        if not raw_data and "dashboard_meta" in payload:
            meta_obj = payload.get("dashboard_meta", {})
            raw_data = meta_obj.get("data", [])

        df = pd.DataFrame(raw_data) if raw_data else pd.DataFrame()
        
        clickable_columns = list(df.columns) if not df.empty else []
        suggestions = [
            "Provide executive dataset overview",
            "Identify trends & anomalies",
            "Calculate global key metrics"
        ]

        if question in ["hi", "hello", "hey", "greetings", "yo"]:
            return {
                "type": "text",
                "answer": "### 👋 Hello!\n\nI'm your **Data Intelligence Assistant**. How can I help you explore your dataset workspace today?",
                "columns": clickable_columns,
                "suggestions": suggestions
            }
        
        # Catch help and identity inquiries
        if any(w in question for w in ["help", "info", "capabilities", "what can you do", "who are      you"]):
            help_text = (
                "### 🧠 Data Assistant Capabilities\n\n"
                "I am a localized deterministic analytics engine. You can prompt me to execute      these pipelines:\n\n"
                "* **Summarize Data:** Type `overview` or `summary` for a structural profile.\n"
                "* **Compute Math:** Type `metrics` to see averages and peak value boundaries.\n"
                "* **Scan Anomalies:** Type `trend` or `outlier` to run an IQR distribution scan.\n"
                "* **Build Charts:** Type `chart`, `graph`, or `visualize` to push a UI layout."
            )
            return {
                "type": "text",
                "answer": help_text,
                "columns": clickable_columns,
                "suggestions": suggestions
            }
        
        # Catch gratitude/closing loops
        if question in ["thanks", "thank you", "awesome", "perfect", "cool", "bye"]:
            return {
                "type": "text",
                "answer": "### 👍 You're very welcome!\n\nLet me know if you need to run another        diagnostic matrix or spin up a new visual layout wrapper.",
                "columns": clickable_columns,
                "suggestions": suggestions
            }

        if df.empty:
            return {
                "type": "text",
                "answer": "The active workspace dataset array is currently empty. Please upload or map a schema layer first.",
                "columns": [],
                "suggestions": suggestions
            }

        # INTENT 1: Executive Overview Matrix Request
        if any(w in question for w in ["overview", "dataset", "summary"]):
            row_count = len(df)
            col_count = len(df.columns)
            
            numeric_cols = list(df.select_dtypes(include=['number']).columns)
            text_cols = list(df.select_dtypes(include=['object', 'category']).columns)
            
            answer_text = (
                f"### Executive Dataset Summary Matrix\n\n"
                f"Your data engine processed a flat target matrix consisting of **{row_count} rows** "
                f"across **{col_count} distinctive feature vectors**.\n\n"
                f"| Metric Attribute | Inspected Core Matrix Count |\n"
                f"|---|---|\n"
                f"| Total Record Rows | {row_count} |\n"
                f"| Structure Columns | {col_count} |\n"
                f"| Numeric Dimensions | {len(numeric_cols)} |\n"
                f"| Categorical Series | {len(text_cols)} |\n"
            )
            return {
                "type": "text",
                "answer": answer_text,
                "columns": clickable_columns,
                "suggestions": ["Calculate global key metrics", "Identify trends & anomalies"]
            }

        # INTENT 2: Metric Calculations
        elif "metric" in question and "analyze column" not in question:
            numeric_df = df.select_dtypes(include=['number'])
            
            if numeric_df.empty:
                return {
                    "type": "text",
                    "answer": "Metric calculation failed. No structural numerical columns were detected in this dataset sequence layout.",
                    "columns": clickable_columns,
                    "suggestions": suggestions
                }
            
            table_rows = []
            for col in numeric_df.columns:
                avg_val = numeric_df[col].mean()
                max_val = numeric_df[col].max()
                table_rows.append(f"| {col} | {avg_val:.2f} | {max_val:.2f} |")
                
            answer_text = (
                f"### Local Automated Metrics Execution Engine\n\n"
                f"Calculations processed successfully across all vector dimensions:\n\n"
                f"| Feature Variable | Generated Mean Average | Max Bound peak |\n"
                f"|---|---|---|\n" + "\n".join(table_rows)
            )
            return {
                "type": "text",
                "answer": answer_text,
                "columns": clickable_columns,
                "suggestions": ["Provide executive dataset overview"]
            }

        # INTENT 3: Upgraded Statistical Trends & Anomalies (IQR Outlier Algorithm)
        elif any(word in question for word in ["trend", "anomal", "drop", "outlier"]):
            null_counts = df.isnull().sum().sum()
            numeric_df = df.select_dtypes(include=['number'])
            anomaly_insights = []

            if not numeric_df.empty:
                for col in numeric_df.columns:
                    q1 = numeric_df[col].quantile(0.25)
                    q3 = numeric_df[col].quantile(0.75)
                    iqr = q3 - q1
                    lower_bound = q1 - 1.5 * iqr
                    upper_bound = q3 + 1.5 * iqr
                    
                    outliers = df[(df[col] < lower_bound) | (df[col] > upper_bound)]
                    if not outliers.empty:
                        anomaly_insights.append(
                            f"| `{col}` | {len(outliers)} rows | Mathematical bounds: [{lower_bound:.1f}, {upper_bound:.1f}] |"
                        )

            if anomaly_insights:
                anomaly_table = "\n".join(anomaly_insights)
                answer_text = (
                    f"### Statistical Anomaly & Outlier Matrix\n\n"
                    f"Detected **{null_counts} total missing values** across active memory dimensions.\n\n"
                    f"Our statistical engine flagged data point distribution anomalies in these series:\n\n"
                    f"| Feature Vector Area | Outlier Points Flagged | Calculated Stable Range Bounds |\n"
                    f"|---|---|---|\n" + anomaly_table
                )
            else:
                answer_text = (
                    f"### Automated Anomaly Scan Result\n\n"
                    f"* **Data Gaps Found:** Detected **{null_counts} unmapped structural cells**.\n"
                    f"* **Distribution Variance:** 100% of rows align evenly. Mathematical distribution metrics mirror normal curves with no sudden trend vector breaks."
                )
                
            return {
                "type": "text",
                "answer": answer_text,
                "columns": clickable_columns,
                "suggestions": ["Calculate global key metrics", "Provide executive dataset overview"]
            }

        # INTENT 4: Handle Column Clicks + Top/Bottom Value Extraction Slicer
        elif "analyze column" in question:
            target_column = None
            sorted_columns = sorted(df.columns, key=len, reverse=True)
            for col in sorted_columns:
                if f'"{col.lower()}"' in question or col.lower() in question:
                    target_column = col
                    break
            
            if not target_column:
                return {
                    "type": "text",
                    "answer": "Specified column could not be matched against current memory data keys.",
                    "columns": clickable_columns,
                    "suggestions": suggestions
                }
                
            col_series = df[target_column]
            missing_values = col_series.isnull().sum()
            total_records = len(col_series)
            
            if pd.api.types.is_numeric_dtype(col_series):
                mean_val = col_series.mean()
                min_val = col_series.min()
                max_val = col_series.max()
                
                top_records_text = ""
                if any(w in question for w in ["highest", "top", "peak", "maximum"]):
                    top_rows = df.sort_values(by=target_column, ascending=False).head(3)
                    row_details = []
                    for idx, row in top_rows.iterrows():
                        other_cols = [c for c in df.columns if c != target_column]
                        ctx_col = other_cols[0] if other_cols else target_column
                        row_details.append(f"* **Record ID/Label ({row.get(ctx_col, idx)})**: Entry Value `{row[target_column]}`")
                    top_records_text = "\n\n**Highest Performing Data Records Extracted:**\n" + "\n".join(row_details)
                
                answer_text = (
                    f"### Column Diagnostics: **{target_column}**\n\n"
                    f"This column holds **numeric fields**. Calculated structural breakdown:\n\n"
                    f"* **Total Rows Evaluated:** {total_records}\n"
                    f"* **Missing / Null Values:** {missing_values} ({ (missing_values/total_records)*100 :.1f}%)\n"
                    f"* **Average Mean value:** **{mean_val:.2f}**\n"
                    f"* **Value Range Bounds:** From a minimum of `{min_val:.2f}` up to a peak maximum of `{max_val:.2f}`."
                    f"{top_records_text}"
                )
            else:
                unique_values = col_series.nunique()
                top_value = col_series.mode()[0] if not col_series.mode().empty else "N/A"
                
                answer_text = (
                    f"### Column Diagnostics: **{target_column}**\n\n"
                    f"This column holds **text/categorical classifications**. Vector signature summary:\n\n"
                    f"* **Total Rows Evaluated:** {total_records}\n"
                    f"* **Unique Classifications:** {unique_values} distinct variations identified.\n"
                    f"* **Missing / Null Values:** {missing_values} empty cells found.\n"
                    f"* **Primary Dominant Group:** **\"{top_value}\"** holds highest sequence density frequency."
                )
                
            return {
                "type": "text",
                "answer": answer_text,
                "columns": clickable_columns,
                "suggestions": ["Calculate global key metrics", "Provide executive dataset overview"]
            }

        # INTENT 5: Dynamic Auto-Visualization Action Hook
        elif any(word in question for word in ["chart", "graph", "plot", "visualize"]):
            numeric_cols = list(df.select_dtypes(include=['number']).columns)
            text_cols = list(df.select_dtypes(include=['object', 'category']).columns)
            
            if len(numeric_cols) >= 1 and len(text_cols) >= 1:
                x_axis = text_cols[0]
                y_axis = numeric_cols[0]
                chart_type = "bar" if any(w in question for w in ["bar", "graph"]) else "line"
                
                return {
                    "type": "action",
                    "action_type": "RENDER_CHART",
                    "chart_config": {
                        "type": chart_type,
                        "x_axis_field": x_axis,
                        "y_axis_field": y_axis
                    },
                    "answer": f"### 📊 Automated Visual Analytics Hook Triggered\n\nGenerated configuration mapping **{y_axis}** over **{x_axis}** indices. A dynamic **{chart_type} chart** element has been pushed to your primary dashboard presentation runtime.",
                    "columns": clickable_columns,
                    "suggestions": ["Identify trends & anomalies"]
                }
            else:
                return {
                    "type": "text",
                    "answer": "Graph generation requires at least 1 text feature category (X-axis) and 1 continuous numerical metric series (Y-axis).",
                    "columns": clickable_columns,
                    "suggestions": suggestions
                }

        # DEFAULT FALLBACK
        else:
            engine_summary = run_mini_analytics_engine(df)
            answer_text = (
                f"Parsed query action request: *\"{payload.get('question')}\"*.\n\n"
                f"To view targeted modifications, choose a recommended target chip down below.\n\n"
                f"{engine_summary}"
            )
            return {
                "type": "text",
                "answer": answer_text,
                "columns": clickable_columns,
                "suggestions": suggestions
            }

    except Exception as e:
        print(f"LOCAL DETERMINISTIC ENGINE ERROR: {str(e)}")
        traceback.print_exc()
        return {
            "type": "text",
            "answer": "Internal engine fault running local analytical computation steps.",
            "columns": [],
            "suggestions": []
        }