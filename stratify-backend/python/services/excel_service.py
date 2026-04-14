import pandas as pd
from fastapi import UploadFile
import os
import uuid
import shutil

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
UPLOAD_DIR = os.path.join(BASE_DIR, "uploads")

class ExcelService:

    @staticmethod
    async def save_file(file: UploadFile):
        os.makedirs(UPLOAD_DIR, exist_ok=True)

        file_id = str(uuid.uuid4())
        file_path = os.path.join(UPLOAD_DIR, f"{file_id}_{file.filename}")

        with open(file_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)

        return file_path

    @staticmethod
    def read_excel(file_path: str):
        df = pd.read_excel(file_path)
        return df