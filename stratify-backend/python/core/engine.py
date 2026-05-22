# engine.py
# This file is responsible for detecting
# which dashboard type should be used
# based on the incoming project type.

# -----------------------------
# CLASS: Engine
# -----------------------------
# Acts as a simple decision engine
# for dashboard selection.

class Engine:

    # -----------------------------
    # detect_dashboard_type(project_type)
    # -----------------------------
    # Determines the dashboard type
    # from user/project input.
    #
    # Input:
    # project_type (string)
    #
    # Expected values:
    # - strategic
    # - operational
    # - analytical

    @staticmethod
    def detect_dashboard_type(project_type: str):

        # Step 1:
        # Convert input to lowercase.
        # Prevents case sensitivity issues.
        #
        # Example:
        # "Strategic" → "strategic"
        # "OPERATIONAL" → "operational"
        project_type = project_type.lower()


        # -------------------------
        # STRATEGIC DASHBOARD
        # -------------------------
        # Used for executive-level
        # decision making,
        # KPI tracking,
        # long-term planning.
        if project_type == "strategic":
            return "strategic"


        # -------------------------
        # OPERATIONAL DASHBOARD
        # -------------------------
        # Used for daily monitoring,
        # workflows,
        # process tracking.
        if project_type == "operational":
            return "operational"


        # -------------------------
        # ANALYTICAL DASHBOARD
        # -------------------------
        # Used for deep analysis,
        # trends,
        # correlation,
        # exploration.
        if project_type == "analytical":
            return "analytical"


        # -------------------------
        # FALLBACK DEFAULT
        # -------------------------
        # Safe default if
        # unknown input is given.
        #
        # Why operational?
        # Usually the most general
        # dashboard type.
        return "operational"


# Final Purpose:
# This file acts as a dashboard
# type detection engine.
#
# Flow:
# User selects project type
# → Convert to lowercase
# → Match known dashboard type
# → Return dashboard category
# → Fallback if invalid input
#
# Example:
# Input: "Strategic"
# Output: "strategic"
#
# Input: "analytical"
# Output: "analytical"
#
# Input: "random_type"
# Output: "operational"
#
# Used for:
# dashboard routing,
# UI selection,
# report generation logic.




class Engine:
    @staticmethod
    def detect_dashboard_type(project_type: str):
        project_type = project_type.lower()

        if project_type == "strategic":
            return "strategic"

        if project_type == "operational":
            return "operational"

        if project_type == "analytical":
            return "analytical"

        # fallback (safe default)
        return "operational"