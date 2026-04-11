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