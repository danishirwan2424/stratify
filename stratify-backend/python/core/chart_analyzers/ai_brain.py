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
    print(f"  Training samples : {len(brain._pipeline.classes_)} intent classes loaded from training_data.json")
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