from python.core.chart_analyzers.file_data_loader import FileDataLoader
from datetime import datetime
import json
import os
import sys
import traceback
from typing import Optional, Any
import anyio
import time
import logging

import subprocess
import shutil
from pathlib import Path
from fastapi.responses import FileResponse

from pydantic import BaseModel, EmailStr
from contextlib import asynccontextmanager
try:
    from sqlalchemy.orm import Session  # type: ignore[import]
except ImportError:
    Session = Any

from fastapi import FastAPI, Request, File, Form, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import ORJSONResponse
from dotenv import load_dotenv
import numpy as np
import pandas as pd
from openai import OpenAI
import asyncpg

current_dir = os.path.dirname(os.path.abspath(__file__))
if current_dir not in sys.path:
    sys.path.insert(0, current_dir)

from python.core.chart_recommender import ChartRecommender
from python.core.dashboard_generator import DashboardTemplateEngine as DashboardGenerator
from python.core.data_profiler import DataProfiler
from python.core.engine import Engine
from python.core.parser import Parser
from python.services.excel_service import ExcelService
from python.core.chart_analyzers.ai_brain import process_ai_query

load_dotenv()

KNOWLEDGE_STORE_PATH = os.path.join(current_dir, "knowledge_store.json")





# ---------------------------------------------------------------------------
# Knowledge Store
# ---------------------------------------------------------------------------

