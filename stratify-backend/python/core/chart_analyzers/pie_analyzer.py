import pandas as pd
from typing import Dict, Any, Optional

class PieAnalyzer:

    @staticmethod
    def analyze(df: pd.DataFrame, numeric_cols: list, categorical_cols: list) -> Optional[Dict[str, Any]]:
        # Quick guard check against structural initialization failures
        if df.empty or not numeric_cols or not categorical_cols:
            return None

        # Work on a copy of the dataframe to avoid setting values on a slice/view warning
        working_df = df.copy()

        best_category: Optional[str] = None
        best_metric: Optional[str] = None
        highest_score: float = -1.0
        final_unique_count: int = 0
        optimized_target_df: Optional[pd.DataFrame] = None

        for cat in categorical_cols:
            # ── IMPLEMENTATION FIX 1: STRING DEDUPLICATION & TRIM ────────────────
            # Force everything to strings and strip whitespace to merge accidental duplicates
            working_df[cat] = working_df[cat].astype(str).str.strip()

            # Quick check on the Series to avoid looping over useless category dimensions
            unique_count = working_df[cat].dropna().nunique()
            if unique_count <= 1:
                continue
                
            for metric in numeric_cols:
                # 1. VALIDATION BOUNDARIES: Check for illegal values (Pies can't show negatives)
                if (working_df[metric] < 0).any():
                    continue
                
                total_sum = working_df[metric].sum()
                if total_sum <= 0:
                    continue

                # 2. AGGREGATE SAMPLES: Compute group sums and clean missing categories
                agg_df = working_df.groupby(cat, as_index=False)[metric].sum()
                agg_df = agg_df.dropna()
                
                # ── IMPLEMENTATION FIX 2: REMOVE ZERO SUMS ───────────────────────
                # Slices with a value of 0 should not be passed to a pie chart visual
                agg_df = agg_df[agg_df[metric] > 0]
                agg_df = agg_df.sort_values(by=metric, ascending=False)
                
                valid_slices = len(agg_df)
                if valid_slices <= 1:
                    continue

                # 3. LAYOUT PROFILE SCORING: Reward clear layouts, penalize crowded visuals
                if valid_slices <= 6:
                    score = 95  # Golden configuration layout
                elif valid_slices <= 12:
                    score = 80  # Highly readable with minor tracking
                elif valid_slices <= 25:
                    score = 60  # Acceptable when grouped down with a rollup strategy
                else:
                    score = 15  # Block completely. Pie visuals are illegible here.

                # Keep track of the highest scoring data combination
                if score > highest_score:
                    highest_score = score
                    best_category = cat
                    best_metric = metric
                    final_unique_count = valid_slices
                    optimized_target_df = agg_df

        # Reject poor visualization choices entirely
        if highest_score < 40 or best_category is None or best_metric is None or optimized_target_df is None:
            return None

        # 4. DATA COMPILATION & ROLLUP CRITERIA ("Other" grouping)
        # If there are too many slices, we handle the aggregation here on the backend 
        # so the frontend chart doesn't break or overlap legend elements!
        if final_unique_count > 6:
            top_n = 5
            top_df = optimized_target_df.head(top_n).copy()
            other_df = optimized_target_df.tail(final_unique_count - top_n)
            
            other_sum = other_df[best_metric].sum()
            
            # Combine trailing values into an "Other Categories" dictionary row entry
            other_row = pd.DataFrame([{best_category: "Other Categories", best_metric: other_sum}])
            final_chart_df = pd.concat([top_df, other_row], ignore_index=True)
            
            reason_msg = f"Distribution profile aggregated cleanly. Combined {final_unique_count - top_n} trailing items into 'Other Categories'."
        else:
            final_chart_df = optimized_target_df
            reason_msg = f"Ideal slice density profile discovered ({final_unique_count} distinct segments)."

        # Convert our clean, aggregated DataFrame table structure directly to records
        chart_ready_data = final_chart_df.to_dict(orient="records")

        # 5. GENERATE FINAL ENGINE COMPONENT CONFIGURATION BLUEPRINT
        chart_config = {
            "type": "pie_chart",
            "x": best_category,
            "y": best_metric,
            "title": f"{best_metric} Total Distribution by {best_category}",
            "aggregated_data": chart_ready_data,
            "features": {
                "show_percentages": True,
                "donut_hole": False,
                "sort_slices": "descending",
                "total_slices_detected": final_unique_count
            }
        }

        return {
            "score": highest_score,
            "reason": reason_msg,
            "chart": chart_config
        }