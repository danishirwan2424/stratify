from __future__ import annotations
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.feature_selection import SelectKBest, chi2
from sklearn.pipeline import Pipeline, FeatureUnion

import os
import json

"""
ai_brain.py — Stratify AI Mini Brain
=====================================
A self-contained ML intent classifier that:
  1. Trains a TF-IDF + Logistic Regression pipeline on hardcoded examples
  2. Preprocesses raw user text (tokenize, strip stopwords, clean noise)
  3. Predicts the most probable intent with a confidence score
  4. Maintains per-session context memory for follow-up awareness
  5. Routes the prediction to the correct handler in ai_chat.py

Usage
-----
    from ai_brain import StratifyBrain

    brain = StratifyBrain()                    # trains on init (< 50ms)
    result = brain.route(payload, session_id)  # returns handler output dict
"""

from ..ai_chat import (
    _handle_auto_analysis,
    _handle_overview,
    _handle_metrics,
    _handle_trends,
    _handle_aggregation,
    _handle_top_n,
    _handle_comparison,
    _handle_filter,
    _handle_chart,
    _handle_linear_regression,
    _handle_kmeans_clustering,
    _handle_column_analysis,
    _handle_show_column,
    _handle_show_row,
    _handle_meta_thinking,
    _suggestion_chips,
    _is_column_click_intent,
)

import re
import time
import uuid
from collections import defaultdict
from typing import Optional

import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline


# ─────────────────────────────────────────────────────────────────────────────
# 1.  TRAINING DATASET  (X = phrase, y = intent label)
# ─────────────────────────────────────────────────────────────────────────────

