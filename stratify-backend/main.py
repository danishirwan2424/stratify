from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from datetime import datetime
import os
import json
import psycopg2
import traceback
from dotenv import load_dotenv
from openai import OpenAI
import pandas as pd

from python.services.excel_service import ExcelService
from python.core.parser import Parser
from python.core.engine import Engine
from python.core.dashboard_generator import DashboardGenerator

# =========================
# LOAD ENV
# =========================
load_dotenv()

API_KEY = os.getenv("DASHSCOPE_API_KEY")

if not API_KEY:
    raise Exception("❌ DASHSCOPE_API_KEY not found in .env")

client = OpenAI(
    api_key=API_KEY,
    base_url="https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
)

# =========================
# APP
# =========================
app = FastAPI()

# =========================
# DB CONNECTION
# =========================
def get_db_connection():
    return psycopg2.connect(
        host="localhost",
        database="stratify_db",
        user="postgres",
        password="abc123"
    )

# =========================
# CORS
# =========================
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# =========================
# ROOT
# =========================
@app.get("/")
def root():
    return {"message": "Stratify API running"}

# =========================
# CREATE DASHBOARD
# =========================
@app.post("/upload-excel")
async def upload_excel(
    file: UploadFile = File(...),
    project_name: str = Form(...),
    project_type: str = Form(...)
):
    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        file_path = await ExcelService.save_file(file)
        df = ExcelService.read_excel(file_path)

        schema = Parser.analyze_dataframe(df)

        file_type = file.filename.split(".")[-1].lower()
        if file_type not in ["csv", "json"]:
            file_type = "csv"

        cursor.execute("""
            INSERT INTO datasets (user_id, dataset_name, file_path, file_type, file_size, status, created_at)
            VALUES (%s, %s, %s, %s, %s, %s, %s)
            RETURNING dataset_id
        """, (
            1,
            project_name,
            file_path,
            file_type,
            os.path.getsize(file_path),
            "processed",
            datetime.now()
        ))

        dataset_id = cursor.fetchone()[0]

        for idx, col in enumerate(df.columns):
            cursor.execute("""
                INSERT INTO dataset_columns (dataset_id, column_name, column_type, column_index)
                VALUES (%s, %s, %s, %s)
            """, (
                dataset_id,
                col,
                str(df[col].dtype),
                idx
            ))

        dashboard_type = Engine.detect_dashboard_type(project_type)

        dashboard = DashboardGenerator.generate(schema, dashboard_type)
        dashboard["data"] = df.to_dict(orient="records")

        cursor.execute("""
            INSERT INTO dashboards (user_id, dataset_id, title, layout_config, created_at)
            VALUES (%s, %s, %s, %s, %s)
            RETURNING dashboard_id
        """, (
            1,
            dataset_id,
            project_name,
            json.dumps(dashboard, default=str),
            datetime.now()
        ))

        dashboard_id = cursor.fetchone()[0]

        conn.commit()

        return {
            "dashboard_id": dashboard_id,
            "dashboard": dashboard
        }

    except Exception as e:
        conn.rollback()
        print("🔥 ERROR:", str(e))
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))

    finally:
        cursor.close()
        conn.close()

# =========================
# GET ACTIVE DASHBOARDS
# =========================
@app.get("/dashboards")
def get_dashboards():
    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        cursor.execute("""
            SELECT dashboard_id, title, created_at, layout_config
            FROM dashboards
            WHERE deleted_at IS NULL
            ORDER BY created_at DESC
        """)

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
                "layout_config": layout
            })

        return dashboards

    finally:
        cursor.close()
        conn.close()

