from fastapi import FastAPI, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware

from python.services.excel_service import ExcelService
from python.core.parser import Parser
from python.core.engine import Engine
from python.core.dashboard_generator import DashboardGenerator

app = FastAPI()

# CORS FIX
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


@app.get("/")
def root():
    return {"message": "Stratify API running"}


@app.post("/upload-excel")
async def upload_excel(
    file: UploadFile = File(...),
    project_name: str = Form(...),
    project_type: str = Form(...)
):

    # 1. Save file
    file_path = await ExcelService.save_file(file)

    # 2. Read Excel
    df = ExcelService.read_excel(file_path)

    # 3. Parse schema
    schema = Parser.analyze_dataframe(df)

    # 4. Dashboard type
    dashboard_type = Engine.detect_dashboard_type(project_type)

    # 5. Generate dashboard
    dashboard = DashboardGenerator.generate(schema, dashboard_type)

    return {
        "message": "Dashboard generated successfully",
        "project_name": project_name,
        "project_type": project_type,
        "dashboard_type": dashboard_type,
        "schema": schema,
        "dashboard": dashboard
    }