TRAINING_DATA: list[tuple[str, str]] = [

    # ── overview / auto-analysis ──────────────────────────────────────────────
    ("give me an overview",                         "overview"),
    ("summarize the data",                          "overview"),
    ("describe the dataset",                        "overview"),
    ("what do i have here",                         "overview"),
    ("what columns are in this",                    "overview"),
    ("analyse this dataset",                        "overview"),
    ("analyze the data",                            "overview"),
    ("what is in this file",                        "overview"),
    ("tell me about the data",                      "overview"),
    ("give me a summary",                           "overview"),
    ("dataset overview",                            "overview"),
    ("run auto analysis",                           "overview"),
    ("generate insights",                           "overview"),
    ("what insights do you see",                    "overview"),
    ("show me the big picture",                     "overview"),
    ("overall summary",                             "overview"),
    ("quick overview please",                       "overview"),
    ("what can you tell me",                        "overview"),
    ("break down the dataset",                      "overview"),
    ("give me a report",                            "overview"),
    ("what should i know about this data",          "overview"),
    ("scan this for me",                            "overview"),
    ("first look at this dataset",                  "overview"),
    ("run a full report",                           "overview"),
    ("i just uploaded this what do you see",        "overview"),

    # ── metrics / statistics ──────────────────────────────────────────────────
    ("calculate key metrics",                       "metrics"),
    ("what are the key statistics",                 "metrics"),
    ("crunch the numbers",                          "metrics"),
    ("show me the stats",                           "metrics"),
    ("what is the average",                         "metrics"),
    ("what is the mean",                            "metrics"),
    ("show standard deviation",                     "metrics"),
    ("what is the median",                          "metrics"),
    ("compute descriptive statistics",              "metrics"),
    ("give me the numbers",                         "metrics"),
    ("statistical summary",                         "metrics"),
    ("show all metrics",                            "metrics"),
    ("what are the averages",                       "metrics"),
    ("min max mean",                                "metrics"),
    ("show me the std dev",                         "metrics"),
    ("variance and deviation",                      "metrics"),
    ("numeric summary",                             "metrics"),
    ("summarize numerics",                          "metrics"),
    ("descriptive stats",                           "metrics"),
    ("basic statistics",                            "metrics"),
    ("how spread out is the data",                  "metrics"),
    ("what is the range",                           "metrics"),
    ("give me a statistical breakdown",             "metrics"),
    ("what does the distribution look like",        "metrics"),
    ("how varied is this column",                   "metrics"),

    # ── trends / outliers / anomalies ─────────────────────────────────────────
    ("find trends and outliers",                    "trends"),
    ("are there any anomalies",                     "trends"),
    ("show me unusual values",                      "trends"),
    ("detect outliers",                             "trends"),
    ("what are the outliers",                       "trends"),
    ("any spikes or drops",                         "trends"),
    ("find weird data points",                      "trends"),
    ("check for anomalies",                         "trends"),
    ("what is the trend",                           "trends"),
    ("period over period change",                   "trends"),
    ("month over month trend",                      "trends"),
    ("how has this changed over time",              "trends"),
    ("skew in distribution",                        "trends"),
    ("data distribution",                           "trends"),
    ("what is driving the change",                  "trends"),
    ("find the spike",                              "trends"),
    ("any unusual patterns",                        "trends"),
    ("where are the outliers",                      "trends"),
    ("trend analysis",                              "trends"),
    ("show growth or decline",                      "trends"),
    ("is this growing or shrinking",                "trends"),
    ("show me where things went wrong",             "trends"),
    ("what changed recently",                       "trends"),
    ("any sudden jumps in the data",                "trends"),
    ("is there a pattern here",                     "trends"),

    # ── aggregation / sum / count ─────────────────────────────────────────────
    ("what is the total revenue",                   "aggregation"),
    ("sum of sales",                                "aggregation"),
    ("how many rows are there",                     "aggregation"),
    ("count the records",                           "aggregation"),
    ("total number of entries",                     "aggregation"),
    ("what is the maximum value",                   "aggregation"),
    ("what is the minimum",                         "aggregation"),
    ("how many records",                            "aggregation"),
    ("give me the total",                           "aggregation"),
    ("aggregate sales",                             "aggregation"),
    ("overall sum",                                 "aggregation"),
    ("what does the revenue add up to",             "aggregation"),
    ("total cost",                                  "aggregation"),
    ("combined total",                              "aggregation"),
    ("how much in total",                           "aggregation"),
    ("biggest number",                              "aggregation"),
    ("smallest value",                              "aggregation"),
    ("row count",                                   "aggregation"),
    ("what is the avg cost",                        "aggregation"),
    ("overall average sales",                       "aggregation"),
    ("add up all the sales",                        "aggregation"),
    ("what is the grand total",                     "aggregation"),
    ("how big is this dataset",                     "aggregation"),
    ("tally the revenue",                           "aggregation"),
    ("what is the peak value",                      "aggregation"),

    # ── top / bottom N ────────────────────────────────────────────────────────
    ("show me the top 5",                           "top_n"),
    ("top 10 performing records",                   "top_n"),
    ("who are the top performers",                  "top_n"),
    ("best 5 by revenue",                           "top_n"),
    ("show the bottom 3",                           "top_n"),
    ("lowest 5 records",                            "top_n"),
    ("worst performers",                            "top_n"),
    ("rank by sales",                               "top_n"),
    ("highest revenue entries",                     "top_n"),
    ("top 3 categories",                            "top_n"),
    ("show top 20 rows",                            "top_n"),
    ("bottom 10 by cost",                           "top_n"),
    ("largest 5 values",                            "top_n"),
    ("smallest 10 entries",                         "top_n"),
    ("who is performing best",                      "top_n"),
    ("which are the worst 5",                       "top_n"),
    ("show me the leading records",                 "top_n"),
    ("top performers",                              "top_n"),
    ("first 5 by profit",                           "top_n"),
    ("last 5 records",                              "top_n"),
    ("who is number one",                           "top_n"),
    ("show me the winners",                         "top_n"),
    ("what are the top earners",                    "top_n"),
    ("rank everything by profit",                   "top_n"),
    ("who is at the bottom",                        "top_n"),

    # ── comparison / group by ─────────────────────────────────────────────────
    ("compare sales by region",                     "comparison"),
    ("revenue by category",                         "comparison"),
    ("breakdown by department",                     "comparison"),
    ("which region performs best",                  "comparison"),
    ("group by product",                            "comparison"),
    ("split by country",                            "comparison"),
    ("sales versus cost",                           "comparison"),
    ("compare these two columns",                   "comparison"),
    ("revenue vs expenses",                         "comparison"),
    ("which category has most sales",               "comparison"),
    ("how does each department compare",            "comparison"),
    ("break it down by region",                     "comparison"),
    ("show performance by segment",                 "comparison"),
    ("compare all categories",                      "comparison"),
    ("side by side comparison",                     "comparison"),
    ("revenue versus profit by region",             "comparison"),
    ("which area is best",                          "comparison"),
    ("ranking by department",                       "comparison"),
    ("compare product lines",                       "comparison"),
    ("group sales by type",                         "comparison"),
    ("how do regions stack up",                     "comparison"),
    ("which product is winning",                    "comparison"),
    ("contrast north vs south",                     "comparison"),
    ("who outperforms the others",                  "comparison"),
    ("give me a league table",                      "comparison"),

    # ── filter / where clause ─────────────────────────────────────────────────
    ("filter by region north",                      "filter"),
    ("show rows where status is active",            "filter"),
    ("only show sales greater than 1000",           "filter"),
    ("where category is electronics",               "filter"),
    ("filter by country equals usa",                "filter"),
    ("show me only the completed orders",           "filter"),
    ("filter rows where profit is negative",        "filter"),
    ("display entries where region is west",        "filter"),
    ("where department equals marketing",           "filter"),
    ("only active records",                         "filter"),
    ("show where sales equals 500",                 "filter"),
    ("filter the data by type",                     "filter"),
    ("isolate rows with status pending",            "filter"),
    ("show only q1 data",                           "filter"),
    ("filter by year 2023",                         "filter"),
    ("where cost exceeds budget",                   "filter"),
    ("show rows matching criteria",                 "filter"),
    ("find records where revenue is zero",          "filter"),
    ("filter to high value customers",              "filter"),
    ("only show rows where flag is true",           "filter"),
    ("i only want to see europe",                   "filter"),
    ("exclude the null rows",                       "filter"),
    ("narrow it down to q4",                        "filter"),
    ("show me just the active ones",                "filter"),
    ("pull out the high value accounts",            "filter"),

    # ── chart / visualization ─────────────────────────────────────────────────
    ("show me a chart",                             "chart"),
    ("create a bar chart",                          "chart"),
    ("plot revenue by month",                       "chart"),
    ("visualize the data",                          "chart"),
    ("make a line graph",                           "chart"),
    ("draw a pie chart",                            "chart"),
    ("scatter plot of sales vs cost",               "chart"),
    ("graph the trend",                             "chart"),
    ("plot this as an area chart",                  "chart"),
    ("generate a visualization",                    "chart"),
    ("show me a graph",                             "chart"),
    ("chart the categories",                        "chart"),
    ("plot by region",                              "chart"),
    ("visualize performance",                       "chart"),
    ("bar graph of revenue",                        "chart"),
    ("make a chart of this",                        "chart"),
    ("show graphically",                            "chart"),
    ("create a visualization",                      "chart"),
    ("i want to see a chart",                       "chart"),
    ("plot the distribution",                       "chart"),
    ("draw me something visual",                    "chart"),
    ("put this in a graph",                         "chart"),
    ("i want a visual of the sales",                "chart"),
    ("can you chart the trend",                     "chart"),
    ("give me a visual breakdown",                  "chart"),

    # ── linear regression / forecast ─────────────────────────────────────────
    ("predict future sales",                        "regression"),
    ("run a linear regression",                     "regression"),
    ("forecast revenue",                            "regression"),
    ("show me the trendline",                       "regression"),
    ("line of best fit for cost",                   "regression"),
    ("regression of profit on sales",               "regression"),
    ("is there a linear relationship",              "regression"),
    ("predict based on current data",               "regression"),
    ("can you forecast next quarter",               "regression"),
    ("run a forecast model",                        "regression"),
    ("fit a regression model",                      "regression"),
    ("what will sales be next month",               "regression"),
    ("projection for revenue",                      "regression"),
    ("show predicted trend",                        "regression"),
    ("trend forecasting",                           "regression"),
    ("extrapolate the data",                        "regression"),
    ("regression analysis",                         "regression"),
    ("predict using linear model",                  "regression"),
    ("what does the trend suggest",                 "regression"),
    ("future projection",                           "regression"),
    ("where is revenue heading",                    "regression"),
    ("model the growth trajectory",                 "regression"),
    ("what does the data predict",                  "regression"),
    ("fit a line through this",                     "regression"),
    ("what will next month look like",              "regression"),

    # ── clustering / segmentation ─────────────────────────────────────────────
    ("run a cluster analysis",                      "clustering"),
    ("segment the customers",                       "clustering"),
    ("group similar records",                       "clustering"),
    ("run kmeans clustering",                       "clustering"),
    ("find natural groups in data",                 "clustering"),
    ("cluster this dataset",                        "clustering"),
    ("segment by behaviour",                        "clustering"),
    ("identify customer segments",                  "clustering"),
    ("run segmentation",                            "clustering"),
    ("find clusters",                               "clustering"),
    ("how many segments are there",                 "clustering"),
    ("group the data automatically",                "clustering"),
    ("cluster into 3 groups",                       "clustering"),
    ("k means on sales data",                       "clustering"),
    ("unsupervised grouping",                       "clustering"),
    ("segment by value",                            "clustering"),
    ("identify natural segments",                   "clustering"),
    ("cluster into buckets",                        "clustering"),
    ("run ml segmentation",                         "clustering"),
    ("find patterns in groups",                     "clustering"),
    ("put similar rows together",                   "clustering"),
    ("find me the customer types",                  "clustering"),
    ("auto group this data",                        "clustering"),
    ("what patterns exist in this",                 "clustering"),
    ("separate this into buckets",                  "clustering"),

    # ── column analysis / deep dive ───────────────────────────────────────────
    ("tell me about the revenue column",            "column_analysis"),
    ("analyze the sales column",                    "column_analysis"),
    ("deep dive on profit",                         "column_analysis"),
    ("what does the region column look like",       "column_analysis"),
    ("column breakdown for cost",                   "column_analysis"),
    ("describe the date column",                    "column_analysis"),
    ("inspect the category column",                 "column_analysis"),
    ("what values are in status",                   "column_analysis"),
    ("column metrics for quantity",                 "column_analysis"),
    ("how is revenue distributed",                  "column_analysis"),
    ("breakdown of the country field",              "column_analysis"),
    ("what is in the name column",                  "column_analysis"),
    ("explore the price column",                    "column_analysis"),
    ("column details for discount",                 "column_analysis"),
    ("stats for the units column",                  "column_analysis"),
    ("profile the age column",                      "column_analysis"),
    ("what is the spread of values in score",       "column_analysis"),
    ("column level analysis",                       "column_analysis"),
    ("examine the id column",                       "column_analysis"),
    ("detailed look at the amount field",           "column_analysis"),
    ("tell me about profit",                        "column_analysis"),
    ("tell me about the sales field",               "column_analysis"),
    ("tell me about cost column",                   "column_analysis"),
    ("tell me about revenue field",                 "column_analysis"),
    ("tell me about this column",                   "column_analysis"),
    ("what is going on with profit",                "column_analysis"),
    ("break down the sales column for me",          "column_analysis"),
    ("zoom in on the revenue field",                "column_analysis"),
    ("give me the full picture of cost",            "column_analysis"),
    ("what does the quantity column tell us",       "column_analysis"),

    # ── show column values ────────────────────────────────────────────────────
    ("show me the values in sales",                 "show_column"),
    ("display the region column",                   "show_column"),
    ("list all values in category",                 "show_column"),
    ("print the name column",                       "show_column"),
    ("give me all entries in status",               "show_column"),
    ("show column data for cost",                   "show_column"),
    ("what are the values in country",              "show_column"),
    ("display entries in the date column",          "show_column"),
    ("show me column content",                      "show_column"),
    ("list the department column",                  "show_column"),

    # ── show row ──────────────────────────────────────────────────────────────
    ("show row 0",                                  "show_row"),
    ("display row 5",                               "show_row"),
    ("give me row 12",                              "show_row"),
    ("what is in row 3",                            "show_row"),
    ("fetch row number 7",                          "show_row"),
    ("print row 100",                               "show_row"),
    ("get row 42",                                  "show_row"),
    ("show me record at index 9",                   "show_row"),
    ("view row 1",                                  "show_row"),
    ("look at row 50",                              "show_row"),

    # ── greeting ──────────────────────────────────────────────────────────────
    ("hello",                                       "greeting"),
    ("hi there",                                    "greeting"),
    ("hey",                                         "greeting"),
    ("good morning",                                "greeting"),
    ("howdy",                                       "greeting"),
    ("yo",                                          "greeting"),
    ("what is up",                                  "greeting"),
    ("greetings",                                   "greeting"),
    ("sup",                                         "greeting"),
    ("hiya",                                        "greeting"),
    ("good afternoon",                              "greeting"),
    ("morning",                                     "greeting"),
    ("hi stratify",                                 "greeting"),
    ("hey assistant",                               "greeting"),
    ("what is going on",                            "greeting"),

    # ── help ──────────────────────────────────────────────────────────────────
    ("help",                                        "help"),
    ("what can you do",                             "help"),
    ("show me your capabilities",                   "help"),
    ("how do i use this",                           "help"),
    ("what are the features",                       "help"),
    ("who are you",                                 "help"),
    ("what is stratify",                            "help"),
    ("guide me",                                    "help"),
    ("how does this work",                          "help"),
    ("list available commands",                     "help"),
    ("what can you do for me",                      "help"),
    ("what are your capabilities",                  "help"),
    ("what functions do you support",               "help"),
    ("can you show me what you can do",             "help"),

    # ── meta / how it thinks ──────────────────────────────────────────────────
    ("how do you think",                            "meta"),
    ("explain your logic",                          "meta"),
    ("how does the ai work",                        "meta"),
    ("what model are you using",                    "meta"),
    ("explain your analysis pipeline",              "meta"),
    ("how do you detect outliers",                  "meta"),
    ("what algorithm do you use",                   "meta"),
    ("show me how you process data",                "meta"),
    ("how are insights generated",                  "meta"),
    ("walk me through your reasoning",              "meta"),

    # ── farewell ──────────────────────────────────────────────────────────────
    ("thanks",                                      "farewell"),
    ("thank you",                                   "farewell"),
    ("cheers",                                      "farewell"),
    ("great job",                                   "farewell"),
    ("that is awesome",                             "farewell"),
    ("perfect",                                     "farewell"),
    ("bye",                                         "farewell"),
    ("done for now",                                "farewell"),
    ("all good",                                    "farewell"),
    ("cool thanks",                                 "farewell"),
    ("all done",                                    "farewell"),
    ("that is all i needed",                        "farewell"),
    ("good work",                                   "farewell"),
    ("nice one",                                    "farewell"),
    ("see you later",                               "farewell"),
]


