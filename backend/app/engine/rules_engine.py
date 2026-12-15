"""Deterministic eligibility rules engine and document deduplicator for YojanaTrace."""

from __future__ import annotations

import json
import re
from datetime import date
from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, Field, field_validator

OccupationType = Literal["student", "farmer", "vendor", "worker", "senior"]
LanguageType = Literal["en", "en-IN", "hi", "hi-IN", "mr", "mr-IN"]

INDICATIVE_DISCLAIMER = (
    "Indicative eligibility only — final approval rests with the respective "
    "sanctioning authority. Always verify latest guidelines on the official .gov.in portal."
)

DEFAULT_SCHEMES_PATH = Path(__file__).resolve().parents[2] / "data" / "schemes.json"


class SchemeDocument(BaseModel):
    """Official document requirement for a welfare scheme."""

    doc_name: str
    validity_rule: str


class SchemeCriteria(BaseModel):
    """Deterministic eligibility rule specification for a scheme."""

    state: str
    occupations: list[OccupationType]
    categories: list[str]
    min_age: int | None = None
    max_age: int | None = None
    min_income: int | None = None
    max_income: int | None = None
    additional_notes: list[str] = Field(default_factory=list)


class SchemeRecord(BaseModel):
    """Canonical welfare scheme record loaded from schemes.json."""

    id: str
    name: str
    level: Literal["Central", "Maharashtra"]
    department: str
    benefit: str
    source_url: str
    last_verified_date: str
    priority: int = 1
    criteria: SchemeCriteria
    mutually_exclusive_with: list[str] = Field(default_factory=list)
    required_documents: list[SchemeDocument] = Field(default_factory=list)
    summaries: dict[str, str] = Field(default_factory=dict)

    @field_validator("source_url")
    @classmethod
    def validate_gov_in_url(cls, value: str) -> str:
        """Enforce mandatory .gov.in official source URL guardrail."""
        cleaned = value.strip()
        if not re.match(r"^https://[^/]*\.gov\.in(/|$)", cleaned, flags=re.IGNORECASE):
            raise ValueError(f"source_url must be a verified https://*.gov.in URL, got: {value}")
        return cleaned

    @field_validator("last_verified_date")
    @classmethod
    def validate_iso_date(cls, value: str) -> str:
        """Ensure last_verified_date is a valid ISO YYYY-MM-DD date."""
        date.fromisoformat(value.strip())
        return value.strip()


class EligibilityRequest(BaseModel):
    """Input payload for POST /api/eligibility/check."""

    age: int = Field(..., ge=0, le=120)
    state: str = Field(..., min_length=1)
    annual_income: int = Field(..., ge=0)
    category: str = Field(..., min_length=1)
    occupation: OccupationType
    language: LanguageType = "en"

    @field_validator("state", "category", mode="before")
    @classmethod
    def strip_text(cls, value: str) -> str:
        if isinstance(value, str):
            return value.strip()
        return value

    @field_validator("occupation", "language", mode="before")
    @classmethod
    def normalize_lower(cls, value: str) -> str:
        if isinstance(value, str):
            return value.strip().lower()
        return value


class EligibleScheme(BaseModel):
    """Matched scheme entry returned in the eligible list."""

    id: str
    name: str
    benefit: str
    source_url: str
    last_verified_date: str
    criteria_met: list[str]
    ai_summary: str


class NearMissScheme(BaseModel):
    """Nearly-eligible scheme entry returned in the near_miss list."""

    id: str
    name: str
    criteria_unmet: list[str]
    source_url: str
    last_verified_date: str


class DeduplicatedDocument(BaseModel):
    """Deduplicated document requirement across all eligible schemes."""

    doc_name: str
    validity_rule: str


class EligibilityResponse(BaseModel):
    """Output contract for POST /api/eligibility/check."""

    disclaimer: str
    eligible: list[EligibleScheme]
    near_miss: list[NearMissScheme]
    deduplicated_documents: list[DeduplicatedDocument]


