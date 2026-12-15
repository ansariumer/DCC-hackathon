
"""FastAPI entrypoint for YojanaTrace backend."""

from __future__ import annotations

from pathlib import Path

from dotenv import load_dotenv

# Load backend/.env before route imports read FREELLMAPI_* settings.
_ENV_PATH = Path(__file__).resolve().parents[1] / ".env"
load_dotenv(dotenv_path=_ENV_PATH)

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.routes.eligibility import router as eligibility_router
from app.routes.tracker import router as tracker_router
from app.routes.voice import router as voice_router

app = FastAPI(
    title="YojanaTrace API",
    description="Deterministic welfare scheme eligibility and root-probe tracking backend.",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(eligibility_router)
app.include_router(tracker_router)
app.include_router(voice_router)


@app.get("/health")
def health_check() -> dict[str, str]:
    """Liveness check endpoint."""
    return {"status": "ok"}