# ─────────────────────────────────────────────────────────────────────────────
# 2.  STOP-WORD LIST
# ─────────────────────────────────────────────────────────────────────────────

STOP_WORDS: frozenset[str] = frozenset({
    # Common English stop words
    "a", "an", "the", "and", "or", "but", "in", "on", "at", "to", "for",
    "of", "with", "by", "from", "as", "is", "was", "are", "were", "be",
    "been", "being", "have", "has", "had", "do", "does", "did", "will",
    "would", "could", "should", "may", "might", "shall", "can", "need",
    "dare", "ought", "used", "it", "its", "this", "that", "these", "those",
    "i", "me", "my", "myself", "we", "our", "you", "your", "he", "she",
    "they", "them", "their", "what", "which", "who", "whom", "how", "when",
    "where", "why", "all", "any", "both", "each", "few", "more", "most",
    "other", "some", "such", "no", "not", "only", "own", "same", "than",
    "too", "very", "just", "about", "above", "after", "before", "between",
    "into", "through", "during", "if", "because", "while", "although",
    "though", "so", "yet", "neither", "either", "s", "t", "don", "doesn",
    "isn", "aren", "wasn", "weren", "won", "haven", "hadn", "ll", "ve",
    # Chatbot filler (retain intent-carrying: show, run, find, tell, check, hey)
    "please", "kindly", "want", "like", "need",
    "get", "give", "make", "let", "look", "see",
    "am", "up", "out", "now", "then", "here",
    "there", "also", "okay", "ok", "yes", "yeah", "nope",
    # Data-analysis noise
    "data", "dataset", "column", "columns", "row", "rows", "record",
    "records", "entry", "entries", "field", "fields", "table", "file",
    "value", "values", "number", "numbers",
})