# =========================
# GET SINGLE DASHBOARD
# =========================
@app.get("/dashboards/{dashboard_id}")
def get_dashboard(dashboard_id: int):
    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        cursor.execute("""
            SELECT title, layout_config
            FROM dashboards
            WHERE dashboard_id = %s
        """, (dashboard_id,))

        row = cursor.fetchone()

        if not row:
            raise HTTPException(status_code=404, detail="Dashboard not found")

        title = row[0]
        dashboard = row[1]

        if isinstance(dashboard, str):
            dashboard = json.loads(dashboard)

        return {
            "dashboard_id": dashboard_id,
            "title": title,   # ✅ ADD THIS
            "dashboard": dashboard
        }

    except Exception as e:
        print("🔥 ERROR:", str(e))
        raise HTTPException(status_code=500, detail=str(e))

    finally:
        cursor.close()
        conn.close()
# =========================
# MOVE TO TRASH
# =========================
@app.delete("/dashboards/{dashboard_id}")
def delete_dashboard(dashboard_id: int):
    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        cursor.execute("""
            UPDATE dashboards
            SET deleted_at = NOW()
            WHERE dashboard_id = %s AND deleted_at IS NULL
        """, (dashboard_id,))

        conn.commit()
        return {"message": "Moved to trash"}

    finally:
        cursor.close()
        conn.close()

# =========================
# RESTORE
# =========================
@app.post("/restore/{dashboard_id}")
def restore_dashboard(dashboard_id: int):
    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        cursor.execute("""
            UPDATE dashboards
            SET deleted_at = NULL
            WHERE dashboard_id = %s
        """, (dashboard_id,))

        conn.commit()
        return {"message": "Restored"}

    finally:
        cursor.close()
        conn.close()

# =========================
# TRASH LIST
# =========================
@app.get("/trash")
def get_trash():
    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        cursor.execute("""
            SELECT dashboard_id, title, deleted_at
            FROM dashboards
            WHERE deleted_at IS NOT NULL
            ORDER BY deleted_at DESC
        """)

        rows = cursor.fetchall()

        return [
            {
                "id": row[0],
                "name": row[1],
                "deletedAt": row[2]
            }
            for row in rows
        ]

    finally:
        cursor.close()
        conn.close()

# =========================
# PERMANENT DELETE
# =========================
@app.delete("/trash/{dashboard_id}")
def permanently_delete(dashboard_id: int):
    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        cursor.execute("""
            DELETE FROM dashboards
            WHERE dashboard_id = %s AND deleted_at IS NOT NULL
        """, (dashboard_id,))

        conn.commit()
        return {"message": "Deleted permanently"}

    finally:
        cursor.close()
        conn.close()

# =========================
# AI CHATBOT
# =========================
@app.post("/ai-query")
async def ai_query(payload: dict):
    try:
        question = payload.get("question", "").lower()
        dashboard = payload.get("dashboard", {})
        data = dashboard.get("data", [])

        if not data:
            return {"type": "text", "answer": "No data available"}

        df = pd.DataFrame(data)

        numeric_cols = df.select_dtypes(include="number").columns.tolist()
        categorical_cols = df.select_dtypes(exclude="number").columns.tolist()

        priority_keywords = ["revenue", "sales", "profit", "amount", "total"]

        selected_col = None
        for col in numeric_cols:
            if any(k in col.lower() for k in priority_keywords):
                selected_col = col
                break

        if not selected_col and numeric_cols:
            selected_col = numeric_cols[0]

        if "kpi" in question or "total" in question:
            total = df[selected_col].sum()
            return {
                "type": "action",
                "action": "add_kpi",
                "metric": selected_col,
                "answer": f"Total {selected_col} is {int(total)}"
            }

        if "show" in question:
            return {
                "type": "action",
                "action": "add_chart",
                "chart": {
                    "type": "bar_chart",
                    "x": categorical_cols[0],
                    "y": selected_col,
                    "title": f"{selected_col} by {categorical_cols[0]}"
                },
                "answer": f"I added a chart"
            }

        return {"type": "text", "answer": "Ask about KPI or charts"}

    except Exception as e:
        print("🔥 AI ERROR:", str(e))
        return {"type": "text", "answer": "Error"}