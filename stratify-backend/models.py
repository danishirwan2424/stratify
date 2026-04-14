from sqlalchemy import Column, Integer, String, Text, DateTime
from database import Base
from datetime import datetime

class AnalyticsResult(Base):
    __tablename__ = "analytics_results"

    id = Column(Integer, primary_key=True, index=True)
    dashboard_id = Column(Integer, nullable=True)
    type = Column(String)
    context_text = Column(Text)
    created_at = Column(DateTime, default=datetime.utcnow)