"""Eligibility evaluation and welfare scheme catalog API routes."""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

from app.engine.rules_engine import (
    INDICATIVE_DISCLAIMER,
    EligibilityRequest,
    EligibilityResponse,
    OccupationType,
    SchemeCriteria,
    SchemeDocument,
    evaluate_eligibility,
    load_schemes,
)

router = APIRouter(prefix="/api", tags=["eligibility", "schemes"])


class SchemeCatalogItem(BaseModel):
    """Public scheme representation exposed by GET /api/schemes."""

    id: str
    name: str
    level: Literal["Central", "Maharashtra"]
    department: str
    benefit: str
    source_url: str
    last_verified_date: str
    criteria: SchemeCriteria
    mutually_exclusive_with: list[str]
    required_documents: list[SchemeDocument]


class SchemesListResponse(BaseModel):
    """Response payload for GET /api/schemes."""

    disclaimer: str
    total: int
    schemes: list[SchemeCatalogItem]


def _to_catalog_item(scheme) -> SchemeCatalogItem:
    return SchemeCatalogItem(
        id=scheme.id,
        name=scheme.name,
        level=scheme.level,
        department=scheme.department,
        benefit=scheme.benefit,
        source_url=scheme.source_url,
        last_verified_date=scheme.last_verified_date,
        criteria=scheme.criteria,
        mutually_exclusive_with=scheme.mutually_exclusive_with,
        required_documents=scheme.required_documents,
    )


@router.post("/eligibility/check", response_model=EligibilityResponse)
def check_eligibility(payload: EligibilityRequest) -> EligibilityResponse:
    """Evaluate deterministic scheme eligibility and deduplicate required documents."""
    return evaluate_eligibility(payload)


@router.get("/schemes", response_model=SchemesListResponse)
def list_schemes(
    occupation: OccupationType | None = Query(default=None),
    state: str | None = Query(default=None),
    category: str | None = Query(default=None),
    level: Literal["Central", "Maharashtra"] | None = Query(default=None),
) -> SchemesListResponse:
    """Return curated Central and Maharashtra welfare schemes with optional filters."""
    schemes = load_schemes()
    filtered = []

    norm_state = state.strip().lower() if state else None
    norm_category = category.strip().lower() if category else None

    for scheme in schemes:
        if occupation and occupation not in scheme.criteria.occupations:
            continue
        if level and scheme.level != level:
            continue
        if norm_state and scheme.criteria.state.lower() not in {"all", norm_state}:
            continue
        if norm_category:
            cats = [c.lower() for c in scheme.criteria.categories]
            if "all" not in cats and norm_category not in cats:
                continue
        filtered.append(_to_catalog_item(scheme))

    return SchemesListResponse(
        disclaimer=INDICATIVE_DISCLAIMER,
        total=len(filtered),
        schemes=filtered,
    )


@router.get("/schemes/{scheme_id}", response_model=SchemeCatalogItem)
def get_scheme(scheme_id: str) -> SchemeCatalogItem:
    """Retrieve a single scheme by its canonical ID."""
    for scheme in load_schemes():
        if scheme.id == scheme_id:
            return _to_catalog_item(scheme)
    raise HTTPException(status_code=404, detail=f"Scheme '{scheme_id}' not found")