# ─────────────────────────────────────────────────────────────────────────────
# 3.  TEXT PREPROCESSOR
# ─────────────────────────────────────────────────────────────────────────────

def preprocess(text: str) -> str:
    """Lowercase → strip punctuation → tokenize → remove stop words → rejoin."""
    text = text.lower()
    text = re.sub(r"[^a-z0-9\s]", " ", text)
    tokens = text.split()
    tokens = [t for t in tokens if t not in STOP_WORDS and len(t) > 1]
    return " ".join(tokens)


# ─────────────────────────────────────────────────────────────────────────────
# 4.  MINI BRAIN — classifier + router + session memory
# ─────────────────────────────────────────────────────────────────────────────

class StratifyBrain:
    """
    Self-contained intent classification brain for Stratify AI.

    Lifecycle
    ---------
        brain = StratifyBrain()   # auto-trains on construction
        result = brain.route(payload, session_id="abc123")
    """

    CONFIDENCE_THRESHOLD = 0.40
    SESSION_TTL = 1800  # 30 minutes

    def __init__(self) -> None:
        self._pipeline: Pipeline = self._train()
        self._sessions: dict[str, dict] = defaultdict(dict)

    # ── Training ──────────────────────────────────────────────────────────────
    # ── Creating the Pipeline ─────────────────────────────────────────────────
    def _train(self) -> Pipeline:
        """Enhanced pipeline with expanded features, selection, and probability support."""
        # 1. Dynamically locate and load the JSON file
        base_dir = os.path.dirname(os.path.abspath(__file__))
        json_path = os.path.join(base_dir, "training_data.json")

        with open(json_path, "r", encoding="utf-8") as f:
            json_data = json.load(f)

        # 2. FIXED: Extract using string dictionary keys instead of numeric indexes
        phrases = [item["text"] for item in json_data]
        labels = [item["intent"] for item in json_data]

        cleaned = [preprocess(p) for p in phrases]

        # 3. Setup pipeline configurations (keeps the rest of your expanded pipeline)
        pipeline = Pipeline([
            ("features", FeatureUnion([
                ("tfidf_word", TfidfVectorizer(
                    ngram_range=(1, 2), 
                    analyzer="word",
                    sublinear_tf=True
                )),
                ("tfidf_char", TfidfVectorizer(
                    ngram_range=(2, 4), 
                    analyzer="char_wb",
                    sublinear_tf=True
                ))
            ])),
            ("select", SelectKBest(chi2, k=min(1000, len(phrases)))),

            ("clf", LogisticRegression(
                max_iter=1000,
                solver="lbfgs",
                C=5.0,
                class_weight="balanced",
                random_state=42
            )),
        ])

        pipeline.fit(cleaned, labels)
        return pipeline

    # ── Session memory ────────────────────────────────────────────────────────

    def _get_session(self, session_id: str) -> dict:
        now = time.time()
        sess = self._sessions[session_id]
        if sess.get("ts") and (now - sess["ts"]) > self.SESSION_TTL:
            self._sessions[session_id] = {}
            sess = self._sessions[session_id]
        sess["ts"] = now
        return sess

    def _update_session(
        self,
        session_id: str,
        intent: str,
        df: pd.DataFrame,
        resolved_col: Optional[str] = None,
    ) -> None:
        sess = self._get_session(session_id)
        sess["last_intent"] = intent
        sess["active_cols"] = list(df.columns) if not df.empty else []
        sess["df_shape"]    = df.shape
        if resolved_col:
            sess["active_col"] = resolved_col

    # ── Prediction ────────────────────────────────────────────────────────────
    # ── This is the part using the trained pipeline to predict intent from user text ────────────────────────────────────────────
    def _handle_specific_lookup(df: pd.DataFrame, question: str) -> dict:
        q = question.lower()
    
        # 1. Look for an explicit targeted keyword match
        matched_col = None
        matched_label = None
    
        for word, col_name in SPECIFIC_COLUMNS.items():
            if word in q:
                matched_col = col_name
                matched_label = word
                break # Stop immediately at the first specific feature to prevent "leakage"
            
        # 2. If a specific feature is found, formulate a precise, singular answer
        if matched_col and matched_col in df.columns:
            # Example tracking: if you're checking a specific row index, or summarizing     the     column
            sample_value = df[matched_col].iloc[0] # Adjust row fetching as needed for  your     application
    
            # Build a strictly narrow sentence matching your target example
            msg = f"The chicken has {int(sample_value)} {matched_label}."
    
            return {
                "type": "text",
                "answer": msg,
                "data": {matched_col: sample_value}
            }
    
        # 3. Strict fallback if they asked something generic
        return {
            "type": "text",
            "answer": "I found the matching asset, but please specify if you are asking     about   legs, wings, or age."
        }

    def predict(self, text: str) -> tuple[str, float]:
        """Returns (intent_label, confidence_score)."""
        cleaned  = preprocess(text)
        proba    = self._pipeline.predict_proba([cleaned])[0]
        classes  = self._pipeline.classes_
        best_idx = proba.argmax()
        return classes[best_idx], float(proba[best_idx])

    def predict_top_k(self, text: str, k: int = 3) -> list[tuple[str, float]]:
        """Returns the top-k (intent, confidence) pairs — useful for debugging."""
        cleaned = preprocess(text)
        proba   = self._pipeline.predict_proba([cleaned])[0]
        classes = self._pipeline.classes_
        ranked  = sorted(zip(classes, proba), key=lambda x: -x[1])
        return [(label, round(float(score), 4)) for label, score in ranked[:k]]

    # ── Keyword override (Level 3 intelligence) ───────────────────────────────

    def _keyword_override(
            self, intent: str, confidence: float, question: str
        ) -> tuple[str, float]:
            """
            Hard keyword signals that override the classifier when confidence is
            below the threshold for a given intent. Also boosts confidence slightly
            when the classifier already agreed with the keyword signal.
            """
            q = question.lower()
    
            # ── KEYWORD OVERRIDES ────────────────────────────────────────────────
            overrides = [
                # (trigger words,                           override intent,   threshold)
                (["cluster", "kmeans", "segment"],          "clustering",      0.75),
                (["regression", "predict", "forecast",
                  "trendline", "line of best fit"],         "regression",      0.75),
                (["filter", "where", "only show"],          "filter",          0.75),
                (["top ", "bottom ", "rank"],               "top_n",           0.75),
                (["chart", "graph", "plot", "visualize"],   "chart",           0.75),
                (["compare", " vs ", "versus"],             "comparison",      0.75),
                (["outlier", "anomal", "spike"],            "trends",          0.75),
                (["sum", "total", "count", "how many"],     "aggregation",     0.75),
                (["mean", "median", "std", "average"],      "metrics",         0.75),
                (["overview", "summary", "insights"],       "overview",        0.75),
                (["hello", "hi ", "hey ", "howdy"],         "greeting",        0.60),
                (["thanks", "thank you", "cheers", "bye"],  "farewell",        0.60),
                # Added row and column down here so they leverage the AI confidence thresholds     instead of skipping them
                (["row"],                                   "show_row",        0.75),
                (["column"],                                "show_column",     0.75),
            ]
    
            for triggers, override_intent, threshold in overrides:
                if any(t in q for t in triggers):
                    if confidence < threshold:
                        return override_intent, confidence
                    elif override_intent == intent:
                        return intent, min(confidence + 0.05, 1.0)
    
            return intent, confidence

    # ── Context-aware intent resolution (Level 2 intelligence) ───────────────

    def _resolve_intent_with_context(
        self,
        intent: str,
        confidence: float,
        question_lower: str,
        session: dict,
    ) -> str:
        """
        Apply session context to improve ambiguous predictions.

        Rules
        -----
        1. Low confidence + vague follow-up  → inherit last intent
        2. "again" / "redo"                  → repeat last intent
        3. chart after clustering            → allow chart (valid progression)
        4. cluster follow-up keywords        → stay on clustering
        5. "why" after comparison            → stay on comparison
        6. "what about X" after aggregation  → stay on aggregation
        """
        last_intent = session.get("last_intent")

        # Rule 1 — vague follow-up inherits context
        vague = re.compile(
            r"^\s*(why|what|how|can you|explain|tell me more|and|also|"
            r"so what|what about|any more|continue|go on|elaborate|"
            r"dig deeper|more detail|what does that mean|interesting)\b"
        )
        if confidence < self.CONFIDENCE_THRESHOLD and last_intent:
            if vague.match(question_lower):
                return last_intent

        # Rule 2 — repeat last intent
        repeat = re.compile(
            r"\b(again|redo|repeat|once more|same thing|more of that)\b"
        )
        if repeat.search(question_lower) and last_intent:
            return last_intent

        # Rule 3 — chart after clustering is a valid progression
        if last_intent == "clustering" and intent == "chart":
            return "chart"

        # Rule 4 — cluster follow-up keywords
        if last_intent == "clustering" and any(
            w in question_lower for w in ["which cluster", "segment", "group"]
        ):
            return "clustering"

        # Rule 5 — "why" after comparison
        if last_intent == "comparison" and question_lower.startswith("why"):
            return "comparison"

        # Rule 6 — "what about" after aggregation
        if last_intent == "aggregation" and "what about" in question_lower:
            return "aggregation"

        return intent

    # ── Intent → Handler routing ──────────────────────────────────────────────

    def _route_intent(
        self,
        intent: str,
        payload: dict,
        df: pd.DataFrame,
        clickable: list,
        raw_question: str,
        question_lower: str,
        system_context: str,
        session: dict,
    ) -> dict:
        """Calls the correct handler from ai_chat.py based on classified intent."""

        base_chips = _suggestion_chips()

        # ── Stateless intents (no df required) ───────────────────────────────

        if intent == "greeting":
            return {
                "type":  "text",
                "answer": (
                    "### Hello! How can I help you analyse today? 👋\n\n"
                    "I'm **Stratify AI**. Upload a dataset or ask me anything:\n"
                    "- 📊 Auto-analyse your data\n"
                    "- 📈 Run regression or cluster models\n"
                    "- 🔍 Filter, compare, or deep-dive on any column\n\n"
                    "What would you like to explore?"
                ),
                "columns":     clickable,
                "suggestions": base_chips,
            }

        if intent == "farewell":
            return {
                "type":        "text",
                "answer":      "Happy to help! Let me know if you want to dig into anything else.",
                "columns":     clickable,
                "suggestions": base_chips,
            }

        if intent == "help":
            return {
                "type":  "text",
                "answer": (
                    "### Stratify AI Capabilities\n\n"
                    "**🔍 Auto-Analysis** — Surfaces insights, risks, and recommendations.\n\n"
                    "**📊 Analytics** — Metrics, aggregations, top/bottom N, comparisons, filters.\n\n"
                    "**📈 ML Models** — Linear regression, K-Means clustering.\n\n"
                    "**🎯 Business Intelligence** — Margin alerts, Pareto concentration, trend detection.\n\n"
                    "Just ask naturally — no commands needed."
                ),
                "columns":     clickable,
                "suggestions": base_chips,
            }

        if intent == "meta":
            return _handle_meta_thinking(df, clickable)

        # ── Dataset required beyond this point ───────────────────────────────

        if df.empty:
            return {
                "type":        "text",
                "answer":      "There's no data loaded yet. Upload a dataset to get started.",
                "columns":     [],
                "suggestions": base_chips,
            }

        # ── Column chip click (overrides classifier) ──────────────────────────
        clicked_col = _is_column_click_intent(df, raw_question)
        if clicked_col:
            return _handle_column_analysis(df, clicked_col, clickable)

        # ── Routed intents ────────────────────────────────────────────────────

        if intent == "overview":
            return _handle_overview(df, clickable, system_context)

        if intent == "metrics":
            return _handle_metrics(df, clickable)

        if intent == "trends":
            return _handle_trends(df, clickable)

        if intent == "aggregation":
            return _handle_aggregation(df, question_lower, clickable)

        if intent == "top_n":
            return _handle_top_n(df, question_lower, clickable)

        if intent == "comparison":
            return _handle_comparison(df, question_lower, clickable)

        if intent == "filter":
            return _handle_filter(df, raw_question, clickable)

        if intent == "chart":
            return _handle_chart(df, question_lower, clickable)

        if intent == "regression":
            return _handle_linear_regression(df, question_lower, clickable)

        if intent == "clustering":
            return _handle_kmeans_clustering(df, question_lower, clickable)

        if intent == "column_analysis":
            return _handle_column_analysis(df, question_lower, clickable)

        if intent == "show_column":
            return _handle_show_column(df, question_lower, clickable)

        if intent == "show_row":
            return _handle_show_row(df, question_lower, clickable)

        # ── Unknown fallback ──────────────────────────────────────────────────
        return {
            "type":  "text",
            "answer": (
                f"I understood you wanted **{intent}**, but I'm not sure exactly "
                f"what you meant by *\"{raw_question}\"*. "
                "Try rephrasing or tap a suggestion."
            ),
            "columns":     clickable,
            "suggestions": base_chips,
        }

    # ── Public API ────────────────────────────────────────────────────────────

    def route(self, payload: dict, session_id: Optional[str] = None) -> dict:
        """
        Main entry point. Replaces process_ai_query() in ai_chat.py.

        Parameters
        ----------
        payload    : same dict format as process_ai_query()
        session_id : unique string per user/conversation. Auto-generated if None.
        """
        if session_id is None:
            session_id = str(uuid.uuid4())

        raw_question   = payload.get("question", "").strip()
        question_lower = raw_question.lower()
        system_context = payload.get("system_context", "")
        is_auto        = payload.get("auto_analyze", False)

        df: pd.DataFrame = payload.get("_dataframe")  # type: ignore[assignment]

        if df is None or (isinstance(df, pd.DataFrame) and df.empty):
            dashboard = payload.get("dashboard", {})
            raw_data  = (
                dashboard.get("data")
                or payload.get("dashboard_meta", {}).get("data", [])
            )
            df = pd.DataFrame(raw_data) if raw_data else pd.DataFrame()

        clickable = list(df.columns) if not df.empty else []

        session = self._get_session(session_id)

        # ── Auto-analysis on dataset upload ───────────────────────────────────
        if is_auto and not df.empty:
            result = _handle_auto_analysis(df, clickable, system_context)
            self._update_session(session_id, "overview", df)
            return result

        # ── Guard: empty / numeric-only messages ──────────────────────────────
        if not raw_question or len(question_lower) <= 1 or question_lower.isnumeric():
            return {
                "type":        "text",
                "answer":      "That message was a little too short. Try 'give me an overview' or tap a suggestion.",
                "columns":     clickable,
                "suggestions": _suggestion_chips() if not df.empty else [],
            }

        # ── Classify → Keyword override → Context resolution ──────────────────
        intent, confidence = self.predict(raw_question)
        intent, confidence = self._keyword_override(intent, confidence, raw_question)
        intent = self._resolve_intent_with_context(
            intent, confidence, question_lower, session
        )

        # ── Route to handler ──────────────────────────────────────────────────
        result = self._route_intent(
            intent         = intent,
            payload        = payload,
            df             = df,
            clickable      = clickable,
            raw_question   = raw_question,
            question_lower = question_lower,
            system_context = system_context,
            session        = session,
        )

        # ── Persist context ───────────────────────────────────────────────────
        self._update_session(session_id, intent, df)

        # ── Attach brain metadata for debugging ───────────────────────────────
        result["_brain"] = {
            "intent":     intent,
            "confidence": round(confidence, 4),
            "session_id": session_id,
        }

        return result

    # ── Utility: introspect the model ─────────────────────────────────────────

    def explain(self, text: str) -> dict:
        """
        Returns a human-readable breakdown of how the brain scores a phrase.

        Example
        -------
            brain.explain("crunch the numbers for me")
            # → { "input": "...", "cleaned_tokens": "...", "top_predictions": [...] }
        """
        cleaned = preprocess(text)
        top_k   = self.predict_top_k(text, k=5)
        return {
            "input":           text,
            "cleaned_tokens":  cleaned,
            "top_predictions": [
                {"intent": label, "confidence": score}
                for label, score in top_k
            ],
        }

    def session_context(self, session_id: str) -> dict:
        """Returns the current session memory for a given session_id."""
        return dict(self._sessions.get(session_id, {}))


