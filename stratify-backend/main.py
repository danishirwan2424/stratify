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
import asyncpg

from fastapi import FastAPI, File, Form, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv
import numpy as np
import pandas as pd
from openai import OpenAI
from contextlib import asynccontextmanager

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

# ---------------------------------------------------------------------------
# Knowledge Store — loaded once at startup, updated by /api/learn
# ---------------------------------------------------------------------------

KNOWLEDGE_STORE_PATH = os.path.join(current_dir, "knowledge_store.json")


def load_knowledge_context() -> dict:
    """
    Load the knowledge_store.json produced by batch_importer.py.
    Returns an empty structure if the file doesn't exist yet.
    Intentionally synchronous; file is small and written rarely.
    """
    if not os.path.exists(KNOWLEDGE_STORE_PATH):
        return {"datasets": [], "global_vocabulary": {}, "total_rows_learned": 0}
    try:
        with open(KNOWLEDGE_STORE_PATH, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception as e:
        print(f"[WARN] Could not load knowledge store: {e}")
        return {"datasets": [], "global_vocabulary": {}}


def build_ai_context_block(knowledge: dict) -> str:
    """
    Converts the learned knowledge store into a compact markdown block
    prepended to every /ai-query system prompt so the AI knows:
      - What datasets have been ingested
      - Which columns map to which business concepts
      - Statistical baselines (min, max, mean, total) per metric column
      - The most common category values per dimension column
    """
    if not knowledge.get("datasets"):
        return ""

    lines = [
        "## Learned Data Context",
        f"You have access to {len(knowledge['datasets'])} dataset(s) "
        f"totalling {knowledge.get('total_rows_learned', 0):,} rows.\n",
    ]

    vocab = knowledge.get("global_vocabulary", {})
    if vocab:
        lines.append("### Column Semantic Roles")
        for role, cols in vocab.items():
            lines.append(f"- **{role}**: {', '.join(f'`{c}`' for c in cols[:6])}")
        lines.append("")

    lines.append("### Dataset Profiles")
    for ds in knowledge["datasets"]:
        lines.append(f"\n**{ds['source']}** ({ds.get('row_count', '?'):,} rows)")

        if ds.get("recommended_x_axis"):
            lines.append(f"  - Recommended time axis: `{ds['recommended_x_axis']}`")
        if ds.get("recommended_metrics"):
            lines.append(f"  - Key metrics: {', '.join(f'`{m}`' for m in ds['recommended_metrics'])}")
        if ds.get("recommended_dims"):
            lines.append(f"  - Dimensions: {', '.join(f'`{d}`' for d in ds['recommended_dims'])}")

        numeric_profiles = [
            p for p in ds.get("column_profiles", [])
            if p.get("semantic") in ("revenue", "cost", "profit", "quantity", "metric", "rate")
            and "mean" in p
        ]
        if numeric_profiles:
            lines.append("  - Key statistics:")
            for p in numeric_profiles[:4]:
                col   = p["column"]
                parts = []
                if p.get("total") is not None: parts.append(f"total={p['total']:,.2f}")
                if p.get("mean")  is not None: parts.append(f"avg={p['mean']:,.2f}")
                if p.get("min")   is not None: parts.append(f"min={p['min']:,.2f}")
                if p.get("max")   is not None: parts.append(f"max={p['max']:,.2f}")
                lines.append(f"    - `{col}`: {', '.join(parts)}")

        cat_profiles = [
            p for p in ds.get("column_profiles", [])
            if p.get("semantic") == "category" and p.get("top_values")
        ]
        for p in cat_profiles[:2]:
            top = [v["value"] for v in p["top_values"][:5]]
            lines.append(f"  - `{p['column']}` categories: {', '.join(top)}")

    return "\n".join(lines)


# ---------------------------------------------------------------------------
# App & Environment Setup
# ---------------------------------------------------------------------------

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
        is_numeric_cols = len(df.columns) > 0 and all(
            isinstance(col, (int, float)) or str(col).isdigit() or str(col).startswith("Unnamed:")
            for col in df.columns
        )

        if is_numeric_cols:
            df = df.T.reset_index()
            new_headers = df.iloc[0].fillna("unnamed_header").astype(str).str.strip()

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

        df = df.apply(lambda x: x.str.strip() if x.dtype == "object" else x)

        schema  = await anyio.to_thread.run_sync(Parser.analyze_dataframe, df)
        profile = await anyio.to_thread.run_sync(DataProfiler.profile, df, schema)

        # 3. RUN CHART DETECTIONS & BLUEPRINTS
        auto      = ChartRecommender.recommend(df)
        dashboard = DashboardGenerator.generate(df, schema, profile, project_type)

        existing_charts = dashboard.get("charts", [])
        existing_types  = {c.get("type") for c in existing_charts}

        if auto:
            for c in auto:
                if c["type"] not in existing_types:
                    c["required"] = False
                    existing_charts.append(c)
                    existing_types.add(c["type"])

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

                            temp_df[num_col] = pd.to_numeric(temp_df[num_col], errors='coerce').fillna(0)

                            grouped_df = temp_df.groupby(cat_col, as_index=False)[num_col].sum()
                            grouped_df = grouped_df[grouped_df[num_col] > 0]
                            grouped_df = grouped_df.sort_values(by=[num_col, cat_col], ascending=[False, True])

                            if len(grouped_df) > 6:
                                top_df    = grouped_df.head(5).copy()
                                other_df  = grouped_df.tail(len(grouped_df) - 5)
                                other_sum = other_df[num_col].sum()
                                other_row = pd.DataFrame([{cat_col: "Other Categories", num_col: other_sum}])
                                final_df  = pd.concat([top_df, other_row], ignore_index=True)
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
# 5. ASYNCHRONOUS DATABASE TRANSACTIONS
        async with db_pool.acquire() as connection:
            async with connection.transaction():
                # [A] Insert into datasets and retrieve the fresh PK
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

                # [B] Bulk insert the column metadata definitions 
                column_data = [(dataset_id, col, str(df[col].dtype), idx) for idx, col in enumerate(df.columns)]
                await connection.executemany(
                    """
                    INSERT INTO dataset_columns (dataset_id, column_name, column_type, column_index)
                    VALUES ($1, $2, $3, $4)
                    """,
                    column_data
                )

                # 💡 [NEW FIX]: Save the domain intelligence/metadata into dataset_knowledge linked to dataset_id
                # This pulls the 'domain_hints' layout information created during dashboard generation
                domain_hints = {
                    "recommended_x": dashboard.get("recommended_x_axis"),
                    "recommended_metrics": dashboard.get("recommended_metrics", []),
                    "recommended_dims": dashboard.get("recommended_dims", []),
                    "semantic_roles": schema, # or your vocabulary structure
                }
                
                await connection.execute(
                    """
                    INSERT INTO dataset_knowledge (dataset_id, vocabulary_data, last_calculated)
                    VALUES ($1, $2, NOW())
                    ON CONFLICT (dataset_id) DO UPDATE 
                    SET vocabulary_data = EXCLUDED.vocabulary_data, last_calculated = NOW()
                    """,
                    dataset_id, json.dumps(domain_hints, default=str)
                )

                # [C] Bind raw records array to configuration blueprint for storage
                dashboard["data"] = sanitize_records(df.to_dict(orient="records"))

                # [D] Store finalized analytical view asset configuration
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
        if file_path and os.path.exists(file_path):
            try:
                os.remove(file_path)
            except Exception:
                pass
        raise HTTPException(status_code=500, detail=f"Data processing failed: {str(e)}")


# ---------------------------------------------------------------------------
# Insight & Auto-Analysis Engine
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
                    return pd.read_excel(file_path)
                except Exception:
                    return pd.read_csv(file_path)

        df           = await anyio.to_thread.run_sync(safe_read)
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

        trends_md      = "\n---\n\n### 📈 Predictive Trends & Layout Recommendations\n\n"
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

        # ---------------------------------------------------------------------------
        # 💡 ADDED: Recommended Optimization Rules Engine
        # ---------------------------------------------------------------------------
        optimization_md = "\n---\n\n### 🛠️ Recommended Optimizations\n\n"
        optimizations_found = False

        # Rule 1: High row count optimization recommendation
        if len(df) > 50000:
            optimization_md += "* 🚀 **Query Performance:** This dataset is large. Consider generating a PostgreSQL index on your heavily queried dimensions.\n"
            optimizations_found = True

        # Rule 2: Unused Object/String column footprint reduction
        object_cols = df.select_dtypes(include=["object"]).columns.tolist()
        if len(object_cols) > 5:
            optimization_md += f"* 💾 **Memory Footprint:** Found {len(object_cols)} text-based columns. Convert low-cardinality values to categorical structures to maximize compute speed.\n"
            optimizations_found = True

        # Rule 3: Null value processing efficiency
        null_counts = df.isnull().sum().sum()
        if null_counts > 0:
            optimization_md += f"* 🧼 **Data Integrity:** Detected {null_counts} missing matrix entries. Backfilling via data-profiler engine is recommended before running deep analytics models.\n"
            optimizations_found = True

        if not optimizations_found:
            optimization_md += "* ✨ **Perfect State:** Your structural layout and storage configuration are fully optimal for high-speed calculation.\n"

        # ---------------------------------------------------------------------------

        return {
            "summary_card": {
                "title":   "Dataset Intelligence Hub",
                "content": understanding_md + trends_md + optimization_md, # Merge the blocks
            }
        }

    except Exception as e:
        print("ANALYZE ERROR:", str(e))
        traceback.print_exc()
        return {
            "summary_card": {
                "title":   "Analysis Error",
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
                "dashboard_id":   row["dashboard_id"],
                "title":          row["title"],
                "dashboard_type": row["dashboard_type"],
                "created_at":     row["created_at"].isoformat() if row["created_at"] else None,
                "layout_config":  layout,
                "user_id":        row["user_id"],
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
                "title":        row["title"],
                "created_at":   row["created_at"].isoformat() if row["created_at"] else None,
                "last_accessed": row["last_accessed"].isoformat() if row["last_accessed"] else None,
                "user": {
                    "user_id":  row["user_id"],
                    "username": row["username"],
                    "email":    row["email"],
                },
                "dataset": {
                    "name":      row["dataset_name"],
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
            "dashboard_id":   dashboard_id,
            "dashboard_type": row["dashboard_type"],
            "title":          row["title"],
            "dashboard":      layout,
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
        title     = payload.get("title")

        if not dashboard:
            raise HTTPException(status_code=400, detail="Dashboard object data payload required")

        charts_list = dashboard.get("selected_charts") or dashboard.get("charts") or []
        layout_grid = dashboard.get("layout") or dashboard.get("grid_config") or dashboard.get("layouts") or None

        updated_layout_config           = dict(dashboard)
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

        return {"message": "Saved successfully", "dashboard": saved_layout}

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
            "message":      "Dashboard moved to trash successfully",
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
                "id":        row["dashboard_id"],
                "name":      row["title"],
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


#  FIXED ENDING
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
                LEFT JOIN datasets d ON db.dataset_id = d.dataset_id
                WHERE db.dashboard_id = $1 AND db.user_id = $2
                """,
                dashboard_id, user_id
            )
            if not row:
                raise HTTPException(status_code=404, detail="Dashboard not found")

            dataset_id, file_path = row["dataset_id"], row["file_path"]

            # Safely remove underlying storage file if it exists
            if file_path and os.path.exists(file_path):
                try:
                    os.remove(file_path)
                except Exception as e:
                    print(f"[WARN] File delete failed: {e}")

            async with connection.transaction():
                if dataset_id:
                    await connection.execute("DELETE FROM datasets WHERE dataset_id = $1", dataset_id)
                await connection.execute("DELETE FROM dashboards WHERE dashboard_id = $1 AND user_id = $2", dashboard_id, user_id)

        return {"message": "Permanently deleted dashboard and related dataset assets."}
    except HTTPException:
        raise
    except Exception as e:
        print("PERMANENT DELETE ERROR:", str(e))
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


# ---------------------------------------------------------------------------
# Batch Dataset Ingestion Pipeline
# ---------------------------------------------------------------------------

@app.post("/api/ingest-dataset")
async def ingest_dataset_json(payload: dict):
    if not db_pool:
        raise HTTPException(status_code=500, detail="Database connection layer not initialized.")

    try:
        title          = payload.get("title")
        dashboard_type = payload.get("dashboard_type", "analytical")
        records        = payload.get("data", [])
        columns        = payload.get("columns_available", [])
        metadata       = payload.get("metadata", {})
        user_id        = payload.get("user_id", 1)

        if not records:
            raise HTTPException(status_code=400, detail="No data records provided in payload.")

        df = pd.DataFrame(records)

        schema    = await anyio.to_thread.run_sync(Parser.analyze_dataframe, df)
        profile   = await anyio.to_thread.run_sync(DataProfiler.profile, df, schema)
        auto      = ChartRecommender.recommend(df)
        dashboard = DashboardGenerator.generate(df, schema, profile, dashboard_type)

        dashboard["data"] = sanitize_records(records)
        if auto:
            dashboard["charts"] = auto

        async with db_pool.acquire() as connection:
            async with connection.transaction():
                dataset_id = await connection.fetchval(
                    """
                    INSERT INTO datasets (
                        user_id, dataset_name, file_path, file_type,
                        file_size, row_count, status, created_at
                    )
                    VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
                    RETURNING dataset_id
                    """,
                    user_id, title, f"batch://{metadata.get('source_file')}", "xlsx", 0, len(df), "processed", datetime.now()
                )

                column_data = [(dataset_id, col, str(df[col].dtype), idx) for idx, col in enumerate(df.columns)]
                await connection.executemany(
                    """
                    INSERT INTO dataset_columns (dataset_id, column_name, column_type, column_index)
                    VALUES ($1, $2, $3, $4)
                    """,
                    column_data
                )

                dashboard_id = await connection.fetchval(
                    """
                    INSERT INTO dashboards (user_id, dataset_id, title, dashboard_type, layout_config, created_at)
                    VALUES ($1, $2, $3, $4, $5, $6)
                    RETURNING dashboard_id
                    """,
                    user_id, dataset_id, title, dashboard_type, json.dumps(dashboard, default=str), datetime.now()
                )

        return {"status": "success", "dashboard_id": dashboard_id, "message": f"Successfully ingested '{title}'"}

    except Exception as e:
        print("BATCH IMPORT EXCEPTION:", str(e))
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


# ---------------------------------------------------------------------------
# Learning Layer — receives knowledge profiles from batch_importer.py
# ---------------------------------------------------------------------------

@app.post("/api/learn")
async def learn_from_dataset(payload: dict):
    """
    Receives a learning profile from batch_importer.py and persists it
    to both the dataset_knowledge DB table and knowledge_store.json.
    The /ai-query endpoint loads knowledge_store.json on every request
    so the AI immediately understands any newly ingested dataset.
    """
    if not db_pool:
        raise HTTPException(status_code=500, detail="Database not initialized.")

    try:
        source      = payload.get("source", "unknown")
        row_count   = payload.get("row_count", 0)
        col_count   = payload.get("column_count", 0)
        vocab       = payload.get("vocabulary", {})
        source_file = payload.get("source_file", "")
        sheet_name  = payload.get("sheet_name", "")

        # 1. Upsert into dataset_knowledge table
        async with db_pool.acquire() as connection:
            existing_id = await connection.fetchval(
                "SELECT knowledge_id FROM dataset_knowledge WHERE source_label = $1",
                source
            )

            knowledge_json = json.dumps(payload, default=str)

            if existing_id:
                await connection.execute(
                    """
                    UPDATE dataset_knowledge
                    SET knowledge_blob = $1, updated_at = $2
                    WHERE knowledge_id = $3
                    """,
                    knowledge_json, datetime.now(), existing_id
                )
                knowledge_id = existing_id
            else:
                knowledge_id = await connection.fetchval(
                    """
                    INSERT INTO dataset_knowledge
                        (source_label, source_file, sheet_name, row_count,
                         column_count, knowledge_blob, created_at, updated_at)
                    VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
                    RETURNING knowledge_id
                    """,
                    source, source_file, sheet_name, row_count,
                    col_count, knowledge_json, datetime.now(), datetime.now()
                )

        # 2. Merge into knowledge_store.json (what /ai-query reads)
        if os.path.exists(KNOWLEDGE_STORE_PATH):
            with open(KNOWLEDGE_STORE_PATH, "r", encoding="utf-8") as f:
                store = json.load(f)
        else:
            store = {"datasets": [], "global_vocabulary": {}, "last_updated": None}

        store["datasets"] = [d for d in store["datasets"] if d.get("source") != source]
        store["datasets"].append(payload)

        for role, cols in vocab.items():
            existing_cols = store["global_vocabulary"].get(role, [])
            store["global_vocabulary"][role] = list(set(existing_cols + cols))

        store["last_updated"]       = datetime.now().isoformat()
        store["total_datasets"]     = len(store["datasets"])
        store["total_rows_learned"] = sum(d.get("row_count", 0) for d in store["datasets"])

        with open(KNOWLEDGE_STORE_PATH, "w", encoding="utf-8") as f:
            json.dump(store, f, indent=2, default=str)

        return {
            "status":               "learned",
            "knowledge_id":         knowledge_id,
            "source":               source,
            "rows_learned":         row_count,
            "columns":              col_count,
            "total_datasets_known": store["total_datasets"],
        }

    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Learning failed: {str(e)}")


# ---------------------------------------------------------------------------
# AI Query Assistant — context-aware via learned knowledge store
# ---------------------------------------------------------------------------

@app.post("/ai-query")
def ai_query(payload: dict):
    """
    Loads the learned knowledge store and injects it as a system-level
    context block so the AI can answer questions grounded in real data.
    """
    knowledge     = load_knowledge_context()
    context_block = build_ai_context_block(knowledge)

    if context_block:
        payload["system_context"] = context_block

    return process_ai_query(payload)