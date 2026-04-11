class Parser:
    @staticmethod
    def analyze_dataframe(df):
        schema = {
            "columns": [],
            "numeric": [],
            "categorical": []
        }

        for col in df.columns:
            dtype = str(df[col].dtype)

            schema["columns"].append(col)

            if "int" in dtype or "float" in dtype:
                schema["numeric"].append(col)
            else:
                schema["categorical"].append(col)

        return schema