# ─────────────────────────────────────────────────────────────────────────────
# 5.  CONVENIENCE: drop-in process_ai_query() replacement
# ─────────────────────────────────────────────────────────────────────────────

_brain_singleton: Optional[StratifyBrain] = None


def get_brain() -> StratifyBrain:
    """Returns the module-level brain singleton, creating it if needed."""
    global _brain_singleton
    if _brain_singleton is None:
        _brain_singleton = StratifyBrain()
    return _brain_singleton


def process_ai_query(payload: dict, session_id: Optional[str] = None) -> dict:
    """
    Drop-in replacement for the original process_ai_query() in ai_chat.py.

    Swap your import:
        from python.core.chart_analyzers.ai_brain import process_ai_query
    """
    return get_brain().route(payload, session_id=session_id)


# ─────────────────────────────────────────────────────────────────────────────
# 6.  SELF-TEST  (run: python ai_brain.py)
# ─────────────────────────────────────────────────────────────────────────────

if __name__ == "__main__":
    import json

    brain = StratifyBrain()

    test_phrases = [
        ("crunch the numbers for me",              "metrics"),
        ("are there any weird outliers",            "trends"),
        ("top 5 by revenue",                        "top_n"),
        ("compare sales by region",                 "comparison"),
        ("filter where status is active",           "filter"),
        ("run a kmeans cluster analysis",           "clustering"),
        ("predict future revenue with regression",  "regression"),
        ("show me a bar chart",                     "chart"),
        ("tell me about the profit column",         "column_analysis"),
        ("hey there",                               "greeting"),
        ("what can you do",                         "help"),
        ("thanks a lot",                            "farewell"),
        ("give me an overall summary",              "overview"),
        ("what is the total cost",                  "aggregation"),
        ("show row 7",                              "show_row"),
        ("display the sales column",                "show_column"),
    ]

    print("\n" + "═" * 65)
    print("  STRATIFY AI — MINI BRAIN SELF-TEST")
    print("═" * 65)
    print(f"  Training samples : {len(TRAINING_DATA)}")
    print(f"  Intent classes   : {len(set(y for _, y in TRAINING_DATA))}")
    print("═" * 65)

    passed = 0
    for phrase, expected in test_phrases:
        intent, conf = brain.predict(phrase)
        # Apply keyword override in self-test too
        intent, conf = brain._keyword_override(intent, conf, phrase)
        ok = "✅" if intent == expected else "❌"
        if intent == expected:
            passed += 1
        print(f"  {ok}  [{conf:.2f}]  \"{phrase}\"")
        print(f"         → {intent}  (expected: {expected})")

    accuracy = passed / len(test_phrases) * 100
    print("═" * 65)
    print(f"  Accuracy: {passed}/{len(test_phrases)} ({accuracy:.0f}%)")
    print("═" * 65)

    print("\n  EXPLAIN: 'what are the averages and totals'\n")
    print(json.dumps(brain.explain("what are the averages and totals"), indent=4))