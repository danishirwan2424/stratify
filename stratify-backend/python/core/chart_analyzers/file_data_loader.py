"""
file_data_loader.py
====================
Reads a dataset file from disk into a clean pd.DataFrame.

Supports: .xlsx, .xls, .csv, .json
Handles:  batch:// virtual paths (returns empty DataFrame gracefully)
"""

import os
import re
import pandas as pd
from typing import Optional


class FileDataLoader:

    @staticmethod
    def load(file_path: str) -> Optional[pd.DataFrame]:
        """
        Load a file into a DataFrame.

        Returns None on unrecoverable error so callers can
        fall back to dashboard.data without crashing.
        """
        if not file_path:
            return None

        # Batch-ingested datasets have no real file
        if file_path.startswith("batch://"):
            return None

        if not os.path.exists(file_path):
            print(f"[FileDataLoader] File not found: {file_path}")
            return None

        ext = os.path.splitext(file_path)[-1].lower()

        try:
            if ext in (".xlsx", ".xls"):
                df = FileDataLoader._read_excel(file_path)
            elif ext == ".csv":
                df = FileDataLoader._read_csv(file_path)
            elif ext == ".json":
                df = pd.read_json(file_path)
            else:
                # Unknown extension — try Excel first, then CSV
                try:
                    df = FileDataLoader._read_excel(file_path)
                except Exception:
                    df = FileDataLoader._read_csv(file_path)

            return FileDataLoader._clean(df)

        except Exception as e:
            print(f"[FileDataLoader] Failed to load {file_path}: {e}")
            return None

    # ── private helpers ───────────────────────────────────────────────────

    @staticmethod
    def _read_excel(path: str) -> pd.DataFrame:
        try:
            return pd.read_excel(path, engine="openpyxl")
        except Exception:
            return pd.read_excel(path)

    @staticmethod
    def _read_csv(path: str) -> pd.DataFrame:
        # Try common encodings in order
        for enc in ("utf-8", "utf-8-sig", "latin-1", "cp1252"):
            try:
                return pd.read_csv(path, encoding=enc)
            except (UnicodeDecodeError, Exception):
                continue
        raise ValueError(f"Could not decode CSV: {path}")

    @staticmethod
    def _clean(df: pd.DataFrame) -> pd.DataFrame:
        # Drop fully-unnamed columns (Unnamed: 0 artefacts)
        df = df.loc[:, ~df.columns.str.contains(r"^Unnamed", na=False)]
        # Strip leading/trailing whitespace from string columns
        str_cols = df.select_dtypes(include="object").columns
        df[str_cols] = df[str_cols].apply(lambda s: s.str.strip())
        # Replace NaN with None for JSON-safe serialisation
        df = df.where(pd.notnull(df), other=None)
        return df.reset_index(drop=True)