@lru_cache(maxsize=4)
def load_schemes(schemes_path: Path = DEFAULT_SCHEMES_PATH) -> tuple[SchemeRecord, ...]:
    """Load and validate schemes from JSON once per process."""
    raw_data = json.loads(schemes_path.read_text(encoding="utf-8"))
    return tuple(SchemeRecord.model_validate(item) for item in raw_data)


def _evaluate_scheme(
    scheme: SchemeRecord,
    request: EligibilityRequest,
) -> tuple[list[str], list[str], bool]:
    """Evaluate a single scheme deterministically.

    Returns (criteria_met, criteria_unmet, core_profile_matches) where
    core_profile_matches is True when state, occupation, and category all pass.
    """
    criteria = scheme.criteria
    met: list[str] = []
    unmet: list[str] = []

    # 1. State check
    state_ok = (
        criteria.state.lower() == "all"
        or request.state.lower() == criteria.state.lower()
    )
    if state_ok:
        if criteria.state.lower() == "all":
            met.append(f"All-India central scheme (applicable in {request.state})")
        else:
            met.append(f"State domicile matches {criteria.state}")
    else:
        unmet.append(
            f"Requires {criteria.state} state domicile (provided: {request.state})"
        )

    # 2. Occupation check
    occupation_ok = request.occupation in criteria.occupations
    if occupation_ok:
        met.append(f"Occupation matches ({request.occupation})")
    else:
        allowed_occ = ", ".join(criteria.occupations)
        unmet.append(
            f"Restricted to {allowed_occ} occupation (provided: {request.occupation})"
        )

    # 3. Category check
    normalized_categories = [c.lower() for c in criteria.categories]
    category_ok = (
        "all" in normalized_categories
        or request.category.lower() in normalized_categories
    )
    if category_ok:
        if "all" in normalized_categories:
            met.append("Open to all social categories")
        else:
            met.append(f"Category matches ({request.category})")
    else:
        allowed_cat = ", ".join(criteria.categories)
        unmet.append(
            f"Restricted to {allowed_cat} category (provided: {request.category})"
        )

    # 4. Age range check
    min_age = criteria.min_age
    max_age = criteria.max_age
    if min_age is not None and max_age is not None:
        if min_age <= request.age <= max_age:
            met.append(f"Age {request.age} is within {min_age}–{max_age} years")
        else:
            unmet.append(
                f"Age must be between {min_age} and {max_age} years (provided: {request.age})"
            )
    elif min_age is not None:
        if request.age >= min_age:
            met.append(f"Age {request.age} meets minimum {min_age}+ years")
        else:
            shortfall = min_age - request.age
            unmet.append(
                f"Minimum age is {min_age} years (provided: {request.age}; {shortfall} year(s) short)"
            )
    elif max_age is not None:
        if request.age <= max_age:
            met.append(f"Age {request.age} is within maximum {max_age} years")
        else:
            unmet.append(
                f"Maximum age is {max_age} years (provided: {request.age})"
            )

    # 5. Annual income check
    min_income = criteria.min_income
    max_income = criteria.max_income
    income_failed = False

    if min_income is not None and request.annual_income < min_income:
        income_failed = True
        unmet.append(
            f"Minimum annual income for this slab is ₹{min_income:,} "
            f"(provided: ₹{request.annual_income:,}; lower income qualifies for full Post-Matric Scholarship instead)"
        )

    if max_income is not None and request.annual_income > max_income:
        income_failed = True
        excess = request.annual_income - max_income
        unmet.append(
            f"Annual family income exceeds ₹{max_income:,} limit by ₹{excess:,} "
            f"(provided: ₹{request.annual_income:,})"
        )

    if not income_failed:
        if min_income is not None and max_income is not None:
            met.append(
                f"Annual income ₹{request.annual_income:,} is within ₹{min_income:,}–₹{max_income:,}"
            )
        elif max_income is not None:
            met.append(
                f"Annual income ₹{request.annual_income:,} is within ₹{max_income:,} limit"
            )
        else:
            met.append("No upper annual family income limit")

    core_profile_matches = state_ok and occupation_ok and category_ok
    return met, unmet, core_profile_matches


