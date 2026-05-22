# parser.py
# This file is responsible for analyzing
# a dataset structure and intelligently
# classifying each column
# (metric, category, time, ID, etc.).

# -----------------------------
# IMPORTS
# -----------------------------

# pandas
# Used for DataFrame analysis
# and data type conversion.
import pandas as pd


# -----------------------------
# CLASS: Parser
# -----------------------------
# Main schema detection engine.
# Determines what each column
# represents in the dataset.

class Parser:

    # -----------------------------
    # analyze_dataframe(df)
    # -----------------------------
    # Main function for detecting
    # dataset schema.
    #
    # Input:
    # df = Pandas DataFrame

    @staticmethod
    def analyze_dataframe(df: pd.DataFrame):

        # Step 1:
        # Initialize schema object.
        schema = {
            "columns": [],          # all columns
            "time": [],             # time/date columns
            "metric": [],           # numeric metrics
            "category": [],         # categorical columns
            "id": [],               # identifier columns
            "priority_metric": None,
            "metadata": {},
            "classifications": {}
        }


        # -------------------------
        # PRIORITY KEYWORDS
        # -------------------------
        # Used to detect
        # the most important metric.
        #
        # Example:
        # revenue, sales, profit
        priority_keywords = [
            "revenue",
            "sales",
            "profit",
            "amount",
            "total"
        ]


        # -------------------------
        # SEMANTIC PATTERNS
        # -------------------------
        # Used to infer
        # business meaning
        # from column names.

        # financial:
        # revenue, cost, margin

        # time:
        # date, month, year

        # geo:
        # country, region, city

        # person:
        # employee, customer

        # ratio:
        # rate, percentage

        # id:
        # id, uuid, code
        semantic_patterns = {
            "financial": [
                "revenue",
                "sales",
                "profit",
                "cost",
                "expense",
                "margin"
            ],
            "time": [
                "date",
                "month",
                "quarter",
                "year",
                "period"
            ],
            "geo": [
                "country",
                "region",
                "city",
                "state"
            ],
            "person": [
                "employee",
                "customer",
                "user",
                "name"
            ],
            "ratio": [
                "rate",
                "percentage",
                "percent",
                "%",
                "ratio"
            ],
            "id": [
                "id",
                "uuid",
                "code",
                "number",
                "ref"
            ]
        }

        total_rows = len(df)


        # -------------------------
        # COLUMN ANALYSIS LOOP
        # -------------------------
        for col in df.columns:
            col_lower = str(col).lower()

            # Save all columns
            schema["columns"].append(col)

            original_dtype = str(df[col].dtype)


            # ---------------------
            # SAMPLE / PROFILING
            # ---------------------
            # Collect basic metadata.

            # sample_values:
            # First 5 non-null values

            # unique_count:
            # Number of distinct values

            # cardinality_ratio:
            # unique / total rows
            sample_values = (
                df[col]
                .dropna()
                .head(5)
                .tolist()
            )

            unique_count = (
                df[col]
                .nunique(dropna=True)
            )

            cardinality_ratio = (
                unique_count / total_rows
                if total_rows else 0
            )

            schema["metadata"][col] = {
                "dtype": original_dtype,
                "unique_values": unique_count,
                "cardinality_ratio":
                round(cardinality_ratio, 4),
                "sample": sample_values
            }


            # ---------------------
            # SEMANTIC ROLE DETECTION
            # ---------------------
            # Detect business meaning
            # from column names.
            semantic_role = None

            for role, keywords in semantic_patterns.items():
                if any(
                    keyword in col_lower
                    for keyword in keywords
                ):
                    semantic_role = role
                    break


            # ---------------------
            # ID DETECTION
            # ---------------------
            # Detect identifiers
            # like:
            # customer_id
            # product_code
            if semantic_role == "id":
                schema["id"].append(col)

                schema["classifications"][col] = {
                    "type": "id",
                    "confidence": 0.95,
                    "semantic_role":
                    "identifier"
                }
                continue


            # ---------------------
            # TIME DETECTION
            # Name-Based
            # ---------------------
            # Detect based on
            # column names.
            if semantic_role == "time":
                schema["time"].append(col)

                schema["classifications"][col] = {
                    "type": "time",
                    "confidence": 0.9,
                    "semantic_role":
                    "temporal"
                }
                continue


            # ---------------------
            # TIME DETECTION
            # Value-Based
            # ---------------------
            # Detect columns where
            # 70%+ values
            # can be parsed as dates.
            try:
                parsed_dates = pd.to_datetime(
                    df[col],
                    errors="coerce",
                    format="mixed"
                )

                if (
                    parsed_dates.notnull().sum()
                    > total_rows * 0.7
                ):
                    schema["time"].append(col)

                    schema["classifications"][col] = {
                        "type": "time",
                        "confidence": 0.85,
                        "semantic_role":
                        "temporal"
                    }
                    continue

            except:
                pass


            # ---------------------
            # METRIC DETECTION
            # ---------------------
            # Detect numeric columns.
            #
            # If 80%+ values
            # can be converted
            # to numeric.
            numeric_test = pd.to_numeric(
                df[col],
                errors="coerce"
            )

            if (
                numeric_test.notnull().sum()
                > total_rows * 0.8
            ):
                schema["metric"].append(col)

                schema["classifications"][col] = {
                    "type": "metric",
                    "confidence": 0.92,
                    "semantic_role":
                    semantic_role or "numeric"
                }

                # Add numeric stats
                schema["metadata"][col]["stats"] = {
                    "min":
                    float(numeric_test.min())
                    if numeric_test.notnull().any()
                    else None,

                    "max":
                    float(numeric_test.max())
                    if numeric_test.notnull().any()
                    else None,

                    "mean":
                    float(numeric_test.mean())
                    if numeric_test.notnull().any()
                    else None,
                }
                continue


            # ---------------------
            # CATEGORY DETECTION
            # ---------------------
            # Everything else
            # becomes category.
            category_type = "high_cardinality"

            if cardinality_ratio < 0.05:
                category_type = "low_cardinality"
            elif cardinality_ratio < 0.3:
                category_type = (
                    "medium_cardinality"
                )

            schema["category"].append(col)

            schema["classifications"][col] = {
                "type": "category",
                "confidence": 0.8,
                "semantic_role":
                semantic_role or "dimension",
                "cardinality_type":
                category_type
            }


        # -------------------------
        # PRIORITY METRIC SELECTION
        # -------------------------
        # Pick most important metric.

        # First:
        # Match priority keywords.
        for col in schema["metric"]:
            if any(
                keyword in col.lower()
                for keyword in priority_keywords
            ):
                schema["priority_metric"] = col
                break

        # Fallback:
        # First metric found.
        if (
            not schema["priority_metric"]
            and schema["metric"]
        ):
            schema["priority_metric"] = (
                schema["metric"][0]
            )

        return schema


