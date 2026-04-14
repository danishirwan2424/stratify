import pandas as pd

class Parser:

    @staticmethod
    def analyze_dataframe(df: pd.DataFrame):
        schema = {
            "columns": [],
            "time": [],
            "metric": [],
            "category": [],
            "id": [],
            "priority_metric": None,
            "metadata": {}
        }

        priority_keywords = ["revenue", "sales", "profit", "amount", "total"]

        for col in df.columns:
            col_lower = col.lower()
            dtype = str(df[col].dtype)

            schema["columns"].append(col)

            # =========================
            # 🔥 CLEAN COLUMN (convert numeric if possible)
            # =========================
            try:
                df[col] = pd.to_numeric(df[col])
            except:
                pass

            # =========================
            # 🔥 SAMPLE VALUES
            # =========================
            sample_values = df[col].dropna().head(5).tolist()
            unique_count = df[col].nunique()

            schema["metadata"][col] = {
                "dtype": dtype,
                "unique_values": unique_count,
                "sample": sample_values
            }

            # =========================
            # 🔥 1. ID DETECTION
            # =========================
            if "id" in col_lower:
                schema["id"].append(col)
                continue

            # =========================
            # 🔥 2. TIME DETECTION
            # =========================
            if any(word in col_lower for word in ["date", "time", "month", "year"]):
                schema["time"].append(col)
                continue

            # detect datetime from values
            try:
                df[col] = pd.to_datetime(df[col])
                schema["time"].append(col)
                continue
            except:
                pass

            # =========================
            # 🔥 3. METRIC DETECTION
            # =========================
            if "int" in dtype or "float" in dtype:
                schema["metric"].append(col)
                continue

            # detect numeric-like strings
            try:
                numeric_test = pd.to_numeric(df[col], errors="coerce")
                if numeric_test.notnull().sum() > len(df[col]) * 0.8:
                    schema["metric"].append(col)
                    continue
            except:
                pass

            # =========================
            # 🔥 4. CATEGORY DETECTION
            # =========================
            if unique_count < 50:
                schema["category"].append(col)
            else:
                # fallback
                schema["category"].append(col)

        # =========================
        # 🔥 PRIORITY METRIC (SMART KPI)
        # =========================
        for col in schema["metric"]:
            if any(keyword in col.lower() for keyword in priority_keywords):
                schema["priority_metric"] = col
                break

        if not schema["priority_metric"] and schema["metric"]:
            schema["priority_metric"] = schema["metric"][0]

        return schema