def _build_plain_language_summary(
    scheme: SchemeRecord,
    language: LanguageType,
) -> str:
    """Return a deterministic localized summary when AI enrichment is unavailable."""
    if language in scheme.summaries:
        return scheme.summaries[language]
    if "en" in scheme.summaries:
        return scheme.summaries["en"]
    return f"Indicatively eligible for {scheme.name}: {scheme.benefit}."


def deduplicate_documents(
    eligible_schemes: list[SchemeRecord],
) -> list[DeduplicatedDocument]:
    """Deduplicate required documents across all eligible schemes, preserving order."""
    seen_rules: dict[str, list[str]] = {}
    display_names: dict[str, str] = {}

    for scheme in eligible_schemes:
        for doc in scheme.required_documents:
            key = " ".join(doc.doc_name.strip().lower().split())
            if key not in seen_rules:
                display_names[key] = doc.doc_name.strip()
                seen_rules[key] = [doc.validity_rule.strip()]
            elif doc.validity_rule.strip() not in seen_rules[key]:
                seen_rules[key].append(doc.validity_rule.strip())

    return [
        DeduplicatedDocument(
            doc_name=display_names[key],
            validity_rule="; ".join(rules),
        )
        for key, rules in seen_rules.items()
    ]


def evaluate_eligibility(
    request: EligibilityRequest,
    schemes: tuple[SchemeRecord, ...] | None = None,
) -> EligibilityResponse:
    """Run deterministic eligibility evaluation, mutual exclusivity, and doc deduplication."""
    all_schemes = schemes if schemes is not None else load_schemes()

    raw_eligible: list[tuple[SchemeRecord, list[str]]] = []
    near_miss_entries: list[NearMissScheme] = []

    for scheme in all_schemes:
        met, unmet, core_profile_matches = _evaluate_scheme(scheme, request)
        if not unmet:
            raw_eligible.append((scheme, met))
        elif core_profile_matches:
            near_miss_entries.append(
                NearMissScheme(
                    id=scheme.id,
                    name=scheme.name,
                    criteria_unmet=unmet,
                    source_url=scheme.source_url,
                    last_verified_date=scheme.last_verified_date,
                )
            )

    # Sort raw eligible schemes so higher-priority / Maharashtra-specific schemes win mutual exclusivity
    raw_eligible.sort(
        key=lambda item: (
            item[0].priority,
            0 if item[0].level == "Maharashtra" else 1,
            item[0].id,
        )
    )

    accepted_records: list[SchemeRecord] = []
    accepted_by_id: dict[str, SchemeRecord] = {}
    eligible_entries: list[EligibleScheme] = []

    for scheme, met in raw_eligible:
        conflicting_scheme: SchemeRecord | None = None
        for accepted in accepted_records:
            if (
                accepted.id in scheme.mutually_exclusive_with
                or scheme.id in accepted.mutually_exclusive_with
            ):
                conflicting_scheme = accepted
                break

        if conflicting_scheme is not None:
            near_miss_entries.append(
                NearMissScheme(
                    id=scheme.id,
                    name=scheme.name,
                    criteria_unmet=[
                        f"Mutually exclusive with '{conflicting_scheme.name}' "
                        "(cannot avail both scholarships simultaneously)"
                    ],
                    source_url=scheme.source_url,
                    last_verified_date=scheme.last_verified_date,
                )
            )
            continue

        accepted_records.append(scheme)
        accepted_by_id[scheme.id] = scheme
        eligible_entries.append(
            EligibleScheme(
                id=scheme.id,
                name=scheme.name,
                benefit=scheme.benefit,
                source_url=scheme.source_url,
                last_verified_date=scheme.last_verified_date,
                criteria_met=met,
                ai_summary=_build_plain_language_summary(scheme, request.language),
            )
        )

    deduped_docs = deduplicate_documents(accepted_records)

    return EligibilityResponse(
        disclaimer=INDICATIVE_DISCLAIMER,
        eligible=eligible_entries,
        near_miss=near_miss_entries,
        deduplicated_documents=deduped_docs,
    )
