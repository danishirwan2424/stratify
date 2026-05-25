# chart_recommender.py

import pandas as pd

from python.core.chart_analyzers.bar_analyzer import BarAnalyzer
from python.core.chart_analyzers.line_analyzer import LineAnalyzer
from python.core.chart_analyzers.pie_analyzer import PieAnalyzer
from python.core.chart_analyzers.scatter_analyzer import ScatterAnalyzer
from python.core.chart_analyzers.area_analyzer import AreaAnalyzer
from python.core.chart_analyzers.stacked_analyzer import StackedAnalyzer


class ChartRecommender:

    ANALYZERS = [
        BarAnalyzer,
        LineAnalyzer,
        PieAnalyzer,
        ScatterAnalyzer,
        AreaAnalyzer,
        StackedAnalyzer,
    ]

    @staticmethod
    def recommend(df: pd.DataFrame, limit: int = 6):
        # ... rest of your method
        numeric_cols = df.select_dtypes(include="number").columns.tolist()
        categorical_cols = df.select_dtypes(exclude="number").columns.tolist()

        recommendations = []

        for analyzer in ChartRecommender.ANALYZERS:
            try:
                result = analyzer.analyze(
                    df=df,
                    numeric_cols=numeric_cols,
                    categorical_cols=categorical_cols,
                )

                if result:
                    recommendations.append(result)

            except TypeError:
                # fallback for analyzers with different signatures
                try:
                    result = analyzer.analyze(df, numeric_cols)

                    if result:
                        recommendations.append(result)

                except Exception:
                    continue

            except Exception:
                continue

        # -------------------------
        # Sort by score descending
        # -------------------------
        recommendations.sort(
            key=lambda x: x.get("score", 50),
            reverse=True
        )

        # -------------------------
        # Deduplicate by chart type
        # -------------------------
        seen = set()
        unique = []

        for rec in recommendations:
            chart_type = rec["chart"]["type"]

            if chart_type not in seen:
                unique.append(rec)
                seen.add(chart_type)

        # -------------------------
        # Return chart configs only
        # -------------------------
        return [
            rec["chart"]
            for rec in unique[:limit]
        ]