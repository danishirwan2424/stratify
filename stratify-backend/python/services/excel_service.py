# excel_service.py
# This file is responsible for handling Excel file uploads
# and reading Excel data into a Pandas DataFrame.

# -----------------------------
# IMPORTS
# -----------------------------

# pandas
# Used for reading Excel files into a DataFrame.

# UploadFile (FastAPI)
# Handles uploaded files from API requests.

# os
# Used for file path handling and directory creation.

# uuid
# Generates unique IDs for uploaded files
# to avoid filename conflicts.

# shutil
# Used to copy uploaded file content
# into a saved file.


# -----------------------------
# DIRECTORY SETUP
# -----------------------------

# BASE_DIR
# Gets the current file's directory path.

# UPLOAD_DIR
# Creates the path to the "uploads" folder
# where uploaded Excel files will be stored.


# -----------------------------
# CLASS: ExcelService
# -----------------------------
# Service class responsible for
# file saving and Excel reading.


    # -------------------------
    # save_file(file)
    # -------------------------
    # Async method for saving uploaded files.

    # Step 1:
    # Ensure the uploads folder exists.
    # Creates it if missing.

    # Step 2:
    # Generate a unique file ID using UUID.

    # Step 3:
    # Create a unique file path:
    # {uuid}_{original_filename}

    # Prevents duplicate file overwrite.

    # Step 4:
    # Open file in binary write mode ("wb").

    # Step 5:
    # Copy uploaded file content
    # into the new saved file.

    # Step 6:
    # Return the saved file path
    # so other services can use it.

    # Output:
    # Returns file path string.


    # -------------------------
    # read_excel(file_path)
    # -------------------------
    # Reads an Excel file from disk.

    # Step 1:
    # Use pandas.read_excel()
    # to load Excel data.

    # Step 2:
    # Convert Excel content
    # into a DataFrame.

    # Step 3:
    # Return DataFrame
    # for analysis, visualization,
    # or processing.

    # Output:
    # Returns Pandas DataFrame.


# Final Purpose:
# This file acts as the Excel handling service
# for the system:
# Upload → Save → Read → Return DataFrame
#
# Commonly used before data analysis,
# dashboards, or report generation.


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
        file_path = os.path.join(
            UPLOAD_DIR,
            f"{file_id}_{file.filename}"
        )

        with open(file_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)

        return file_path

    @staticmethod
    def read_excel(file_path: str):
        df = pd.read_excel(file_path)
        return df