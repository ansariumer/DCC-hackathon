"""API route modules."""

from app.routes.eligibility import router as eligibility_router
from app.routes.tracker import router as tracker_router
from app.routes.voice import router as voice_router

__all__ = ["eligibility_router", "tracker_router", "voice_router"]