def load_knowledge_context() -> dict:
    if not os.path.exists(KNOWLEDGE_STORE_PATH):
        return {"datasets": [], "global_vocabulary": {}, "total_rows_learned": 0}
    try:
        with open(KNOWLEDGE_STORE_PATH, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception as e:
        print(f"[WARN] Could not load knowledge store: {e}")
        return {"datasets": [], "global_vocabulary": {}}


def build_ai_context_block(knowledge: dict) -> str:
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

db_pool: Optional[asyncpg.Pool] = None

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("stratify-speedometer")


# ---------------------------------------------------------------------------
# Lifespan
# ---------------------------------------------------------------------------

@asynccontextmanager
async def lifespan(app: FastAPI):
    global db_pool
    print("⏳ Connecting to database...")
    try:
        db_pool = await asyncpg.create_pool(
            host=DB_HOST, database=DB_NAME, user=DB_USER, password=DB_PASS,
            min_size=5, max_size=20, timeout=10,
        )
        print("✅ Database pool ready.")
    except Exception as e:
        print(f"❌ DB pool failed: {e}")
        db_pool = None

    yield

    if db_pool:
        await db_pool.close()
        print("Database connection pool terminated safely.")


# ---------------------------------------------------------------------------
# FastAPI instance
# ---------------------------------------------------------------------------

app = FastAPI(lifespan=lifespan)

# -----------------------------------------------------------
# DATABASE BACKUP CONFIGURATION
# -----------------------------------------------------------
# Backup directory can be changed through .env:
# BACKUP_DIR=./backups
#
# PostgreSQL pg_dump executable can be changed through .env:
# PG_DUMP_PATH=pg_dump
#
# On Windows, if pg_dump is not in PATH, use for example:
# PG_DUMP_PATH=C:\\Program Files\\PostgreSQL\\17\\bin\\pg_dump.exe

BACKUP_DIR = Path(
    os.getenv("BACKUP_DIR", "./backups")
)

BACKUP_DIR.mkdir(
    parents=True,
    exist_ok=True
)

PG_DUMP_PATH = os.getenv(
    "PG_DUMP_PATH",
    "pg_dump"
)

origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.post("/upload-excel")
async def upload_excel(
    file: UploadFile = File(...),
    project_name: str = Form(...),
    project_type: str = Form(...),
    user_id: int = Form(...),
    workspace_id: Optional[int] = Form(None),
):
    return await process_upload(
        file=file,
        project_name=project_name,
        project_type=project_type,
        user_id=user_id,
        workspace_id=workspace_id,
    )



@app.middleware("http")
async def terminal_speedometer(request: Request, call_next):
    start_time = time.perf_counter()
    response   = await call_next(request)
    ms         = (time.perf_counter() - start_time) * 1000
    emoji      = "⚡ [BLAZING]" if ms < 50 else "🚗 [GOOD]" if ms < 200 else "🐢 [LAGGING]"
    logger.info(f"{emoji} {request.method} {request.url.path} -> {ms:.2f}ms | {response.status_code}")
    return response



# ------------------------------------------------
# DOWNLOAD DATABASE BACKUP
# ------------------------------------------------

@app.get("/admin/database/backups/{filename}/download")
def download_database_backup(filename: str):

    # Security: only allow .dump files
    if not filename.endswith(".dump"):
        raise HTTPException(
            status_code=400,
            detail="Invalid backup file."
        )

    # Prevent path traversal
    safe_filename = Path(filename).name

    if safe_filename != filename:
        raise HTTPException(
            status_code=400,
            detail="Invalid backup filename."
        )

    backup_path = BACKUP_DIR / safe_filename

    # Check that the backup exists
    if not backup_path.exists():
        raise HTTPException(
            status_code=404,
            detail=f"Backup file not found: {safe_filename}"
        )

    # Make sure it is actually a file
    if not backup_path.is_file():
        raise HTTPException(
            status_code=404,
            detail="Backup file does not exist."
        )

    return FileResponse(
        path=str(backup_path),
        media_type="application/octet-stream",
        filename=safe_filename,
        headers={
            "Content-Disposition": (
                f'attachment; filename="{safe_filename}"'
            )
        },
    )




# ------------------------------------------------
# DATABASE BACKUP
# ------------------------------------------------

@app.post("/admin/database/backup")
def create_database_backup():

    # Find pg_dump
    pg_dump = shutil.which(PG_DUMP_PATH)

    if not pg_dump:
        raise HTTPException(
            status_code=500,
            detail=(
                "pg_dump was not found. "
                "Please make sure PostgreSQL is installed "
                "and pg_dump is available in PATH, "
                "or configure PG_DUMP_PATH in the .env file."
            )
        )

    # Create timestamped backup filename
    timestamp = datetime.now().strftime(
        "%Y-%m-%d_%H-%M-%S"
    )

    backup_filename = (
        f"stratify_backup_{timestamp}.dump"
    )

    backup_path = BACKUP_DIR / backup_filename

    # Environment for pg_dump
    env = os.environ.copy()

    # Pass PostgreSQL password securely through environment
    env["PGPASSWORD"] = DB_PASS

    # pg_dump command
    command = [
        pg_dump,
        "-h",
        DB_HOST,
        "-U",
        DB_USER,
        "-d",
        DB_NAME,
        "-F",
        "c",
        "-f",
        str(backup_path),
    ]

    try:

        result = subprocess.run(
            command,
            env=env,
            capture_output=True,
            text=True,
            timeout=300,
        )

        # Backup failed
        if result.returncode != 0:

            # Remove incomplete backup
            if backup_path.exists():
                backup_path.unlink()

            error_message = (
                result.stderr.strip()
                or "Unknown pg_dump error."
            )

            raise HTTPException(
                status_code=500,
                detail=f"Database backup failed: {error_message}"
            )

        # Verify backup file exists
        if not backup_path.exists():
            raise HTTPException(
                status_code=500,
                detail="Backup command completed but backup file was not created."
            )

        # Get file size
        file_size = backup_path.stat().st_size

        return {
            "success": True,
            "message": "Database backup created successfully.",
            "filename": backup_filename,
            "size": file_size,
            "path": str(backup_path),
            "created_at": datetime.now().isoformat(),
        }

    except subprocess.TimeoutExpired:

        if backup_path.exists():
            backup_path.unlink()

        raise HTTPException(
            status_code=500,
            detail="Database backup timed out after 5 minutes."
        )

    except HTTPException:
        raise

    except Exception as e:

        if backup_path.exists():
            backup_path.unlink()

        raise HTTPException(
            status_code=500,
            detail=f"Unexpected backup error: {str(e)}"
        )

# ---------------------------------------------------------------------------
# DataFrame Utilities
# ---------------------------------------------------------------------------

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


def normalize_y(raw_y: Any) -> str:
    if isinstance(raw_y, list):
        return str(raw_y[0]) if raw_y else ""
    if raw_y is None:
        return ""
    return str(raw_y)


def sanitize_charts_list(charts: list) -> list:
    if not isinstance(charts, list):
        return []
    for chart in charts:
        if "y" in chart:
            chart["y"] = normalize_y(chart["y"])
    return charts


# ---------------------------------------------------------------------------
# Helper: grant dashboard access to all current workspace members
#
# Called after invite acceptance so every dashboard in the workspace becomes
# visible to the new member via user_dashboard_access — the table your schema
# already defines for exactly this purpose.
# ---------------------------------------------------------------------------

async def grant_workspace_dashboards_to_user(
    connection: asyncpg.Connection,
    workspace_id: int,
    user_id: int,
    role: str = "viewer",
):
    """
    Insert a user_dashboard_access row for every dashboard in the workspace
    that the user doesn't already have access to.
    Uses ON CONFLICT DO NOTHING so it's safe to call multiple times.
    """
    dashboard_ids = await connection.fetch(
        "SELECT dashboard_id FROM dashboards WHERE workspace_id = $1 AND deleted_at IS NULL",
        workspace_id,
    )
    if not dashboard_ids:
        return

    rows = [(user_id, row["dashboard_id"], role) for row in dashboard_ids]
    await connection.executemany(
        """
        INSERT INTO user_dashboard_access (user_id, dashboard_id, role)
        VALUES ($1, $2, $3)
        ON CONFLICT (user_id, dashboard_id) DO NOTHING
        """,
        rows,
    )
    print(f"✅ Granted access to {len(rows)} dashboard(s) in workspace {workspace_id} → user {user_id}")


# ---------------------------------------------------------------------------
# Helper: when a new dashboard is created inside a workspace, give all
# existing members access to it immediately.
# ---------------------------------------------------------------------------

async def grant_dashboard_to_workspace_members(
    connection: asyncpg.Connection,
    workspace_id: int,
    dashboard_id: int,
    owner_user_id: int,
):
    """
    When a dashboard is created inside a workspace, insert user_dashboard_access
    rows for every existing member (excluding the creator, who is the owner).
    """
    members = await connection.fetch(
        """
        SELECT user_id FROM workspace_members
        WHERE workspace_id = $1 AND user_id != $2
        """,
        workspace_id, owner_user_id,
    )
    if not members:
        return

    rows = [(row["user_id"], dashboard_id, "viewer") for row in members]
    await connection.executemany(
        """
        INSERT INTO user_dashboard_access (user_id, dashboard_id, role)
        VALUES ($1, $2, $3)
        ON CONFLICT (user_id, dashboard_id) DO NOTHING
        """,
        rows,
    )
    print(f"✅ Granted dashboard {dashboard_id} to {len(rows)} existing workspace member(s)")


# ---------------------------------------------------------------------------
# Core Upload Execution Pipeline
# ---------------------------------------------------------------------------

async def process_upload(
    file: UploadFile,
    project_name: str,
    project_type: str,
    user_id: int,
    workspace_id: Optional[int] = None,
):
    if not db_pool:
        raise HTTPException(status_code=500, detail="Database connection layer not initialized.")

    file_path = None
    try:
        # 1. Handle file saving and loading
        file_path = await ExcelService.save_file(file)
        df        = await anyio.to_thread.run_sync(ExcelService.read_excel, file_path)

        is_numeric_cols = len(df.columns) > 0 and all(
            isinstance(col, (int, float)) or str(col).isdigit() or str(col).startswith("Unnamed:")
            for col in df.columns
        )

        if is_numeric_cols:
            df          = df.T.reset_index()
            new_headers = df.iloc[0].fillna("unnamed_header").astype(str).str.strip()
            seen        = {}
            unique_headers = []
            for col_name in new_headers:
                if col_name in seen:
                    seen[col_name] += 1
                    unique_headers.append(f"{col_name}_{seen[col_name]}")
                else:
                    seen[col_name] = 0
                    unique_headers.append(col_name)
            df.columns = unique_headers
            df         = df[1:].reset_index(drop=True)

        df = df.apply(lambda x: x.str.strip() if x.dtype == "object" else x)

        schema  = await anyio.to_thread.run_sync(Parser.analyze_dataframe, df)
        profile = await anyio.to_thread.run_sync(DataProfiler.profile, df, schema)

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
                if "x" not in c or "y" not in c:
                    continue
                c["y"] = normalize_y(c["y"])

                if c.get("type") in ["pie_chart", "donut_chart"]:
                    if ("data" in c and c["data"]) or ("aggregated_data" in c and c["aggregated_data"]):
                        continue

                    cat_col = c["x"]
                    num_col = c["y"]

                    if cat_col in data_frame.columns and num_col in data_frame.columns:
                        temp_df          = data_frame.copy()
                        temp_df[cat_col] = temp_df[cat_col].fillna("Uncategorized").astype(str).str.strip().str.title()
                        temp_df          = temp_df[temp_df[cat_col] != ""]
                        temp_df[num_col] = pd.to_numeric(temp_df[num_col], errors="coerce").fillna(0)

                        grouped_df = temp_df.groupby(cat_col, as_index=False)[num_col].sum()
                        grouped_df = grouped_df[grouped_df[num_col] > 0]
                        grouped_df = grouped_df.sort_values(by=[num_col, cat_col], ascending=[False, True])

                        if len(grouped_df) > 6:
                            top_df    = grouped_df.head(5).copy()
                            other_df  = grouped_df.tail(len(grouped_df) - 5)
                            other_row = pd.DataFrame([{cat_col: "Other Categories", num_col: other_df[num_col].sum()}])
                            final_df  = pd.concat([top_df, other_row], ignore_index=True)
                        else:
                            final_df = grouped_df.copy()

                        c["data"] = sanitize_records(final_df.to_dict(orient="records"))
            return charts_list

        dashboard["charts"] = await anyio.to_thread.run_sync(process_chart_metrics, existing_charts, df)

        file_type = "csv"
        if file.filename and "." in file.filename:
            ext = file.filename.split(".")[-1].lower()
            if ext in ["csv", "json", "xlsx", "xls"]:
                file_type = ext

        file_size = await anyio.to_thread.run_sync(os.path.getsize, file_path)

        # 🪐 DATABASE WRITING AREA
        async with db_pool.acquire() as connection:
            async with connection.transaction(): # 👈 Anything inside this block rolls back if an error occurs!
                
                # 🛠️ DYNAMIC WORKSPACE PROVISIONING:
                # If no workspace_id was sent from the frontend, build a brand new one dynamically
                if not workspace_id:
                    workspace_id = await connection.fetchval(
                        """
                        INSERT INTO workspaces (name, owner_user_id)
                        VALUES ($1, $2) RETURNING workspace_id
                        """,
                        project_name, user_id
                    )
                    print(f"📦 Dynamically allocated new workspace ID: {workspace_id}")

                # Insert Dataset record
                dataset_id = await connection.fetchval(
                    """
                    INSERT INTO datasets (user_id, dataset_name, file_path, file_type,
                                         file_size, row_count, status, workspace_id, created_at)
                    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING dataset_id
                    """,
                    user_id, project_name, file_path, file_type,
                    file_size, len(df), "processed", workspace_id, datetime.now()
                )

                # Insert Dataset columns
                column_data = [
                    (dataset_id, col, str(df[col].dtype), idx)
                    for idx, col in enumerate(df.columns)
                ]
                await connection.executemany(
                    """
                    INSERT INTO dataset_columns (dataset_id, column_name, column_type, column_index)
                    VALUES ($1,$2,$3,$4)
                    """,
                    column_data
                )

                dashboard["data"] = sanitize_records(df.to_dict(orient="records"))

                # Insert Dashboard record
                dashboard_id = await connection.fetchval(
                    """
                    INSERT INTO dashboards (user_id, dataset_id, title, dashboard_type, layout_config, workspace_id, created_at)
                    VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING dashboard_id
                    """,
                    user_id, dataset_id, project_name, project_type,
                    json.dumps(dashboard, default=str), workspace_id, datetime.now()
                )

                # Backfill team dashboard access mapping
                await grant_dashboard_to_workspace_members(
                    connection, workspace_id, dashboard_id, user_id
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
                    SELECT d.file_path FROM dashboards db
                    JOIN datasets d ON db.dataset_id = d.dataset_id
                    WHERE db.dashboard_id = $1
                    """, id
                )

        if not row or not row["file_path"]:
            return {"summary_card": {"title": "Dataset Analysis", "content": "No data source found."}}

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
            understanding_md += "\n**Key Aggregations Discovered:**\n\n| Metric Column | Total |\n|---|---|\n"
            for col in numeric_cols[:3]:
                understanding_md += f"| {col} | {df[col].sum():,.2f} |\n"

        trends_md = "\n---\n\n### 📈 Predictive Trends & Recommendations\n\n"
        skewed    = [col for col in numeric_cols if abs(df[col].skew()) > 1]

        if skewed:
            trends_md += "**Distribution Trends Flagged:**\n"
            for col in skewed[:2]:
                trends_md += f"* ⚠️ `{col}` shows high skewness — potential reporting bias.\n"
        else:
            trends_md += "* ✅ **Data Stability:** Values are evenly distributed.\n"

        recommended_charts = ChartRecommender.recommend(df)
        if recommended_charts:
            trends_md += "\n**Predicted Optimal Visualization Layout:**\n"
            for chart in recommended_charts[:3]:
                trends_md += f"* 💡 **{chart['type'].replace('_', ' ').title()}**\n"

        return {"summary_card": {"title": "Dataset Intelligence Hub", "content": understanding_md + trends_md}}

    except Exception as e:
        print("ANALYZE ERROR:", str(e))
        traceback.print_exc()
        return {"summary_card": {"title": "Analysis Error", "content": "An internal error occurred."}}


# ---------------------------------------------------------------------------
# Dashboard CRUD & Routes
# ---------------------------------------------------------------------------

@app.get("/")
def root():
    return {"message": "Stratify API running"}


@app.get("/workspaces")
async def get_workspaces(user_id: int = Query(...)):
    if not db_pool:
        raise HTTPException(status_code=500, detail="Database instance missing.")
    try:
        async with db_pool.acquire() as connection:
            # 1. Fetch the user's email to cross-reference pending workspace invites
            user_row = await connection.fetchrow("SELECT email FROM users WHERE user_id = $1", user_id)
            user_email = user_row["email"] if user_row else ""

            # 2. Get workspaces they are already an active member of (or own).
            # ✅ FIX: workspace_members has no 'status' column — removed that predicate.
            #         The DISTINCT prevents duplicates when a user is both owner and member.
            active_rows = await connection.fetch(
                """
                SELECT DISTINCT w.workspace_id, w.name, w.owner_user_id, FALSE AS is_pending
                FROM workspaces w
                LEFT JOIN workspace_members wm ON w.workspace_id = wm.workspace_id AND wm.user_id = $1
                WHERE w.owner_user_id = $1 OR wm.user_id = $1
                """,
                user_id
            )

            # 3. Get workspaces where they have an unaccepted invite waiting.
            # ✅ FIX: table is workspace_invites, not workspace_invitations.
            pending_rows = await connection.fetch(
                """
                SELECT w.workspace_id, w.name, w.owner_user_id, TRUE AS is_pending
                FROM workspaces w
                JOIN workspace_invites wi ON w.workspace_id = wi.workspace_id
                WHERE wi.email = $1 AND wi.status = 'pending'
                """,
                user_email
            )

            # Combine active and pending results into one clean menu list
            all_workspaces = []
            for row in (active_rows + pending_rows):
                all_workspaces.append({
                    "workspace_id": row["workspace_id"],
                    "name": row["name"],
                    "owner_user_id": row["owner_user_id"],
                    "is_pending": row["is_pending"]
                })
                
            return all_workspaces
            
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


from fastapi import HTTPException, status





# ---------------------------------------------------------------------------
# ✅ FIXED: GET /dashboards
#
# Now uses THREE access paths — a user sees a dashboard if ANY of these is true:
#   1. They created it (d.user_id = $1)
#   2. They have an explicit row in user_dashboard_access (uda.user_id = $1)
#   3. They own the workspace it belongs to (w.owner_user_id = $1)
#
# user_dashboard_access is the correct table for this — it already exists in
# your schema with a UNIQUE(user_id, dashboard_id) constraint, designed for
# exactly this per-dashboard access control. The previous code was trying to
# derive access from workspace_members alone, which only works if the JOIN
# fires — and it didn't because workspace_id was null on the landing page.
# ---------------------------------------------------------------------------

@app.get("/dashboards")
async def get_dashboards(
    user_id: int = Query(...),
    workspace_id: Optional[int] = Query(None),
):
    if not db_pool:
        raise HTTPException(status_code=500, detail="Database instance missing.")
    try:
        async with db_pool.acquire() as connection:
            if workspace_id:
                # 1. Workspace Folder View: Specific to a single workspace folder
                rows = await connection.fetch(
                    """
                    SELECT DISTINCT
                        d.dashboard_id, d.title, d.dashboard_type, d.created_at, d.layout_config, d.user_id, d.workspace_id
                    FROM dashboards d
                    LEFT JOIN user_dashboard_access uda ON d.dashboard_id = uda.dashboard_id AND uda.user_id = $1
                    LEFT JOIN workspace_members wm ON d.workspace_id = wm.workspace_id AND wm.user_id = $1
                    LEFT JOIN workspaces w ON d.workspace_id = w.workspace_id
                    WHERE d.deleted_at IS NULL
                      AND d.workspace_id = $2
                      AND (
                          d.user_id = $1
                          OR uda.user_id IS NOT NULL
                          OR wm.user_id = $1
                          OR w.owner_user_id = $1
                      )
                    ORDER BY d.created_at DESC
                    """,
                    user_id, workspace_id,
                )
            else:
                # 2. Recent View / Global View: Dynamic visibility across all data
                rows = await connection.fetch(
                    """
                    SELECT DISTINCT
                        d.dashboard_id, d.title, d.dashboard_type, d.created_at, d.layout_config, d.user_id, d.workspace_id
                    FROM dashboards d
                    LEFT JOIN user_dashboard_access uda ON d.dashboard_id = uda.dashboard_id AND uda.user_id = $1
                    LEFT JOIN workspace_members wm ON d.workspace_id = wm.workspace_id AND wm.user_id = $1
                    LEFT JOIN workspaces w ON d.workspace_id = w.workspace_id
                    WHERE d.deleted_at IS NULL
                      AND (
                          d.user_id = $1                  -- Show if they created it
                          OR uda.user_id IS NOT NULL       -- Show if directly shared in user_dashboard_access
                          OR wm.user_id = $1               -- Show if they are a member of its workspace
                          OR w.owner_user_id = $1           -- Show if they own the workspace
                          OR (d.workspace_id IS NULL AND EXISTS (
                              SELECT 1 FROM user_dashboard_access sub_uda 
                              WHERE sub_uda.dashboard_id = d.dashboard_id AND sub_uda.user_id = $1
                          ))
                      )
                    ORDER BY d.created_at DESC
                    """,
                    user_id,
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
                "workspace_id":   row.get("workspace_id"),
            })
        return dashboards

    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/admin/dashboards")
async def get_all_dashboards():
    if not db_pool:
        raise HTTPException(status_code=500, detail="Database instance missing.")
    try:
        async with db_pool.acquire() as connection:
            rows = await connection.fetch("""
                SELECT d.dashboard_id, d.title, d.created_at, d.last_accessed,
                       u.user_id, u.username, u.email,
                       ds.dataset_name, ds.file_size, ds.row_count,
                       w.name AS workspace_name
                FROM dashboards d
                JOIN users u ON d.user_id = u.user_id
                LEFT JOIN datasets ds ON d.dataset_id = ds.dataset_id
                LEFT JOIN workspaces w ON d.workspace_id = w.workspace_id
                WHERE d.deleted_at IS NULL ORDER BY d.created_at DESC
            """)
        return [
            {
                "dashboard_id":  row["dashboard_id"],
                "title":         row["title"],
                "created_at":    row["created_at"].isoformat() if row["created_at"] else None,
                "last_accessed": row["last_accessed"].isoformat() if row["last_accessed"] else None,
                "user":    {"user_id": row["user_id"], "username": row["username"], "email": row["email"]},
                "dataset": {"name": row["dataset_name"], "file_size": row["file_size"], "row_count": row["row_count"]},
                "workspace": row["workspace_name"],
            }
            for row in rows
        ]
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/dashboards/{dashboard_id}", response_class=ORJSONResponse)
async def get_dashboard(dashboard_id: int, user_id: int = Query(default=None)):
    if not db_pool:
        raise HTTPException(status_code=500, detail="Database instance missing.")
    try:
        async with db_pool.acquire() as connection:
            if user_id is not None:
                # ✅ FIX: Also check workspace_members so a user who joined a
                # workspace (but whose user_dashboard_access rows weren't yet
                # backfilled) can still open any dashboard in that workspace.
                row = await connection.fetchrow(
                    """
                    SELECT d.title, d.dashboard_type, d.layout_config
                    FROM dashboards d
                    LEFT JOIN user_dashboard_access uda
                        ON d.dashboard_id = uda.dashboard_id AND uda.user_id = $2
                    LEFT JOIN workspaces w
                        ON d.workspace_id = w.workspace_id
                    LEFT JOIN workspace_members wm
                        ON d.workspace_id = wm.workspace_id AND wm.user_id = $2
                    WHERE d.dashboard_id = $1
                      AND (
                          d.user_id = $2
                          OR uda.user_id IS NOT NULL
                          OR w.owner_user_id = $2
                          OR wm.user_id IS NOT NULL
                      )
                    """,
                    dashboard_id, user_id,
                )
            else:
                row = await connection.fetchrow(
                    "SELECT title, dashboard_type, layout_config FROM dashboards WHERE dashboard_id=$1",
                    dashboard_id,
                )

        if not row:
            raise HTTPException(status_code=404, detail="Dashboard not found")

        layout = row["layout_config"]
        if isinstance(layout, str):
            layout = json.loads(layout)
        layout_dict = layout if isinstance(layout, dict) else {}

        if "charts" in layout_dict:
            layout_dict["charts"] = sanitize_charts_list(layout_dict["charts"])

        return {
            "dashboard_id":   dashboard_id,
            "dashboard_type": row["dashboard_type"],
            "title":          row["title"],
            "layout_config":  layout_dict,
            "user_id":        user_id,
            "data":           layout_dict.get("data", []),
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
            raise HTTPException(status_code=400, detail="Dashboard object required")

        charts_list = dashboard.get("selected_charts") or dashboard.get("charts") or []
        charts_list = sanitize_charts_list(charts_list)
        layout_grid = dashboard.get("layout") or dashboard.get("grid_config") or dashboard.get("layouts") or None

        updated           = dict(dashboard)
        updated["charts"] = charts_list
        if layout_grid is not None:
            updated["layout"] = layout_grid

        async with db_pool.acquire() as connection:
            row = await connection.fetchrow(
                """
                UPDATE dashboards SET title=$1, layout_config=$2
                WHERE dashboard_id=$3 RETURNING dashboard_id, title, layout_config
                """,
                title, json.dumps(updated, default=str), dashboard_id
            )

        if not row:
            raise HTTPException(status_code=404, detail="Dashboard not found")

        saved = row["layout_config"]
        if isinstance(saved, str):
            saved = json.loads(saved)
        return {"message": "Saved successfully", "dashboard": saved}

    except HTTPException:
        raise
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Update failed: {str(e)}")


@app.delete("/dashboards/{dashboard_id}")
async def delete_dashboard(dashboard_id: int, user_id: int):
    if not db_pool:
        raise HTTPException(status_code=500, detail="Database instance missing.")
    try:
        async with db_pool.acquire() as connection:
            row = await connection.fetchrow(
                "SELECT dashboard_id, deleted_at FROM dashboards WHERE dashboard_id=$1 AND user_id=$2",
                dashboard_id, user_id
            )
            if not row:
                raise HTTPException(status_code=404, detail="Dashboard not found")
            if row["deleted_at"] is not None:
                raise HTTPException(status_code=400, detail="Dashboard already in trash")
            await connection.execute(
                "UPDATE dashboards SET deleted_at=NOW() WHERE dashboard_id=$1 AND user_id=$2",
                dashboard_id, user_id
            )
        return {"message": "Dashboard moved to trash successfully", "dashboard_id": dashboard_id}
    except HTTPException:
        raise
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/restore/{dashboard_id}")
async def restore_dashboard(dashboard_id: int, user_id: int):
    if not db_pool:
        raise HTTPException(status_code=500, detail="Database instance missing.")
    try:
        async with db_pool.acquire() as connection:
            await connection.execute(
                "UPDATE dashboards SET deleted_at=NULL WHERE dashboard_id=$1 AND user_id=$2",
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
                SELECT dashboard_id, title, deleted_at FROM dashboards
                WHERE deleted_at IS NOT NULL AND user_id=$1 ORDER BY deleted_at DESC
                """, user_id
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
                SELECT d.dataset_id, ds.file_path FROM dashboards d
                LEFT JOIN datasets ds ON d.dataset_id = ds.dataset_id
                WHERE d.dashboard_id=$1
                """, dashboard_id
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
                    await connection.execute("DELETE FROM datasets WHERE dataset_id=$1", dataset_id)
                await connection.execute("DELETE FROM dashboards WHERE dashboard_id=$1", dashboard_id)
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
                await connection.execute("DELETE FROM dashboards WHERE workspace_id=$1", workspace_id)
                status = await connection.execute("DELETE FROM workspaces WHERE workspace_id=$1", workspace_id)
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
                SELECT db.dataset_id, d.file_path FROM dashboards db
                LEFT JOIN datasets d ON db.dataset_id = d.dataset_id
                WHERE db.dashboard_id=$1 AND db.user_id=$2
                """, dashboard_id, user_id
            )
            
            if not row:
                raise HTTPException(status_code=404, detail="Dashboard not found")
                
            dataset_id = row["dataset_id"]
            file_path = row["file_path"]
            
            # Safely delete file if it exists
            if file_path and os.path.exists(file_path):
                try:
                    os.remove(file_path)
                except Exception as e:
                    print(f"Failed to delete file: {e}")
                    
            # Safely run the database deletions
            async with connection.transaction():
                if dataset_id:
                    await connection.execute("DELETE FROM datasets WHERE dataset_id=$1", dataset_id)
                    
                await connection.execute(
                    "DELETE FROM dashboards WHERE dashboard_id=$1 AND user_id=$2",
                    dashboard_id, user_id
                )
                return {"message": "Project and file deleted permanently"}
    except HTTPException:
        raise HTTPException(status_code=500, detail="Error deleting project permanently.")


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
        metadata       = payload.get("metadata", {})
        user_id        = payload.get("user_id", 1)

        if not records:
            raise HTTPException(status_code=400, detail="No data records provided.")

        df        = pd.DataFrame(records)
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
                    INSERT INTO datasets (user_id, dataset_name, file_path, file_type,
                                         file_size, row_count, status, created_at)
                    VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING dataset_id
                    """,
                    user_id, title, f"batch://{metadata.get('source_file', 'unknown')}",
                    "json", 0, len(df), "processed", datetime.now()
                )
                column_data = [
                    (dataset_id, col, str(df[col].dtype), idx)
                    for idx, col in enumerate(df.columns)
                ]
                await connection.executemany(
                    """
                    INSERT INTO dataset_columns (dataset_id, column_name, column_type, column_index)
                    VALUES ($1,$2,$3,$4)
                    """,
                    column_data
                )
                dashboard_id = await connection.fetchval(
                    """
                    INSERT INTO dashboards (user_id, dataset_id, title, dashboard_type, layout_config, created_at)
                    VALUES ($1,$2,$3,$4,$5,$6) RETURNING dashboard_id
                    """,
                    user_id, dataset_id, title, dashboard_type,
                    json.dumps(dashboard, default=str), datetime.now()
                )
        return {"status": "success", "dashboard_id": dashboard_id, "message": f"Ingested '{title}'"}

    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Ingestion failed: {str(e)}")
    



# ---------------------------------------------------------------------------
# User Profile Notifications
# ---------------------------------------------------------------------------
# 1. Update the payload properties to map cleanly to your features
class NotificationSettingsPayload(BaseModel):
    enable_workspace_activity: bool       # Workspace Activity Summary
    enable_security_alerts: bool          # Security & Account Alerts
    enable_ai_prompts_summary: bool       # AI Recommendation Engine Prompts

# 2. Fix the GET Endpoint to fetch your custom altered columns
@app.get("/api/users/{user_id}/notifications")
async def get_user_notifications(user_id: int):
    if not db_pool:
        raise HTTPException(status_code=500, detail="Database engine missing.")
    try:
        async with db_pool.acquire() as connection:
            row = await connection.fetchrow(
                """
                SELECT enable_workspace_activity, enable_security_alerts, enable_ai_prompts_summary 
                FROM users WHERE user_id = $1
                """, 
                user_id
            )
            if not row:
                raise HTTPException(status_code=404, detail="User records not found.")
            return dict(row)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database fetch error: {str(e)}")

# 3. Add the complete PUT Endpoint to capture frontend state changes
@app.put("/api/users/{user_id}/notifications")
async def update_user_notifications(user_id: int, payload: NotificationSettingsPayload):
    if not db_pool:
        raise HTTPException(status_code=500, detail="Database engine missing.")
    try:
        async with db_pool.acquire() as connection:
            await connection.execute(
                """
                UPDATE users 
                SET enable_workspace_activity = $1, 
                    enable_security_alerts = $2, 
                    enable_ai_prompts_summary = $3
                WHERE user_id = $4
                """,
                payload.enable_workspace_activity,
                payload.enable_security_alerts,
                payload.enable_ai_prompts_summary,
                user_id
            )
            return {"status": "success", "message": "Notification preferences updated successfully."}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database update error: {str(e)}")
    



# PUT: Modify individual states
@app.put("/api/users/{user_id}/notifications")
async def update_user_notifications(user_id: int, payload: NotificationSettingsPayload):
    if not db_pool:
        raise HTTPException(status_code=500, detail="Database engine missing.")
    try:
        async with db_pool.acquire() as connection:
            await connection.execute(
                """
                UPDATE users 
                SET notify_email_activity = $1, notify_email_security = $2, notify_push_suggestions = $3
                WHERE user_id = $4
                """,
                payload.notify_email_activity, payload.notify_email_security, payload.notify_push_suggestions, user_id
            )
            return {"status": "success", "message": "Notification preferences synced successfully."}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database update failure: {str(e)}")


# ---------------------------------------------------------------------------
# User Profile Updates
# ---------------------------------------------------------------------------
class ProfileUpdatePayload(BaseModel):
    username: str
    email: EmailStr
    password: Optional[str] = None

@app.put("/api/users/{user_id}")
async def update_user_profile(user_id: int, payload: ProfileUpdatePayload):
    if not db_pool:
        raise HTTPException(status_code=500, detail="Database not initialized.")
    try:
        async with db_pool.acquire() as connection:
            # Prevent email collision checks across alternate accounts
            collision = await connection.fetchval(
                "SELECT 1 FROM users WHERE email = $1 AND user_id != $2", payload.email, user_id
            )
            if collision:
                raise HTTPException(status_code=400, detail="This email address is already taken.")

            if payload.password and payload.password.strip():
                # If a new password is typed, update password alongside fields
                await connection.execute(
                    """
                    UPDATE users 
                    SET username = $1, email = $2, password = $3, last_active = NOW() 
                    WHERE user_id = $4
                    """,
                    payload.username, payload.email, payload.password, user_id
                )
            else:
                # Keep existing password unchanged
                await connection.execute(
                    """
                    UPDATE users 
                    SET username = $1, email = $2, last_active = NOW() 
                    WHERE user_id = $3
                    """,
                    payload.username, payload.email, user_id
                )

            # Pull and return the freshly updated user record row
            updated_user = await connection.fetchrow(
                "SELECT user_id, username, email, role, avatar_url, last_active, last_login FROM users WHERE user_id = $1",
                user_id
            )
            return {"status": "success", "user": dict(updated_user)}
    except HTTPException as he:
        raise he
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database update failed: {str(e)}")


# ---------------------------------------------------------------------------
# ✅ FIXED: Invitation Acceptance
#
# The original code only wrote to workspace_members when an invite was accepted.
# That was not enough — the dashboard visibility query never checked workspace_members.
# Now we also call grant_workspace_dashboards_to_user() which populates
# user_dashboard_access for every dashboard in that workspace, making them
# immediately visible to User B on their landing page.
# ---------------------------------------------------------------------------

@app.post("/api/invite/accept")
async def accept_invitation(payload: dict):
    print("\n--- 📥 RECEIVED /api/invite/accept REQUEST ---")
    print(f"Payload data received: {payload}")

    if not db_pool:
        raise HTTPException(status_code=500, detail="Database connection pool missing.")

    token   = payload.get("token")
    user_id = payload.get("user_id")

    if not token or not user_id:
        raise HTTPException(status_code=400, detail="Token and user_id are required fields.")

    try:
        async with db_pool.acquire() as connection:
            async with connection.transaction():
                # 1. Fetch details of the invitation
                invite = await connection.fetchrow(
                    """
                    SELECT workspace_id, role, status, created_by as inviter_id 
                    FROM workspace_invites 
                    WHERE token = $1
                    """, 
                    token
                )

                if not invite:
                    print(f"❌ FAILED: No invitation row found matching token: {token}")
                    raise HTTPException(status_code=404, detail="Invitation token is invalid or expired.")

                workspace_id = invite["workspace_id"]
                role         = invite["role"]
                inviter_id   = invite["inviter_id"]

                print(f"🔗 FOUND INVITATION: Workspace ID: {workspace_id} | Inviter ID: {inviter_id} | Role: {role}")

                if invite["status"] == "accepted":
                    print("⚠️ WARNING: This invitation has already been accepted previously.")
                    return {"status": "already_accepted", "message": "This invitation was already accepted."}

                # 2. Mark the *invite record* as accepted (this table does have a status column)
                await connection.execute(
                    "UPDATE workspace_invites SET status = 'accepted' WHERE token = $1", token
                )
                print("✅ UPDATED: Invitation table status set to 'accepted'.")

                # 3. Add user to workspace_members (upsert) WITHOUT using a status column
                already_member = await connection.fetchval(
                    "SELECT 1 FROM workspace_members WHERE workspace_id = $1 AND user_id = $2",
                    workspace_id, int(user_id)
                )

                if already_member:
                    await connection.execute(
                        """
                        UPDATE workspace_members 
                        SET role = $3 
                        WHERE workspace_id = $1 AND user_id = $2
                        """,
                        workspace_id, int(user_id), role
                    )
                    print(f"🔄 UPSERT: User {user_id} role updated in workspace {workspace_id}.")
                else:
                    await connection.execute(
                        """
                        INSERT INTO workspace_members (workspace_id, user_id, role) 
                        VALUES ($1, $2, $3)
                        """,
                        workspace_id, int(user_id), role
                    )
                    print(f"📝 INSERT: User {user_id} added to workspace_members as '{role}'.")

                # 🚀 4. Link dashboards belonging to this workspace OR dashboards owned by the inviter
                dashboards = await connection.fetch(
                    """
                    SELECT dashboard_id, title, workspace_id, user_id
                    FROM dashboards 
                    WHERE (workspace_id = $1 OR user_id = $2)
                      AND deleted_at IS NULL
                    """,
                    workspace_id, inviter_id
                )

                print(f"📋 QUERY MATCHES: Found {len(dashboards)} dashboards via matching workspace or inviter ownership fallback.")

                # Loop through and link rows into user_dashboard_access for User B
                for db in dashboards:
                    assigned_role = 'viewer' if role == 'member' else 'editor'
                    
                    await connection.execute(
                        """
                        INSERT INTO user_dashboard_access (user_id, dashboard_id, role)
                        VALUES ($1, $2, $3)
                        ON CONFLICT (user_id, dashboard_id) DO UPDATE SET role = EXCLUDED.role
                        """,
                        int(user_id), db["dashboard_id"], assigned_role
                    )
                    print(f"   👉 Linked Access: User ID {user_id} ──► Dashboard #{db['dashboard_id']} ('{db['title']}') as [{assigned_role}]")

        print("🎉 SUCCESS: Invite acceptance transaction committed successfully!\n")
        return {"status": "success", "message": "Successfully joined workspace and synced all dashboards!"}

    except HTTPException:
        raise
    except Exception as e:
        print("💥 CRITICAL DATABASE TRANSACTION ERROR:")
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Failed to process invite acceptance: {str(e)}")

# ---------------------------------------------------------------------------
# ✅ NEW: Invitation Rejection
#
# TeamView was calling port 5000 (Express) for reject, which was wrong —
# workspace_invites lives in PostgreSQL, managed by this FastAPI server.
# This endpoint marks the invite as 'rejected' so it disappears from the
# incoming invites list and cannot be re-used.
# ---------------------------------------------------------------------------

@app.post("/api/invite/reject")
async def reject_invitation(payload: dict):
    if not db_pool:
        raise HTTPException(status_code=500, detail="Database connection pool missing.")

    token = payload.get("token")
    if not token:
        raise HTTPException(status_code=400, detail="Token is required.")

    try:
        async with db_pool.acquire() as connection:
            invite = await connection.fetchrow(
                "SELECT invite_id, status FROM workspace_invites WHERE token = $1", token
            )
            if not invite:
                raise HTTPException(status_code=404, detail="Invitation token is invalid or expired.")

            if invite["status"] in ("accepted", "rejected"):
                return {"status": invite["status"], "message": f"Invite already {invite['status']}."}

            await connection.execute(
                "UPDATE workspace_invites SET status = 'rejected' WHERE token = $1", token
            )

        return {"status": "rejected", "message": "Invitation rejected successfully."}

    except HTTPException:
        raise
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Failed to reject invitation: {str(e)}")


# ---------------------------------------------------------------------------
# Invite & Workspace Query Endpoints  (FastAPI port 8000)
#
# TeamView was calling port 5000 (Express) for member lists and invite
# queries, but the Express workspace router only has two routes:
#   GET  /workspaces/:id/members
#   DELETE /workspaces/:id/members/:uid
# There are NO invite-read routes in Express at all.
# All of these are now served by FastAPI so every invite operation
# (send, list incoming, list sent, accept, reject) uses port 8000.
# ---------------------------------------------------------------------------

@app.get("/api/invites/incoming/{user_id}")
async def get_incoming_invites(user_id: int):
    if not db_pool:
        raise HTTPException(status_code=500, detail="Database pool missing.")
    try:
        async with db_pool.acquire() as connection:
            # First, fetch User B's email from the users table using their session user_id
            user_email = await connection.fetchval(
                "SELECT email FROM users WHERE user_id = $1", user_id
            )
            if not user_email:
                return []

            # Find all pending invites matching their email string.
            # We join with the workspaces and users tables to display who sent it.
            rows = await connection.fetch(
                """
                SELECT 
                    wi.invite_id,
                    wi.email,
                    wi.role,
                    wi.status,
                    wi.token,
                    w.name AS workspace_name,
                    u.username AS inviter_username,
                    u.email AS inviter_email
                FROM workspace_invites wi
                JOIN workspaces w ON wi.workspace_id = w.workspace_id
                JOIN users u ON wi.created_by = u.user_id
                WHERE LOWER(wi.email) = LOWER($1) AND wi.status = 'pending'
                ORDER BY wi.invite_id DESC
                """,
                user_email
            )
            
            return [
                {
                    "invite_id": r["invite_id"],
                    "email": r["email"],
                    "role": r["role"],
                    "status": r["status"],
                    "token": r["token"],
                    "workspace_name": r["workspace_name"],
                    "inviter_username": r["inviter_username"],
                    "inviter_email": r["inviter_email"]
                }
                for r in rows
            ]
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/invites/sent/{workspace_id}")
async def get_sent_invites(workspace_id: int):
    if not db_pool:
        raise HTTPException(status_code=500, detail="Database connection pool missing.")
    try:
        async with db_pool.acquire() as connection:
            rows = await connection.fetch(
                """
                SELECT wi.invite_id, wi.email, wi.role, wi.status, wi.token,
                       w.name AS workspace_name
                FROM workspace_invites wi
                JOIN workspaces w ON wi.workspace_id = w.workspace_id
                WHERE wi.workspace_id = $1
                ORDER BY wi.created_at DESC
                """,
                workspace_id,
            )

        return [
            {
                "invite_id":      row["invite_id"],
                "email":          row["email"],
                "role":           row["role"],
                "status":         row["status"],
                "token":          row["token"],
                "workspace_name": row["workspace_name"],
            }
            for row in rows
        ]
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))





@app.get("/api/workspaces/{workspace_id}/members")
async def get_workspace_members_and_invites(workspace_id: int):
    if not db_pool:
        raise HTTPException(status_code=500, detail="Database pool missing.")
    try:
        async with db_pool.acquire() as connection:
            # 1. Fetch current active members from workspace_members
            member_rows = await connection.fetch(
                """
                SELECT wm.id, wm.user_id, wm.role, u.username, u.email, 'Joined' as status
                FROM workspace_members wm
                JOIN users u ON wm.user_id = u.user_id
                WHERE wm.workspace_id = $1
                """,
                workspace_id,
            )
            
            # 2. Fetch pending invitations from workspace_invites
            invite_rows = await connection.fetch(
                """
                SELECT invite_id as id, NULL as user_id, role, email as username, email, 'Pending Invite' as status
                FROM workspace_invites
                WHERE workspace_id = $1 AND status = 'pending'
                """,
                workspace_id,
            )
            
            # Combine both lists together
            team_roster = []
            for r in member_rows:
                team_roster.append({
                    "id": r["id"],
                    "user_id": r["user_id"],
                    "username": r["username"],
                    "email": r["email"],
                    "role": r["role"],
                    "status": r["status"]  # "Joined"
                })
                
            for r in invite_rows:
                team_roster.append({
                    "id": r["id"],
                    "user_id": r["user_id"],
                    "username": r["username"],
                    "email": r["email"],
                    "role": r["role"],
                    "status": r["status"]  # "Pending Invite"
                })

            return team_roster
            
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


@app.delete("/api/workspaces/{workspace_id}/members/{user_id}")
async def remove_workspace_member_fastapi(workspace_id: int, user_id: int):
    if not db_pool:
        raise HTTPException(status_code=500, detail="Database connection pool missing.")
    try:
        async with db_pool.acquire() as connection:
            async with connection.transaction():
                result = await connection.execute(
                    "DELETE FROM workspace_members WHERE workspace_id = $1 AND user_id = $2",
                    workspace_id, user_id,
                )
                if result == "DELETE 0":
                    raise HTTPException(status_code=404, detail="Member not found in workspace.")
                # Also revoke dashboard access rows for this workspace
                await connection.execute(
                    """
                    DELETE FROM user_dashboard_access
                    WHERE user_id = $1
                      AND dashboard_id IN (
                          SELECT dashboard_id FROM dashboards WHERE workspace_id = $2
                      )
                    """,
                    user_id, workspace_id,
                )
        return {"message": "Member removed successfully."}
    except HTTPException:
        raise
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/invite")
async def send_invite_fastapi(payload: dict):
    if not db_pool:
        raise HTTPException(status_code=500, detail="Database connection pool missing.")

    workspace_id = payload.get("workspace_id")
    email        = (payload.get("email") or "").strip().lower()
    role         = payload.get("role", "member")
    user_id      = payload.get("user_id")

    if not workspace_id or not email or not user_id:
        raise HTTPException(status_code=400, detail="workspace_id, email, and user_id are required.")

    import secrets
    from datetime import timedelta

    try:
        async with db_pool.acquire() as connection:
            existing = await connection.fetchval(
                """
                SELECT invite_id FROM workspace_invites
                WHERE workspace_id = $1 AND email = $2 AND status = 'pending'
                """,
                workspace_id, email,
            )
            if existing:
                raise HTTPException(status_code=409, detail="A pending invite already exists for this email.")

            token      = secrets.token_urlsafe(32)
            expires_at = datetime.now() + timedelta(days=7)

            invite_id = await connection.fetchval(
                """
                INSERT INTO workspace_invites
                    (workspace_id, email, role, token, status, expires_at, created_by)
                VALUES ($1, $2, $3, $4, 'pending', $5, $6)
                RETURNING invite_id
                """,
                workspace_id, email, role, token, expires_at, user_id,
            )

        return {"invite_id": invite_id, "token": token, "message": "Invite sent successfully."}

    except HTTPException:
        raise
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


# ---------------------------------------------------------------------------
# Learning Layer
# ---------------------------------------------------------------------------

@app.post("/api/learn")
async def learn_from_dataset(payload: dict):
    if not db_pool:
        raise HTTPException(status_code=500, detail="Database not initialized.")
    try:
        source    = payload.get("source", "unknown")
        row_count = payload.get("row_count", 0)
        col_count = payload.get("column_count", 0)
        vocab     = payload.get("vocabulary", {})

        # Persist to knowledge_store.json only (dataset_knowledge table schema
        # differs from what this payload contains — safe to skip DB write here)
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
            "source":               source,
            "rows_learned":         row_count,
            "columns":              col_count,
            "total_datasets_known": store["total_datasets"],
        }
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Learning failed: {str(e)}")

# ------------------------------------------------
# DATABASE BACKUP INFORMATION
# ------------------------------------------------

@app.get("/admin/database/backup-info")
def get_database_backup_info():

    # Check database connection
    try:
        import psycopg2

        connection = psycopg2.connect(
            host=DB_HOST,
            database=DB_NAME,
            user=DB_USER,
            password=DB_PASS,
        )

        cursor = connection.cursor()

        # Get PostgreSQL database size
        cursor.execute(
            "SELECT pg_database_size(%s)",
            (DB_NAME,)
        )

        database_size = cursor.fetchone()[0]

        cursor.close()
        connection.close()

        database_connected = True

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Database connection failed: {str(e)}"
        )

    # Find backup files
    backups = []

    if BACKUP_DIR.exists():

        for file in BACKUP_DIR.glob("*.dump"):

            try:
                stat = file.stat()

                backups.append({
                    "filename": file.name,
                    "size": stat.st_size,
                    "created_at": datetime.fromtimestamp(
                        stat.st_mtime
                    ).isoformat(),
                })

            except OSError:
                continue

    # Sort newest first
    backups.sort(
        key=lambda x: x["created_at"],
        reverse=True
    )

    return {
        "success": True,
        "database_name": DB_NAME,
        "database_size": database_size,
        "backup_count": len(backups),
        "last_backup": backups[0] if backups else None,
        "database_connected": database_connected,
    }


# ------------------------------------------------
# DATABASE BACKUP HISTORY
# ------------------------------------------------

@app.get("/admin/database/backups")
def get_database_backups():

    backups = []

    if not BACKUP_DIR.exists():
        return {
            "success": True,
            "backups": []
        }

    for file in BACKUP_DIR.glob("*.dump"):

        try:

            stat = file.stat()

            backups.append({
                "filename": file.name,
                "size": stat.st_size,
                "created_at": datetime.fromtimestamp(
                    stat.st_mtime
                ).isoformat(),
            })

        except OSError:
            continue

    # Newest backup first
    backups.sort(
        key=lambda x: x["created_at"],
        reverse=True
    )

    return {
        "success": True,
        "backups": backups
    }


# ---------------------------------------------------------------------------
# AI Query Assistant
# ---------------------------------------------------------------------------

@app.post("/ai-query")
async def ai_query(payload: dict):
    if not db_pool:
        raise HTTPException(status_code=500, detail="Database not initialized.")

    knowledge     = load_knowledge_context()
    context_block = build_ai_context_block(knowledge)
    if context_block:
        payload["system_context"] = context_block

    dashboard_id = payload.get("dashboard_id")
    if dashboard_id and db_pool:
        async with db_pool.acquire() as conn:
            row = await conn.fetchrow(
                """
                SELECT ds.file_path
                FROM dashboards db
                JOIN datasets ds ON db.dataset_id = ds.dataset_id
                WHERE db.dashboard_id = $1
                """,
                int(dashboard_id),
            )
        if row and row["file_path"]:
            df = await anyio.to_thread.run_sync(FileDataLoader.load, row["file_path"])
            if df is not None and not df.empty:
                payload["_dataframe"] = df

    session_id = payload.get("session_id")
    result     = process_ai_query(payload, session_id=session_id)

    brain_meta = result.get("_brain")
    if brain_meta:
        logger.info(
            f"[BRAIN] intent={brain_meta['intent']} | "
            f"confidence={brain_meta['confidence']} | "
            f"session={brain_meta['session_id']}"
        )

    return result