# Final Purpose:
# This file acts as a smart
# dataset schema parser.
#
# Flow:
# Dataset loaded
# → Analyze each column
# → Detect IDs
# → Detect time columns
# → Detect metrics
# → Detect categories
# → Assign semantic roles
# → Build metadata
# → Select priority metric
# → Return schema
#
# Output Includes:
# ✔ Columns
# ✔ Metrics
# ✔ Categories
# ✔ Time fields
# ✔ IDs
# ✔ Metadata
# ✔ Classifications
# ✔ Priority metric
#
# Used for:
# dashboard generation,
# chart recommendations,
# analytics pipelines,
# intelligent data understanding.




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
            "metadata": {},
            "classifications": {}
        }

        priority_keywords = ["revenue", "sales", "profit", "amount", "total"]

        semantic_patterns = {
            "financial": ["revenue", "sales", "profit", "cost", "expense", "margin"],
            "time": ["date", "month", "quarter", "year", "period"],
            "geo": ["country", "region", "city", "state"],
            "person": ["employee", "customer", "user", "name"],
            "ratio": ["rate", "percentage", "percent", "%", "ratio"],
            "id": ["id", "uuid", "code", "number", "ref"]
        }

        total_rows = len(df)

        for col in df.columns:
            col_lower = str(col).lower()

            schema["columns"].append(col)

            original_dtype = str(df[col].dtype)

            # -------------------------
            # Sample / Profiling
            # -------------------------
            sample_values = df[col].dropna().head(5).tolist()
            unique_count = df[col].nunique(dropna=True)
            cardinality_ratio = unique_count / total_rows if total_rows else 0

            schema["metadata"][col] = {
                "dtype": original_dtype,
                "unique_values": unique_count,
                "cardinality_ratio": round(cardinality_ratio, 4),
                "sample": sample_values
            }

            # -------------------------
            # Semantic Role Detection
            # -------------------------
            semantic_role = None
            for role, keywords in semantic_patterns.items():
                if any(keyword in col_lower for keyword in keywords):
                    semantic_role = role
                    break

            # -------------------------
            # ID Detection
            # -------------------------
            if semantic_role == "id":
                schema["id"].append(col)
                schema["classifications"][col] = {
                    "type": "id",
                    "confidence": 0.95,
                    "semantic_role": "identifier"
                }
                continue

            # -------------------------
            # Time Detection (Name-Based)
            # -------------------------
            if semantic_role == "time":
                schema["time"].append(col)
                schema["classifications"][col] = {
                    "type": "time",
                    "confidence": 0.9,
                    "semantic_role": "temporal"
                }
                continue

            # -------------------------
            # Time Detection (Value-Based)
            # -------------------------
            try:
                parsed_dates = pd.to_datetime(
                    df[col],
                    errors="coerce",
                    format="mixed"
                )
                if parsed_dates.notnull().sum() > total_rows * 0.7:
                    schema["time"].append(col)
                    schema["classifications"][col] = {
                        "type": "time",
                        "confidence": 0.85,
                        "semantic_role": "temporal"
                    }
                    continue
            except:
                pass

            # -------------------------
            # Metric Detection
            # -------------------------
            numeric_test = pd.to_numeric(df[col], errors="coerce")

            if numeric_test.notnull().sum() > total_rows * 0.8:
                schema["metric"].append(col)

                schema["classifications"][col] = {
                    "type": "metric",
                    "confidence": 0.92,
                    "semantic_role": semantic_role or "numeric"
                }

                schema["metadata"][col]["stats"] = {
                    "min": float(numeric_test.min()) if numeric_test.notnull().any() else None,
                    "max": float(numeric_test.max()) if numeric_test.notnull().any() else None,
                    "mean": float(numeric_test.mean()) if numeric_test.notnull().any() else None,
                }

                continue

            # -------------------------
            # Category Detection
            # -------------------------
            category_type = "high_cardinality"

            if cardinality_ratio < 0.05:
                category_type = "low_cardinality"
            elif cardinality_ratio < 0.3:
                category_type = "medium_cardinality"

            schema["category"].append(col)

            schema["classifications"][col] = {
                "type": "category",
                "confidence": 0.8,
                "semantic_role": semantic_role or "dimension",
                "cardinality_type": category_type
            }

        # -------------------------
        # Priority Metric Selection
        # -------------------------
        for col in schema["metric"]:
            if any(keyword in col.lower() for keyword in priority_keywords):
                schema["priority_metric"] = col
                break

        if not schema["priority_metric"] and schema["metric"]:
            schema["priority_metric"] = schema["metric"][0]

        return schema