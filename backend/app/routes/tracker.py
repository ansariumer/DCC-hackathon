"""Application pipeline tracker and root-probe delay diagnostics API routes."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.engine.delay_analyzer import (
    DiagnoseRequest,
    DiagnoseResponse,
    PipelineStageItem,
    TrackedApplicationOut,
    diagnose_delay,
    get_tracked_application,
    list_tracked_applications,
)

router = APIRouter(prefix="/api/tracker", tags=["tracker"])


class DemoApplicationSummary(BaseModel):
    """Compact persona demo item matching CLAUDE.md GET /api/tracker/demos contract."""

    persona: str
    application_id: str
    stages: list[PipelineStageItem]
    issue: str


@router.get("/applications", response_model=list[TrackedApplicationOut])
def get_applications() -> list[TrackedApplicationOut]:
    """Return seeded and tracked citizen applications from SQLite."""
    return list_tracked_applications()


@router.get("/applications/{application_id}", response_model=TrackedApplicationOut)
def get_application(application_id: str) -> TrackedApplicationOut:
    """Return a single tracked application by ID."""
    record = get_tracked_application(application_id)
    if record is None:
        raise HTTPException(status_code=404, detail=f"Application '{application_id}' not found")
    return record


@router.get("/demos", response_model=list[DemoApplicationSummary])
def get_demo_applications() -> list[DemoApplicationSummary]:
    """Return pre-seeded citizen demo personas matching CLAUDE.md Section 4."""
    return [
        DemoApplicationSummary(
            persona=item.persona,
            application_id=item.application_id,
            stages=item.stages,
            issue=item.issue,
        )
        for item in list_tracked_applications()
    ]


@router.post("/diagnose", response_model=DiagnoseResponse)
def diagnose_application_delay(payload: DiagnoseRequest) -> DiagnoseResponse:
    """Diagnose cryptic PFMS/NPCI/DDO bottlenecks and draft a formal escalation letter."""
    return diagnose_delay(payload)
