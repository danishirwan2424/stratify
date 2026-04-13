from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from datetime import datetime
import os
import json
import psycopg2
import traceback

from python.services.excel_service import ExcelService
from python.core.parser import Parser
from python.core.engine import Engine
from python.core.dashboard_generator import DashboardGenerator

# =========================
# CREATE APP (MUST BE FIRST)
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
# CREATE PROJECT + DASHBOARD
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
        # 1. Save file
        file_path = await ExcelService.save_file(file)
        print("✅ File saved:", file_path)

        # 2. Read Excel
        df = ExcelService.read_excel(file_path)
        print("✅ DataFrame loaded:", df.shape)

        # 3. Parse schema
        schema = Parser.analyze_dataframe(df)
        print("✅ Schema parsed")

        file_type = file.filename.split(".")[-1].lower()

        # 4. Insert dataset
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
        print("✅ Dataset inserted:", dataset_id)

        # 5. Insert dataset columns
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

        print("✅ Columns inserted")

        # 6. Detect dashboard type
        dashboard_type = Engine.detect_dashboard_type(project_type)

        # 7. Generate dashboard
        dashboard = DashboardGenerator.generate(schema, dashboard_type)
        print("✅ Dashboard generated")

        # 8. Insert dashboard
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

        # Commit changes
        conn.commit()

        return {
            "message": "Dashboard generated & saved successfully",
            "dataset_id": dataset_id,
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
# GET ALL DASHBOARDS
# =========================
@app.get("/dashboards")
def get_dashboards():
    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        cursor.execute("""
            SELECT dashboard_id, title, created_at
            FROM dashboards
            ORDER BY created_at DESC
        """)

        rows = cursor.fetchall()

        dashboards = [
            {
                "dashboard_id": row[0],
                "title": row[1],
                "created_at": row[2]
            }
            for row in rows
        ]

        return dashboards

    except Exception as e:
        print("🔥 ERROR:", str(e))
        raise HTTPException(status_code=500, detail=str(e))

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
            SELECT layout_config
            FROM dashboards
            WHERE dashboard_id = %s
        """, (dashboard_id,))

        row = cursor.fetchone()

        if not row:
            raise HTTPException(status_code=404, detail="Dashboard not found")

        dashboard = row[0]

        return {
            "dashboard_id": dashboard_id,
            "dashboard": dashboard
        }

    except Exception as e:
        print("🔥 ERROR:", str(e))
        raise HTTPException(status_code=500, detail=str(e))

    finally:
        cursor.close()
        conn.close()