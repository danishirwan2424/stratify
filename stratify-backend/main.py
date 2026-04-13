from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from datetime import datetime
import os
import json
import psycopg2
import traceback
from dotenv import load_dotenv
from openai import OpenAI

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

print("✅ API Key Loaded")

# =========================
# OPENAI CLIENT (Alibaba)
# =========================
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
        print("✅ DataFrame:", df.shape)

        # 3. Parse schema
        schema = Parser.analyze_dataframe(df)

        # 4. Fix file type constraint
        file_type = file.filename.split(".")[-1].lower()
        if file_type not in ["csv", "json"]:
            file_type = "csv"

        # 5. Insert dataset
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

        # 6. Insert columns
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

        # 7. Detect dashboard type
        dashboard_type = Engine.detect_dashboard_type(project_type)

        # 8. Generate dashboard
        dashboard = DashboardGenerator.generate(schema, dashboard_type)
        dashboard["data"] = df.to_dict(orient="records")
        print("✅ Dashboard generated")

        # 9. Insert dashboard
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

        # 10. Commit
        conn.commit()

        return {
            "dashboard_id": dashboard_id,
            "dataset_id": dataset_id,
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
            SELECT dashboard_id, title, created_at, layout_config
            FROM dashboards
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

        # ✅ DEFINE dashboard FIRST
        dashboard = row[0]

        # ✅ Handle JSON correctly
        if isinstance(dashboard, str):
            dashboard = json.loads(dashboard)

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

# =========================
# 🔥 DELETE DASHBOARD API
# =========================
@app.delete("/dashboards/{dashboard_id}")
def delete_dashboard(dashboard_id: int):
    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        # 🔥 Delete dashboard
        cursor.execute("""
            DELETE FROM dashboards
            WHERE dashboard_id = %s
        """, (dashboard_id,))

        conn.commit()

        return {"message": "Dashboard deleted successfully"}

    except Exception as e:
        conn.rollback()
        print("🔥 DELETE ERROR:", str(e))
        raise HTTPException(status_code=500, detail=str(e))

    finally:
        cursor.close()
        conn.close()


# =========================
# AI CHATBOT
# =========================
import pandas as pd

@app.post("/ai-query")
async def ai_query(payload: dict):
    try:
        question = payload.get("question", "").lower()
        dashboard = payload.get("dashboard", {})
        data = dashboard.get("data", [])
        charts = dashboard.get("charts", [])

        if not data:
            return {
                "type": "text",
                "answer": "No data available. Please upload a dataset."
            }

        df = pd.DataFrame(data)

        numeric_cols = df.select_dtypes(include="number").columns.tolist()
        categorical_cols = df.select_dtypes(exclude="number").columns.tolist()

        # =========================
        # 🔥 SMART COLUMN SELECTION
        # =========================
        priority_keywords = ["revenue", "sales", "profit", "amount", "total"]

        selected_col = None

        for col in numeric_cols:
            if any(keyword in col.lower() for keyword in priority_keywords):
                selected_col = col
                break

        if not selected_col and numeric_cols:
            selected_col = numeric_cols[0]

        # =========================
        # 🔥 1. BASIC INFO
        # =========================
        if "column" in question:
            return {
                "type": "text",
                "answer": f"Columns: {list(df.columns)}"
            }

        # =========================
        # 🔥 2. TREND DETECTION
        # =========================
        if "trend" in question or "increase" in question:
            if selected_col:
                first = df[selected_col].iloc[0]
                last = df[selected_col].iloc[-1]

                change = ((last - first) / first) * 100 if first != 0 else 0
                direction = "increased" if change > 0 else "decreased"

                return {
                    "type": "text",
                    "answer": f"{selected_col} {direction} by {abs(round(change, 2))}% over time"
                }

        # =========================
        # 🔥 3. TOP CATEGORY
        # =========================
        if "top" in question or "highest" in question:
            if selected_col and categorical_cols:
                cat = categorical_cols[0]

                grouped = df.groupby(cat)[selected_col].sum()
                top = grouped.idxmax()
                value = grouped.max()

                return {
                    "type": "text",
                    "answer": f"{top} has the highest {selected_col} ({value})"
                }

        # =========================
        # 🔥 4. ADD SMART CHART
        # =========================
        if "add chart" in question or "show" in question:
            if selected_col and categorical_cols:
                return {
                    "type": "action",
                    "action": "add_chart",
                    "chart": {
                        "type": "bar_chart",
                        "x": categorical_cols[0],
                        "y": selected_col,
                        "title": f"{selected_col} by {categorical_cols[0]}"
                    },
                    "answer": f"I added a chart showing {selected_col} by {categorical_cols[0]}"
                }

        # =========================
        # 🔥 5. KPI
        # =========================
        if "kpi" in question or "total" in question:
            if selected_col:
                total = df[selected_col].sum()

                return {
                    "type": "action",
                    "action": "add_kpi",
                    "metric": selected_col,
                    "answer": f"Total {selected_col} is {int(total)}"
                }

        # =========================
        # 🔥 FALLBACK
        # =========================
        return {
            "type": "text",
            "answer": "Ask me about trends, top values, KPI, or charts."
        }

    except Exception as e:
        print("🔥 AI ERROR:", str(e))
        traceback.print_exc()
        return {
            "type": "text",
            "answer": "Error analyzing data"
        }
