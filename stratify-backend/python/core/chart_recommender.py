# chart_recommender.py
# This file is responsible for analyzing a dataset
# and recommending the best chart types
# based on data structure and scoring.

# -----------------------------
# IMPORTS
# -----------------------------

# pandas
# Used for DataFrame operations.
import pandas as pd

# Chart analyzers
# Each analyzer evaluates whether
# a specific chart type is suitable
# for the dataset.

# BarAnalyzer
# Checks if bar charts are suitable.
# Usually for categorical comparisons.

# LineAnalyzer
# Checks if line charts are suitable.
# Usually for trends / time-series.

# PieAnalyzer
# Checks if pie charts are suitable.
# Usually for percentage distributions.

# ScatterAnalyzer
# Checks if scatter plots are suitable.
# Usually for relationships between
# two numeric variables.

# AreaAnalyzer
# Checks if area charts are suitable.
# Usually for cumulative trends.

# StackedAnalyzer
# Checks if stacked charts are suitable.
# Usually for grouped comparisons.


# -----------------------------
# CLASS: ChartRecommender
# -----------------------------
# Main class that combines all analyzers
# and returns the best chart suggestions.

class ChartRecommender:

    # ANALYZERS
    # List of available chart analyzers.
    # Each analyzer attempts to analyze
    # the dataset independently.
    ANALYZERS = [
        BarAnalyzer,
        LineAnalyzer,
        PieAnalyzer,
        ScatterAnalyzer,
        AreaAnalyzer,
        StackedAnalyzer,
    ]


    # -----------------------------
    # recommend(df, limit=6)
    # -----------------------------
    # Main function for chart recommendation.
    #
    # Input:
    # df = Pandas DataFrame
    # limit = max number of chart results

    @staticmethod
    def recommend(df: pd.DataFrame, limit: int = 6):

        # Step 1:
        # Identify numeric columns
        # Example:
        # sales, revenue, amount
        numeric_cols = df.select_dtypes(
            include="number"
        ).columns.tolist()

        # Step 2:
        # Identify categorical columns
        # Example:
        # region, product, category
        categorical_cols = df.select_dtypes(
            exclude="number"
        ).columns.tolist()

        recommendations = []


        # -------------------------
        # Run all analyzers
        # -------------------------
        for analyzer in ChartRecommender.ANALYZERS:
            try:

                # Standard analyzer call
                result = analyzer.analyze(
                    df=df,
                    numeric_cols=numeric_cols,
                    categorical_cols=categorical_cols,
                )

                # Save recommendation
                if result:
                    recommendations.append(result)

            except TypeError:
                # Fallback for analyzers
                # using different function parameters.
                try:
                    result = analyzer.analyze(
                        df,
                        numeric_cols
                    )

                    if result:
                        recommendations.append(result)

                except Exception:
                    continue

            except Exception:
                # Ignore failed analyzers
                # and continue.
                continue


        # -------------------------
        # Sort by score descending
        # -------------------------
        # Higher score = better chart fit
        recommendations.sort(
            key=lambda x: x.get("score", 50),
            reverse=True
        )


        # -------------------------
        # Deduplicate chart types
        # -------------------------
        # Prevent duplicate chart
        # recommendations.
        seen = set()
        unique = []

        for rec in recommendations:
            chart_type = rec["chart"]["type"]

            if chart_type not in seen:
                unique.append(rec)
                seen.add(chart_type)


        # -------------------------
        # Limit + return
        # -------------------------
        # Return only chart
        # configurations
        # (not score/meta data).
        return [
            rec["chart"]
            for rec in unique[:limit]
        ]


# Final Purpose:
# This file acts as an intelligent
# chart recommendation engine.
#
# Flow:
# Dataset loaded
# → Detect numeric & categorical columns
# → Run all analyzers
# → Score chart suitability
# → Sort best charts
# → Remove duplicates
# → Return top chart configs
#
# Output Example:
# [
#   {"type": "bar_chart", ...},
#   {"type": "line_chart", ...},
#   {"type": "pie_chart", ...}
# ]
#
# Used for:
# dashboards,
# automated chart generation,
# data visualization suggestions.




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