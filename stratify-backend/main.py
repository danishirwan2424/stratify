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
    project_type: str = Form(...),
    user_id: int = Form(...)
):
    print("USER ID RECEIVED:", user_id)
    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        file_path = await ExcelService.save_file(file)
        df = ExcelService.read_excel(file_path)

        # =========================
        # CLEAN DATA
        # =========================
        df = df.loc[:, ~df.columns.str.contains("^Unnamed")]
        df = df.replace({np.nan: None})

        schema = Parser.analyze_dataframe(df)

        file_type = file.filename.split(".")[-1].lower()
        if file_type not in ["csv", "json"]:
            file_type = "csv"

        # =========================
        # SAVE DATASET
        # =========================
        cursor.execute("""
            INSERT INTO datasets (user_id, dataset_name, file_path, file_type, file_size, row_count, status, created_at)
            VALUES (%s, %s, %s, %s, %s, %s, %s)
            RETURNING dataset_id
        """, (
            user_id,
            project_name,
            file_path,
            file_type,
            os.path.getsize(file_path),
            "processed",
            datetime.now()
        ))

        dataset_id = cursor.fetchone()[0]

        # =========================
        # SAVE COLUMNS
        # =========================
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

        # =========================
        # GENERATE DASHBOARD
        # =========================
        dashboard_type = Engine.detect_dashboard_type(project_type)
        dashboard = DashboardGenerator.generate(schema, dashboard_type)

        # =========================
        # SAFE JSON DATA
        # =========================
        raw_data = df.to_dict(orient="records")

        clean_data = []
        for row in raw_data:
            clean_row = {
                k: (None if (v is not None and isinstance(v, float) and pd.isna(v)) else v)
                for k, v in row.items()
            }
            clean_data.append(clean_row)

        dashboard["data"] = clean_data

        # =========================
        # SAVE DASHBOARD
        # =========================
        cursor.execute("""
            INSERT INTO dashboards (user_id, dataset_id, title, layout_config, created_at)
            VALUES (%s, %s, %s, %s, %s)
            RETURNING dashboard_id
        """, (
            user_id,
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
def get_dashboards(user_id: int = Query(...)):
    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        cursor.execute("""
            SELECT dashboard_id, title, created_at, layout_config, user_id
            FROM dashboards
            WHERE deleted_at IS NULL
            AND user_id = %s
            ORDER BY created_at DESC
        """, (user_id,))

        rows = cursor.fetchall()
        dashboards = []

        for row in rows:
            db_user_id = row[4]

            layout = row[3]
            if isinstance(layout, str):
                layout = json.loads(layout)

            dashboards.append({
                "dashboard_id": row[0],
                "title": row[1],
                "created_at": row[2].isoformat(),
                "layout_config": layout,
                "user_id": db_user_id,
            })

        return dashboards

    finally:
        cursor.close()
        conn.close()



# =========================
# GET ALL DASHBOARDS (ADMIN)
# =========================
@app.get("/admin/dashboards")
def get_all_dashboards():
    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        cursor.execute("""
            SELECT 
                d.dashboard_id,
                d.title,
                d.created_at,
                d.last_accessed,

                u.user_id,
                u.username,
                u.email,

                ds.dataset_name,
                ds.file_size,
                ds.row_count,

                w.name AS workspace_name

            FROM dashboards d
            JOIN users u ON d.user_id = u.user_id
            LEFT JOIN datasets ds ON d.dataset_id = ds.dataset_id
            LEFT JOIN workspaces w ON d.workspace_id = w.workspace_id

            WHERE d.deleted_at IS NULL
            ORDER BY d.created_at DESC
        """)

        rows = cursor.fetchall()

        dashboards = []

        for row in rows:
            dashboards.append({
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
            })

        return dashboards

    finally:
        cursor.close()
        conn.close()

# =========================
# GET SINGLE DASHBOARD
# ✅ FIX: user_id is now optional (Query param with default None)
#    This prevents 422 when frontend doesn't send user_id
# =========================
@app.get("/dashboards/{dashboard_id}")
def get_dashboard(dashboard_id: int, user_id: int = Query(default=None)):
    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        if user_id is not None:
            cursor.execute("""
                SELECT title, layout_config
                FROM dashboards
                WHERE dashboard_id = %s
                AND user_id = %s
            """, (dashboard_id, user_id))
        else:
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
            "title": title,
            "dashboard": dashboard
        }

    except HTTPException:
        raise
    except Exception as e:
        print("🔥 ERROR:", str(e))
        raise HTTPException(status_code=500, detail=str(e))

    finally:
        cursor.close()
        conn.close()

# =========================
# MOVE TO TRASH
# ✅ FIX: user_id was referenced but never declared as a parameter
# =========================
@app.delete("/dashboards/{dashboard_id}")
def delete_dashboard(dashboard_id: int, user_id: int):
    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        cursor.execute("""
            UPDATE dashboards
            SET deleted_at = NOW()
            WHERE dashboard_id = %s
            AND user_id = %s
            AND deleted_at IS NULL
        """, (dashboard_id, user_id))

        conn.commit()
        return {"message": "Moved to trash"}

    finally:
        cursor.close()
        conn.close()

# =========================
# RESTORE
# =========================
@app.post("/restore/{dashboard_id}")
def restore_dashboard(dashboard_id: int, user_id: int):
    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        cursor.execute("""
            UPDATE dashboards
            SET deleted_at = NULL
            WHERE dashboard_id = %s
            AND user_id = %s
        """, (dashboard_id, user_id))

        conn.commit()
        return {"message": "Restored"}

    finally:
        cursor.close()
        conn.close()

# =========================
# TRASH LIST
# ✅ FIX: user_id was missing from query params and not passed to SQL
# =========================
@app.get("/trash")
def get_trash(user_id: int):
    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        cursor.execute("""
            SELECT dashboard_id, title, deleted_at
            FROM dashboards
            WHERE deleted_at IS NOT NULL
            AND user_id = %s
            ORDER BY deleted_at DESC
        """, (user_id,))

        rows = cursor.fetchall()

        return [
            {
                "id": row[0],
                "name": row[1],
                "deletedAt": row[2].isoformat() if row[2] else None
            }
            for row in rows
        ]

    finally:
        cursor.close()
        conn.close()

# =========================
# ADMIN DELETE DASHBOARD
# =========================
@app.delete("/admin/delete-dashboard/{dashboard_id}")
def admin_delete_dashboard(dashboard_id: int):
    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        # 1. Get dataset + file
        cursor.execute("""
            SELECT d.dataset_id, ds.file_path
            FROM dashboards d
            LEFT JOIN datasets ds ON d.dataset_id = ds.dataset_id
            WHERE d.dashboard_id = %s
        """, (dashboard_id,))

        row = cursor.fetchone()

        if not row:
            raise HTTPException(status_code=404, detail="Dashboard not found")

        dataset_id, file_path = row

        # 2. Delete file from disk
        if file_path and os.path.exists(file_path):
            try:
                os.remove(file_path)
                print(f"🗑️ File deleted: {file_path}")
            except Exception as e:
                print(f"⚠️ File delete failed: {e}")

        # 3. Delete dataset (this will CASCADE)
        if dataset_id:
            cursor.execute("""
                DELETE FROM datasets
                WHERE dataset_id = %s
            """, (dataset_id,))
            # CASCADE will remove:
            # - dataset_columns
            # - dataset_tags

        # 4. Delete dashboard (this will CASCADE)
        cursor.execute("""
            DELETE FROM dashboards
            WHERE dashboard_id = %s
        """, (dashboard_id,))
        # CASCADE will remove:
        # - analytics_results
        # - user_dashboard_access

        conn.commit()

        return {"message": "Dashboard and all related data permanently deleted"}

    except Exception as e:
        conn.rollback()
        raise HTTPException(status_code=500, detail=str(e))

    finally:
        cursor.close()
        conn.close()


# =========================
# PERMANENT DELETE
# =========================
@app.delete("/trash/{dashboard_id}")
def permanently_delete(dashboard_id: int, user_id: int):
    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        # GET DATASET + FILE PATH
        cursor.execute("""
            SELECT d.dataset_id, d.file_path
            FROM dashboards db
            JOIN datasets d ON db.dataset_id = d.dataset_id
            WHERE db.dashboard_id = %s
        """, (dashboard_id,))

        row = cursor.fetchone()

        if not row:
            return {"message": "Dashboard not found"}

        dataset_id, file_path = row

        # DELETE FILE FROM DISK
        if file_path and os.path.exists(file_path):
            try:
                os.remove(file_path)
                print(f"🗑️ Deleted file: {file_path}")
            except Exception as e:
                print(f"⚠️ Failed to delete file: {e}")

        # DELETE DATASET ROW
        cursor.execute("""
            DELETE FROM datasets
            WHERE dataset_id = %s
        """, (dataset_id,))

        # DELETE DASHBOARD
        cursor.execute("""
            DELETE FROM dashboards
            WHERE dashboard_id = %s
            AND user_id = %s
        """, (dashboard_id, user_id))

        conn.commit()

        return {"message": "Project and file deleted permanently"}

    except Exception as e:
        conn.rollback()
        print("🔥 DELETE ERROR:", str(e))
        return {"message": "Error deleting project"}

    finally:
        cursor.close()
        conn.close()


# =========================
# ANALYZE DATASET
# =========================
@app.post("/analyze/{id}")
async def analyze_dataset(id: int):
    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        # GET FILE PATH
        cursor.execute("SELECT file_path FROM datasets WHERE dataset_id = %s", (id,))
        row = cursor.fetchone()

        if not row:
            cursor.execute("""
                SELECT d.file_path
                FROM dashboards db
                JOIN datasets d ON db.dataset_id = d.dataset_id
                WHERE db.dashboard_id = %s
            """, (id,))
            row = cursor.fetchone()

        if not row:
            return {"insights": []}

        file_path = row[0]
        df = pd.read_excel(file_path)

        insights = []

        numeric_cols = df.select_dtypes(include="number").columns.tolist()
        categorical_cols = df.select_dtypes(exclude="number").columns.tolist()

        # 1. OVERVIEW
        insights.append({
            "id": 1,
            "type": "intro",
            "context_text": f"This dataset has {len(df)} rows and {len(df.columns)} columns."
        })

        # 2. KPI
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

        # 3. CATEGORY ANALYSIS
        if categorical_cols and numeric_cols:
            cat = categorical_cols[0]
            num = numeric_cols[0]

            grouped = df.groupby(cat)[num].sum()

            insights.append({
                "id": 20,
                "type": "ranking",
                "context_text": f"{grouped.idxmax()} has the highest {num}",
                "action": {
                    "action": "add_chart",
                    "chart": {
                        "type": "bar_chart",
                        "x": cat,
                        "y": num,
                        "title": f"{num} by {cat}"
                    }
                }
            })

        # 4. TREND
        if "Year" in df.columns and numeric_cols:
            num = numeric_cols[0]

            first = df[num].iloc[0]
            last = df[num].iloc[-1]

            change = ((last - first) / first) * 100 if first != 0 else 0

            insights.append({
                "id": 30,
                "type": "trend",
                "context_text": f"{num} changed by {round(change, 2)}%",
                "action": {
                    "action": "add_chart",
                    "chart": {
                        "type": "line_chart",
                        "x": "Year",
                        "y": num,
                        "title": f"{num} Trend"
                    }
                }
            })

        # 5. CORRELATION
        if len(numeric_cols) >= 2:
            for i in range(len(numeric_cols)):
                for j in range(i + 1, len(numeric_cols)):
                    col1 = numeric_cols[i]
                    col2 = numeric_cols[j]

                    if df[col1].std() == 0 or df[col2].std() == 0:
                        continue

                    corr = df[col1].corr(df[col2])

                    if pd.isna(corr) or abs(corr) < 0.5:
                        continue

                    relation = "strong" if abs(corr) > 0.7 else "moderate"

                    insights.append({
                        "id": 40,
                        "type": "correlation",
                        "context_text": f"{col1} and {col2} have {relation} correlation ({round(corr, 2)})",
                        "action": {
                            "action": "add_chart",
                            "chart": {
                                "type": "scatter_chart",
                                "x": col1,
                                "y": col2,
                                "title": f"{col1} vs {col2}"
                            }
                        }
                    })

        # 6. DISTRIBUTION
        for col in numeric_cols[:2]:
            skew = df[col].skew()

            if abs(skew) > 1:
                insights.append({
                    "id": 50,
                    "type": "distribution",
                    "context_text": f"{col} is skewed"
                })

        return {"insights": insights}

    except Exception as e:
        print("🔥 ANALYZE ERROR:", str(e))
        return {"insights": []}

    finally:
        cursor.close()
        conn.close()

# =========================
# PROMOTE USER TO ADMIN
# =========================
@app.post("/api/admin/promote")
def promote_user(user_id: int, admin_user_id: int):
    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        # 🔐 Check if requester is superadmin
        cursor.execute("""
            SELECT role FROM users WHERE user_id = %s
        """, (admin_user_id,))
        row = cursor.fetchone()

        if not row or row[0] != "superadmin":
            raise HTTPException(status_code=403, detail="Forbidden")

        # ✅ Promote target user
        cursor.execute("""
            UPDATE users
            SET role = 'admin'
            WHERE user_id = %s
        """, (user_id,))

        conn.commit()

        return {"message": "User promoted to admin"}

    except Exception as e:
        conn.rollback()
        raise HTTPException(status_code=500, detail=str(e))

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
            return {
                "type": "text",
                "answer": "No data available. Please upload a dataset."
            }

        df = pd.DataFrame(data)

        numeric_cols = df.select_dtypes(include="number").columns.tolist()
        categorical_cols = df.select_dtypes(exclude="number").columns.tolist()

        # SMART COLUMN SELECTION
        priority_keywords = ["revenue", "sales", "profit", "amount", "total"]

        selected_col = None

        for col in numeric_cols:
            if any(keyword in col.lower() for keyword in priority_keywords):
                selected_col = col
                break

        if not selected_col and numeric_cols:
            selected_col = numeric_cols[0]

        # 1. BASIC INFO
        if "column" in question:
            return {
                "type": "text",
                "answer": f"Columns: {list(df.columns)}"
            }

        # 2. TREND DETECTION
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

        # 3. TOP CATEGORY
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

        # 4. ADD SMART CHART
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

        # 5. KPI
        if "kpi" in question or "total" in question:
            if selected_col:
                total = df[selected_col].sum()

                return {
                    "type": "action",
                    "action": "add_kpi",
                    "metric": selected_col,
                    "answer": f"Total {selected_col} is {int(total)}"
                }

        # FALLBACK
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
