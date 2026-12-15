"""SQLite/SQLModel application pipeline tracker and FreeLLMAPI delay root-probe analyzer."""

from __future__ import annotations

import json
import logging
import os
import re
from functools import lru_cache
from pathlib import Path
from typing import Any, Literal

from dotenv import load_dotenv
from openai import OpenAI
from pydantic import BaseModel, Field as PydanticField, field_validator
from sqlmodel import Field, Session, SQLModel, create_engine, select

from app.security import encrypt_payload

logger = logging.getLogger(__name__)

# backend/.env — loaded here so FreeLLMAPI settings exist even when this
# module is imported without going through app.main first.
_ENV_PATH = Path(__file__).resolve().parents[2] / ".env"
load_dotenv(dotenv_path=_ENV_PATH)

# Fast non-reasoning model pinned for voice replies. The gateway's "auto"
# routing can pick slow reasoning models whose chain-of-thought (<think>
# blocks, "We need to answer in Hindi..." preambles) leaks into TTS playback.
_DEFAULT_FREELLMAPI_MODEL = "gemini-2.5-flash"

StageType = Literal["submitted", "institute", "ddo", "pfms_npci", "failed"]
LanguageType = Literal["en", "en-IN", "hi", "hi-IN", "mr", "mr-IN"]

DEFAULT_DB_PATH = Path(__file__).resolve().parents[2] / "data" / "yojanatrace.db"

STAGE_SLA_DAYS: dict[str, int] = {
    "submitted": 7,
    "institute": 10,
    "ddo": 15,
    "pfms_npci": 7,
    "failed": 7,
    "disbursed": 0,
}

PIPELINE_STAGES: tuple[tuple[str, str], ...] = (
    ("submitted", "Submitted"),
    ("institute", "Institute"),
    ("ddo", "DDO"),
    ("pfms_npci", "PFMS/NPCI"),
    ("disbursed", "Disbursed"),
)


class TrackedApplication(SQLModel, table=True):
    """Persistent citizen welfare application record tracked in SQLite."""

    application_id: str = Field(primary_key=True)
    persona: str
    citizen_name: str
    scheme_id: str
    scheme_name: str
    portal: str
    current_stage: str
    days_stuck: int
    status_message: str
    issue_summary: str
    stages_json: str
    encrypted_vault_meta: str | None = None


class PipelineStageItem(BaseModel):
    """Individual stage status inside an application's 5-step pipeline."""

    stage: str
    label: str
    status: Literal["completed", "stuck", "failed", "pending"]
    note: str = ""


class TrackedApplicationOut(BaseModel):
    """API schema for GET /api/tracker/applications."""

    application_id: str
    persona: str
    citizen_name: str
    scheme_id: str
    scheme_name: str
    portal: str
    current_stage: str
    days_stuck: int
    sla_status: str
    status_message: str
    issue: str
    stages: list[PipelineStageItem]
    vault_encrypted: bool


class DiagnoseRequest(BaseModel):
    """Input payload for POST /api/tracker/diagnose."""

    application_id: str = PydanticField(..., min_length=1)
    scheme_name: str = PydanticField(..., min_length=1)
    current_stage: StageType
    days_stuck: int = PydanticField(..., ge=0, le=3650)
    status_message: str = PydanticField(..., min_length=1)
    language: LanguageType = "en"

    @field_validator("application_id", "scheme_name", "status_message", mode="before")
    @classmethod
    def strip_strings(cls, value: str) -> str:
        return value.strip() if isinstance(value, str) else value

    @field_validator("current_stage", "language", mode="before")
    @classmethod
    def normalize_lower(cls, value: str) -> str:
        return value.strip().lower() if isinstance(value, str) else value


class DiagnoseResponse(BaseModel):
    """Output contract for POST /api/tracker/diagnose."""

    root_cause: str
    sla_status: str
    action_steps: list[str]
    grievance_letter: str


def _resolve_db_path(db_path: Path | None = None) -> Path:
    if db_path is not None:
        return db_path
    env_path = os.getenv("YOJANATRACE_DB_PATH", "").strip()
    return Path(env_path) if env_path else DEFAULT_DB_PATH


@lru_cache(maxsize=8)
def _cached_engine(resolved_path_str: str):
    path = Path(resolved_path_str)
    path.parent.mkdir(parents=True, exist_ok=True)
    engine = create_engine(
        f"sqlite:///{path}",
        connect_args={"check_same_thread": False},
    )
    SQLModel.metadata.create_all(engine)
    return engine


def get_engine(db_path: Path | None = None):
    """Return a SQLAlchemy/SQLModel engine for the tracker SQLite database."""
    resolved = _resolve_db_path(db_path).resolve()
    return _cached_engine(str(resolved))


def _build_seed_applications() -> list[TrackedApplication]:
    """Build 3 realistic demo applications with Fernet-encrypted vault metadata."""
    seeds = [
        {
            "application_id": "MH20269941",
            "persona": "Rohan (Student)",
            "citizen_name": "Rohan Kulkarni",
            "scheme_id": "mahadbt-postmatric-obc",
            "scheme_name": "Post Matric Scholarship to OBC Students (MahaDBT)",
            "portal": "MahaDBT",
            "current_stage": "ddo",
            "days_stuck": 42,
            "status_message": "Under DDO Scrutiny - Pending Voucher Sanction",
            "issue_summary": "Stuck at District Drawing & Disbursing Officer (DDO) for 42 days (15-day SLA breached).",
            "stages": [
                {"stage": "submitted", "label": "Submitted", "status": "completed", "note": "Submitted with CAP allotment"},
                {"stage": "institute", "label": "Institute", "status": "completed", "note": "College principal verified bonafide"},
                {"stage": "ddo", "label": "DDO", "status": "stuck", "note": "Pending DDO digital voucher sign-off (42 days)"},
                {"stage": "pfms_npci", "label": "PFMS/NPCI", "status": "pending", "note": "Awaiting DDO treasury batch"},
                {"stage": "disbursed", "label": "Disbursed", "status": "pending", "note": "Not yet credited"},
            ],
            "vault_meta": {
                "masked_aadhaar": "XXXX-XXXX-4821",
                "checklist_verified": [
                    "Aadhaar Card",
                    "Maharashtra Domicile Certificate",
                    "Caste Certificate",
                    "Non-Creamy Layer Certificate",
                    "Family Annual Income Certificate",
                ],
                "redacted_locally": True,
            },
        },
        {
            "application_id": "PMK20264418",
            "persona": "Ramesh (Farmer)",
            "citizen_name": "Ramesh Patil",
            "scheme_id": "pm-kisan",
            "scheme_name": "Pradhan Mantri Kisan Samman Nidhi (PM-KISAN)",
            "portal": "PM-KISAN / PFMS",
            "current_stage": "failed",
            "days_stuck": 18,
            "status_message": "DBT Failed - NPCI Inactive",
            "issue_summary": "18th installment rejected by PFMS because bank account is not mapped on NPCI Aadhaar Mapper.",
            "stages": [
                {"stage": "submitted", "label": "Submitted", "status": "completed", "note": "e-KYC & 7/12 record linked"},
                {"stage": "institute", "label": "Institute", "status": "completed", "note": "Tehsil land seeding approved"},
                {"stage": "ddo", "label": "DDO", "status": "completed", "note": "State nodal FTO generated"},
                {"stage": "pfms_npci", "label": "PFMS/NPCI", "status": "failed", "note": "DBT Failed - NPCI Inactive"},
                {"stage": "disbursed", "label": "Disbursed", "status": "pending", "note": "Payment returned by bank"},
            ],
            "vault_meta": {
                "masked_aadhaar": "XXXX-XXXX-9104",
                "checklist_verified": [
                    "Aadhaar Card",
                    "7/12 Land Extract (Satbara Utara)",
                    "Bank Passbook (Aadhaar/NPCI Seeded)",
                ],
                "redacted_locally": True,
            },
        },
        {
            "application_id": "SVA20261105",
            "persona": "Sunita (Street Vendor)",
            "citizen_name": "Sunita Jadhav",
            "scheme_id": "pm-svanidhi",
            "scheme_name": "PM Street Vendor's AtmaNirbhar Nidhi (PM SVANidhi)",
            "portal": "PM SVANidhi / PFMS",
            "current_stage": "pfms_npci",
            "days_stuck": 14,
            "status_message": "PFMS Pending - Bank Account & IFSC Validation",
            "issue_summary": "Interest subsidy & micro-loan disbursal queued at PFMS due to merged bank IFSC mismatch.",
            "stages": [
                {"stage": "submitted", "label": "Submitted", "status": "completed", "note": "CoV/ULB LoR uploaded"},
                {"stage": "institute", "label": "Institute", "status": "completed", "note": "Municipal Town Vending Committee verified"},
                {"stage": "ddo", "label": "DDO", "status": "completed", "note": "Lending bank sanctioned ₹10,000"},
                {"stage": "pfms_npci", "label": "PFMS/NPCI", "status": "stuck", "note": "PFMS bank IFSC validation pending (14 days)"},
                {"stage": "disbursed", "label": "Disbursed", "status": "pending", "note": "Awaiting PFMS clearance"},
            ],
            "vault_meta": {
                "masked_aadhaar": "XXXX-XXXX-3379",
                "checklist_verified": [
                    "Aadhaar Card",
                    "Certificate of Vending / ULB Letter of Recommendation",
                    "Bank Passbook (Aadhaar/NPCI Seeded)",
                ],
                "redacted_locally": True,
            },
        },
    ]

    records: list[TrackedApplication] = []
    for item in seeds:
        records.append(
            TrackedApplication(
                application_id=item["application_id"],
                persona=item["persona"],
                citizen_name=item["citizen_name"],
                scheme_id=item["scheme_id"],
                scheme_name=item["scheme_name"],
                portal=item["portal"],
                current_stage=item["current_stage"],
                days_stuck=item["days_stuck"],
                status_message=item["status_message"],
                issue_summary=item["issue_summary"],
                stages_json=json.dumps(item["stages"], ensure_ascii=False),
                encrypted_vault_meta=encrypt_payload(item["vault_meta"]),
            )
        )
    return records


def ensure_seeded(db_path: Path | None = None) -> None:
    """Idempotently seed the 3 realistic demo applications into SQLite."""
    engine = get_engine(db_path)
    with Session(engine) as session:
        existing_ids = set(session.exec(select(TrackedApplication.application_id)).all())
        missing = [app for app in _build_seed_applications() if app.application_id not in existing_ids]
        if missing:
            session.add_all(missing)
            session.commit()


def compute_sla_status(current_stage: str, days_stuck: int) -> str:
    """Compute deterministic SLA compliance string for the given stage and duration."""
    if current_stage == "disbursed":
        return "Completed"
    sla_days = STAGE_SLA_DAYS.get(current_stage, 7)
    if days_stuck > sla_days:
        return f"Breached ({sla_days}-day SLA)"
    return f"Within SLA ({sla_days}-day SLA)"


def list_tracked_applications(db_path: Path | None = None) -> list[TrackedApplicationOut]:
    """Return all tracked applications from SQLite, ensuring seed data exists."""
    ensure_seeded(db_path)
    engine = get_engine(db_path)
    with Session(engine) as session:
        rows = session.exec(select(TrackedApplication)).all()

    results: list[TrackedApplicationOut] = []
    for row in rows:
        stages = [PipelineStageItem.model_validate(s) for s in json.loads(row.stages_json)]
        results.append(
            TrackedApplicationOut(
                application_id=row.application_id,
                persona=row.persona,
                citizen_name=row.citizen_name,
                scheme_id=row.scheme_id,
                scheme_name=row.scheme_name,
                portal=row.portal,
                current_stage=row.current_stage,
                days_stuck=row.days_stuck,
                sla_status=compute_sla_status(row.current_stage, row.days_stuck),
                status_message=row.status_message,
                issue=row.issue_summary,
                stages=stages,
                vault_encrypted=bool(row.encrypted_vault_meta),
            )
        )
    return results


def get_tracked_application(
    application_id: str,
    db_path: Path | None = None,
) -> TrackedApplicationOut | None:
    """Fetch a single tracked application by ID, or None if not found."""
    ensure_seeded(db_path)
    engine = get_engine(db_path)
    with Session(engine) as session:
        row = session.get(TrackedApplication, application_id)
    if row is None:
        return None
    stages = [PipelineStageItem.model_validate(s) for s in json.loads(row.stages_json)]
    return TrackedApplicationOut(
        application_id=row.application_id,
        persona=row.persona,
        citizen_name=row.citizen_name,
        scheme_id=row.scheme_id,
        scheme_name=row.scheme_name,
        portal=row.portal,
        current_stage=row.current_stage,
        days_stuck=row.days_stuck,
        sla_status=compute_sla_status(row.current_stage, row.days_stuck),
        status_message=row.status_message,
        issue=row.issue_summary,
        stages=stages,
        vault_encrypted=bool(row.encrypted_vault_meta),
    )


def _classify_bottleneck(current_stage: str, status_message: str) -> str:
    """Deterministically classify cryptic portal status strings into a bottleneck type."""
    msg = status_message.lower()
    if any(k in msg for k in ("npci", "aadhaar not seeded", "npci inactive", "mapper", "dbt failed")):
        return "npci_aadhaar_unseeded"
    if any(k in msg for k in ("ifsc", "pfms", "bank validation", "account validation")):
        return "pfms_bank_validation"
    if current_stage == "ddo" or any(k in msg for k in ("ddo", "voucher", "treasury", "scrutiny")):
        return "ddo_voucher_hold"
    if current_stage == "institute" or any(k in msg for k in ("institute", "college", "principal", "nodal", "tehsil")):
        return "institute_nodal_pending"
    if current_stage == "failed":
        return "npci_aadhaar_unseeded"
    if current_stage == "pfms_npci":
        return "pfms_bank_validation"
    return "submitted_intake_pending"


def _deterministic_fallback_diagnosis(
    request: DiagnoseRequest,
    sla_status: str,
    bottleneck: str,
) -> DiagnoseResponse:
    """Produce a grounded, localized diagnosis and grievance letter without LLM dependency."""
    # Normalize BCP-47 region suffix: "hi-IN" -> "hi", "mr-IN" -> "mr"
    lang = request.language.split("-")[0]
    app_id = request.application_id
    scheme = request.scheme_name
    days = request.days_stuck
    msg = request.status_message

    templates: dict[str, dict[str, Any]] = {
        "npci_aadhaar_unseeded": {
            "root_cause": {
                "en": (
                    f"DBT transfer for {scheme} ({app_id}) failed because your bank account is either "
                    f"not mapped on the NPCI Aadhaar Mapper or Aadhaar-DBT seeding is inactive ({msg}). "
                    f"Pending for {days} days ({sla_status})."
                ),
                "hi": (
                    f"{scheme} ({app_id}) का डीबीटी भुगतान इसलिए रुका है क्योंकि आपका बैंक खाता NPCI आधार मैपर "
                    f"से सक्रिय रूप से लिंक (सीडेड) नहीं है ({msg})। यह {days} दिनों से लंबित है ({sla_status})।"
                ),
                "mr": (
                    f"{scheme} ({app_id}) चे डीबीटी पेमेंट थांबले आहे कारण तुमचे बँक खाते NPCI आधार मॅपरवर "
                    f"सक्रिय (सीडेड) नाही ({msg}). हे प्रकरण {days} दिवसांपासून प्रलंबित आहे ({sla_status})."
                ),
            },
            "steps": {
                "en": [
                    "Check Aadhaar-Bank seeding status on resident.uidai.gov.in or via *99*99# from your Aadhaar-linked mobile.",
                    "Visit your bank branch with your Aadhaar card & passbook and submit the NPCI Aadhaar Seeding / DBT Mandate Form.",
                    "Confirm the bank clerk updates NPCI mapper status (not just e-KYC), then re-verify on the scheme portal within 48 hours.",
                ],
                "hi": [
                    "आधार-बैंक सीडिंग की स्थिति *99*99# डायल करके या resident.uidai.gov.in पर जांचें।",
                    "अपने बैंक शाखा में आधार कार्ड और पासबुक लेकर जाएं और NPCI DBT मैपिंग (Aadhaar Seeding) फॉर्म जमा करें।",
                    "48 घंटे बाद पोर्टल पर पुनः जांच करें या संबंधित नोडल अधिकारी को रसीद दिखाएं।",
                ],
                "mr": [
                    "*99*99# डायल करून किंवा resident.uidai.gov.in वर तुमची आधार-बँक सीडिंग स्थिती तपासा.",
                    "आधार कार्ड व पासबुक घेऊन बँक शाखेत जा आणि NPCI आधार सीडिंग (DBT Mandate) फॉर्म जमा करा.",
                    "४८ तासांनंतर बँकेने NPCI मॅपर अपडेट केल्याची खात्री करून पोर्टलवर स्थिती तपासा.",
                ],
            },
            "authority": "The Branch Manager / District Nodal DBT Officer",
        },
        "ddo_voucher_hold": {
            "root_cause": {
                "en": (
                    f"Application {app_id} for {scheme} is stuck in the District Drawing & Disbursing Officer (DDO) "
                    f"scrutiny queue awaiting digital voucher batch approval ({msg}). Delayed {days} days ({sla_status})."
                ),
                "hi": (
                    f"{scheme} का आवेदन ({app_id}) जिला आहरण एवं संवितरण अधिकारी (DDO) के पास वाउचर स्वीकृति "
                    f"के लिए {days} दिनों से अटका है ({msg}, {sla_status})।"
                ),
                "mr": (
                    f"{scheme} चा अर्ज ({app_id}) जिल्हा आहरण व संवितरण अधिकारी (DDO) यांच्याकडे व्हाउचर "
                    f"मंजुरीसाठी {days} दिवसांपासून प्रलंबित आहे ({msg}, {sla_status})."
                ),
            },
            "steps": {
                "en": [
                    "Verify on the portal whether any 'Send Back to Applicant' or Income/NCL document query is pending in your login.",
                    "Contact your Institute Scholarship Clerk to confirm your application lot number was forwarded to the District DDO.",
                    "Submit the formal escalation letter below to the District Social Welfare / DDO Grievance Cell and file a ticket on Aaple Sarkar / CPGRAMS.",
                ],
                "hi": [
                    "पोर्टल लॉगिन में जांचें कि कोई दस्तावेज़ त्रुटि (Send Back) या आय/एनसीएल प्रमाणपत्र आपत्ति तो नहीं है।",
                    "अपने कॉलेज/संस्थान के छात्रवृत्ति क्लर्क से लॉट नंबर और DDO को अग्रेषित करने की तारीख की पुष्टि करें।",
                    "नीचे दिया गया औपचारिक शिकायत पत्र जिला समाज कल्याण / DDO कार्यालय में जमा करें और आपले सरकार पोर्टल पर टिकट दर्ज करें।",
                ],
                "mr": [
                    "पोर्टल लॉगिनमध्ये कोणतीही कागदपत्र त्रुटी (Send Back) प्रलंबित नाही ना याची खात्री करा.",
                    "तुमच्या महाविद्यालयातील शिष्यवृत्ती लिपिकाकडून अर्ज DDO कडे पाठवल्याचा लॉट क्रमांक घ्या.",
                    "खालील तक्रार अर्ज जिल्हा समाज कल्याण / DDO कार्यालयात सादर करा आणि आपले सरकार पोर्टलवर तक्रार नोंदवा.",
                ],
            },
            "authority": "The District Social Welfare Officer / Drawing & Disbursing Officer (DDO)",
        },
        "pfms_bank_validation": {
            "root_cause": {
                "en": (
                    f"Payment for {scheme} ({app_id}) is held at PFMS bank validation ({msg}), commonly caused by "
                    f"an outdated IFSC code after bank merger, dormant account status, or name mismatch. Pending {days} days ({sla_status})."
                ),
                "hi": (
                    f"{scheme} ({app_id}) का भुगतान PFMS बैंक सत्यापन स्तर पर {days} दिनों से अटका है ({msg})। "
                    f"यह अक्सर बैंक विलय के बाद पुराने IFSC कोड या निष्क्रिय खाते के कारण होता है ({sla_status})।"
                ),
                "mr": (
                    f"{scheme} ({app_id}) चे पेमेंट PFMS बँक पडताळणी टप्प्यावर {days} दिवसांपासून अडकले आहे ({msg}). "
                    f"बँक विलीनीकरणानंतर जुना IFSC कोड किंवा खाते निष्क्रिय असल्यास ही समस्या येते ({sla_status})."
                ),
            },
            "steps": {
                "en": [
                    "Check whether your bank branch IFSC changed due to a public-sector bank merger and verify your account is active (non-dormant).",
                    "Visit pfms.nic.in ('Track DBT Details') with your application ID to confirm exact PFMS rejection/validation remarks.",
                    "Update your corrected IFSC/bank details via your ULB/Nodal Officer and submit the escalation letter if unresolved past 7 days.",
                ],
                "hi": [
                    "जांचें कि बैंक विलय के कारण आपका IFSC कोड तो नहीं बदला है और बैंक खाता सक्रिय (चालू) स्थिति में है।",
                    "pfms.nic.in पर 'Track DBT Details' में जाकर अपनी एप्लीकेशन आईडी से सटीक टिप्पणी देखें।",
                    "सुधारा हुआ IFSC/खाता विवरण संबंधित नोडल अधिकारी के पास अपडेट कराएं और नीचे दिया गया पत्र जमा करें।",
                ],
                "mr": [
                    "बँक विलीनीकरणामुळे तुमचा IFSC कोड बदलला आहे का आणि बँक खाते सक्रिय आहे का ते तपासा.",
                    "pfms.nic.in वर 'Track DBT Details' मध्ये अर्जाचा क्रमांक टाकून नेमका शेरा तपासा.",
                    "अद्ययावत IFSC/खाते तपशील नोडल अधिकाऱ्याकडे अपडेट करा आणि ७ दिवसांपेक्षा जास्त उशीर झाल्यास तक्रार पत्र द्या.",
                ],
            },
            "authority": "The Nodal Officer (PFMS / DBT Cell) & Lending Bank Manager",
        },
        "institute_nodal_pending": {
            "root_cause": {
                "en": (
                    f"Application {app_id} for {scheme} is awaiting Institute/Tehsil nodal verification ({msg}) "
                    f"for {days} days ({sla_status})."
                ),
                "hi": (
                    f"{scheme} का आवेदन ({app_id}) संस्थान/तहसील नोडल अधिकारी के सत्यापन स्तर पर {days} दिनों से लंबित है ({msg}, {sla_status})।"
                ),
                "mr": (
                    f"{scheme} चा अर्ज ({app_id}) संस्था/तहसील नोडल अधिकाऱ्यांच्या पडताळणीसाठी {days} दिवसांपासून प्रलंबित आहे ({msg}, {sla_status})."
                ),
            },
            "steps": {
                "en": [
                    "Carry original Aadhaar, Income/Caste certificates, and fee receipt to your Institute/Tehsil Nodal Clerk.",
                    "Request biometric/DSC approval on the portal before the scheme batch cut-off date.",
                    "Collect an acknowledgement slip or escalate using the grievance letter below if delayed beyond SLA.",
                ],
                "hi": [
                    "मूल आधार, आय/जाति प्रमाण पत्र और शुल्क रसीद लेकर संस्थान/तहसील नोडल क्लर्क से मिलें।",
                    "कट-ऑफ तिथि से पहले पोर्टल पर बायोमेट्रिक/DSC सत्यापन पूरा करने का अनुरोध करें।",
                    "रसीद प्राप्त करें और SLA उल्लंघन होने पर नीचे दिया गया शिकायत पत्र जमा करें।",
                ],
                "mr": [
                    "मूळ आधार, उत्पन्न/जात प्रमाणपत्र आणि फी पावती घेऊन संस्था/तहसील नोडल लिपिकाकडे जा.",
                    "अंतिम मुदतीपूर्वी पोर्टलवर बायोमेट्रिक/DSC मंजुरी पूर्ण करण्याची विनंती करा.",
                    "पोचपावती घ्या आणि SLA उल्लंघन झाल्यास खालील तक्रार पत्र सादर करा.",
                ],
            },
            "authority": "The Institute Principal / Tehsil Nodal Verification Officer",
        },
        "submitted_intake_pending": {
            "root_cause": {
                "en": (
                    f"Application {app_id} for {scheme} is queued in initial portal intake/e-KYC verification "
                    f"({msg}) for {days} days ({sla_status})."
                ),
                "hi": (
                    f"{scheme} का आवेदन ({app_id}) प्रारंभिक पोर्टल जांच स्तर पर {days} दिनों से लंबित है ({msg}, {sla_status})।"
                ),
                "mr": (
                    f"{scheme} चा अर्ज ({app_id}) प्राथमिक पोर्टल तपासणी टप्प्यावर {days} दिवसांपासून प्रलंबित आहे ({msg}, {sla_status})."
                ),
            },
            "steps": {
                "en": [
                    "Log in to the official portal and verify that e-KYC and OTP/document uploads show 'Submitted Successfully'.",
                    "Wait up to the 7-day initial intake SLA, or raise a portal grievance ticket with your application ID.",
                ],
                "hi": [
                    "आधिकारिक पोर्टल पर लॉगिन करके जांचें कि e-KYC और दस्तावेज़ अपलोड पूर्ण हो चुके हैं।",
                    "7-दिवसीय प्रारंभिक SLA के बाद भी प्रगति न होने पर हेल्पडेस्क टिकट दर्ज करें।",
                ],
                "mr": [
                    "अधिकृत पोर्टलवर लॉगिन करून e-KYC आणि कागदपत्रे अपलोड पूर्ण झाल्याची खात्री करा.",
                    "७ दिवसांच्या प्राथमिक SLA नंतरही प्रगती न झाल्यास हेल्पडेस्क तक्रार नोंदवा.",
                ],
            },
            "authority": "The Scheme Portal Grievance Redressal Officer",
        },
    }

    block = templates.get(bottleneck, templates["submitted_intake_pending"])
    root_cause = block["root_cause"][lang]
    steps = block["steps"][lang]
    authority = block["authority"]

    if lang == "hi":
        letter = (
            f"सेवा में,\n{authority},\n\n"
            f"विषय: आवेदन संख्या {app_id} ({scheme}) के लंबित निस्तारण के संबंध में त्वरित कार्रवाई हेतु प्रार्थना पत्र।\n\n"
            f"महोदय/महोदया,\n"
            f"मेरा {scheme} आवेदन (आईडी: {app_id}) पिछले {days} दिनों से '{request.current_stage}' स्तर पर "
            f"लंबित है। पोर्टल पर वर्तमान स्थिति '{msg}' दिखाई दे रही है, जिससे {sla_status} का उल्लंघन हुआ है।\n\n"
            f"अतः आपसे विनम्र अनुरोध है कि मेरे आवेदन की जांच कर शीघ्र डीबीटी/स्वीकृति प्रक्रिया पूर्ण करने की कृपा करें।\n\n"
            f"भवदीय,\nआवेदक (आवेदन आईडी: {app_id})"
        )
    elif lang == "mr":
        letter = (
            f"प्रति,\n{authority},\n\n"
            f"विषय: अर्ज क्रमांक {app_id} ({scheme}) मधील प्रलंबित प्रक्रियेबाबत तातडीने कार्यवाही करण्याबाबत.\n\n"
            f"महोदय/महोदया,\n"
            f"माझा {scheme} अंतर्गत अर्ज (क्रमांक: {app_id}) मागील {days} दिवसांपासून '{request.current_stage}' "
            f"टप्प्यावर प्रलंबित आहे. पोर्टलवरील सद्यस्थिती '{msg}' अशी असून {sla_status} मर्यादा ओलांडली आहे.\n\n"
            f"तरी कृपया माझ्या अर्जाची पडताळणी करून पुढील डीबीटी/मंजुरी प्रक्रिया लवकरात लवकर पूर्ण करावी, ही विनंती.\n\n"
            f"आपला नम्र,\nअर्जदार (अर्ज क्रमांक: {app_id})"
        )
    else:
        letter = (
            f"To,\n{authority},\n\n"
            f"Subject: Escalation for Delayed Processing of Application {app_id} under {scheme}\n\n"
            f"Respected Sir/Madam,\n"
            f"My application (ID: {app_id}) under {scheme} has remained stuck at the '{request.current_stage}' stage "
            f"for {days} days ({sla_status}). The portal currently displays: '{msg}'.\n\n"
            f"I kindly request an urgent review and clearance of the bottleneck so that the entitled welfare benefit "
            f"can be processed via DBT at the earliest.\n\n"
            f"Sincerely,\nApplicant (Application ID: {app_id})"
        )

    return DiagnoseResponse(
        root_cause=root_cause,
        sla_status=sla_status,
        action_steps=steps,
        grievance_letter=letter,
    )


def _freellmapi_settings() -> tuple[str, str, str, float]:
    """Read FreeLLMAPI connection settings from the environment."""
    base_url = os.getenv("FREELLMAPI_BASE_URL", "http://127.0.0.1:31415/v1").strip() or "http://127.0.0.1:31415/v1"
    api_key = os.getenv("FREELLMAPI_API_KEY", "not-needed").strip() or "not-needed"
    model = (os.getenv("FREELLMAPI_MODEL", _DEFAULT_FREELLMAPI_MODEL).strip()
             or _DEFAULT_FREELLMAPI_MODEL)
    if model.lower() == "auto":
        # Never route voice replies through "auto": it may select a reasoning
        # model whose chain-of-thought leaks into the spoken reply.
        model = _DEFAULT_FREELLMAPI_MODEL
    try:
        timeout = float(os.getenv("FREELLMAPI_TIMEOUT", "20"))
    except ValueError:
        timeout = 20.0
    return base_url, api_key, model, timeout


_THINK_BLOCK_RE = re.compile(r"<think>.*?</think>", re.DOTALL | re.IGNORECASE)
_THINK_UNCLOSED_RE = re.compile(r"<think>.*$", re.DOTALL | re.IGNORECASE)
_COT_PREAMBLE_START_RE = re.compile(
    r"^\s*(?:we\s+(?:need|should|must|can)\b|the\s+(?:user|caller)\s+(?:is|wants?|asks?|said)\b|"
    r"let(?:'s| us)\s+(?:think|reason|analyse|analyze)\b|thinking\s*:|reasoning\s*:|"
    r"internal reasoning\b)",
    re.IGNORECASE,
)


def _strip_reasoning_leaks(content: str) -> str:
    """Remove <think> blocks and chain-of-thought preambles from an LLM reply.

    Reasoning models routed through the gateway can prepend internal monologue
    ("We need to answer in Hindi...") or wrap it in <think> tags. Voice
    playback must never speak that, so strip it defensively before returning.
    """
    text = content or ""
    text = _THINK_BLOCK_RE.sub("", text)
    text = _THINK_UNCLOSED_RE.sub("", text)
    text = text.strip()

    # Drop leading CoT sentences on the first line ("We need to answer in
    # Hindi. <real answer>") so the actual reply survives.
    while True:
        sentence_end = text.find(". ")
        if sentence_end == -1 or not _COT_PREAMBLE_START_RE.match(text):
            break
        text = text[sentence_end + 2:].lstrip()

    # Drop any remaining leading preamble lines.
    lines = text.splitlines()
    changed = True
    while changed and lines:
        changed = False
        while lines and not lines[0].strip():
            lines.pop(0)
            changed = True
        if lines and _COT_PREAMBLE_START_RE.match(lines[0].strip()):
            lines.pop(0)
            changed = True
    return "\n".join(lines).strip()


def get_openai_client() -> OpenAI:
    """Create an OpenAI client targeting the local FreeLLMAPI gateway."""
    base_url, api_key, _model, timeout = _freellmapi_settings()
    return OpenAI(
        base_url=base_url,
        api_key=api_key,
        timeout=timeout,
        max_retries=0,
    )


def call_freellmapi_chat(
    system_prompt: str,
    user_prompt: str,
    max_tokens: int = 700,
) -> str | None:
    """Call local FreeLLMAPI gateway safely; return None if offline or errored.

    Connection, timeout, and HTTP failures are logged. A non-empty string means
    the gateway produced the reply (callers should set VoiceTurnResponse.ai_powered).
    """
    base_url, _api_key, model, timeout = _freellmapi_settings()
    # Belt-and-braces: forbid reasoning output in every call. The delay
    # diagnostician asks for strict JSON, so tailor the wording to its contract.
    if "valid json" in system_prompt.lower():
        guarded_system_prompt = (
            f"{system_prompt} Output ONLY the final JSON object. "
            "Never include internal reasoning, analysis, or step-by-step instructions."
        )
    else:
        guarded_system_prompt = (
            f"{system_prompt} Output ONLY the final spoken reply for the caller. "
            "Never include internal reasoning, analysis, or step-by-step instructions."
        )
    try:
        client = get_openai_client()
        response = client.chat.completions.create(
            model=model,
            messages=[
                {"role": "system", "content": guarded_system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            temperature=0.2,
            max_tokens=max_tokens,
        )
        content = response.choices[0].message.content
        cleaned = _strip_reasoning_leaks(content) if content else ""
        if not cleaned:
            logger.warning(
                "FreeLLMAPI returned an empty reply (base_url=%s model=%s timeout=%ss)",
                base_url,
                model,
                timeout,
            )
            return None
        return cleaned
    except Exception as exc:
        logger.warning(
            "FreeLLMAPI chat failed (base_url=%s model=%s timeout=%ss): %s: %s",
            base_url,
            model,
            timeout,
            type(exc).__name__,
            exc,
        )
        return None


def _extract_json_object(raw_text: str) -> dict[str, Any] | None:
    """Parse JSON from an LLM response, stripping markdown code fences if present."""
    cleaned = raw_text.strip()
    if cleaned.startswith("```"):
        lines = cleaned.splitlines()
        if lines and lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].strip() == "```":
            lines = lines[:-1]
        cleaned = "\n".join(lines).strip()
    try:
        parsed = json.loads(cleaned)
        return parsed if isinstance(parsed, dict) else None
    except json.JSONDecodeError:
        start = cleaned.find("{")
        end = cleaned.rfind("}")
        if start != -1 and end > start:
            try:
                parsed = json.loads(cleaned[start : end + 1])
                return parsed if isinstance(parsed, dict) else None
            except json.JSONDecodeError:
                return None
        return None


def _prompt_language_name(language: str) -> str:
    """Map en/hi/mr and BCP-47 tags such as hi-IN to an English language name."""
    base = (language or "en").split("-")[0].lower()
    return {"en": "English", "hi": "Hindi", "mr": "Marathi"}.get(base, "English")


def diagnose_delay(request: DiagnoseRequest, *, allow_llm: bool = True) -> DiagnoseResponse:
    """Decode cryptic portal delay status against SLA and enrich via FreeLLMAPI with fallback."""
    sla_status = compute_sla_status(request.current_stage, request.days_stuck)
    bottleneck = _classify_bottleneck(request.current_stage, request.status_message)
    fallback = _deterministic_fallback_diagnosis(request, sla_status, bottleneck)
    if not allow_llm:
        return fallback

    lang_label = _prompt_language_name(request.language)
    system_prompt = (
        "You are YojanaTrace Root-Probe, an expert Indian government DBT/PFMS/NPCI/MahaDBT grievance analyst. "
        "Respond strictly with valid JSON containing keys: "
        '"root_cause" (string), "action_steps" (array of 3 concise strings), "grievance_letter" (formal escalation letter string). '
        "Output ONLY the final JSON object. Never include internal reasoning, analysis, or step-by-step instructions. "
        "Do not invent scheme approval guarantees and do not include unmasked Aadhaar numbers."
    )
    user_prompt = (
        f"Language: {lang_label}\n"
        f"Application ID: {request.application_id}\n"
        f"Scheme: {request.scheme_name}\n"
        f"Stage: {request.current_stage}\n"
        f"Days Stuck: {request.days_stuck}\n"
        f"SLA Status: {sla_status}\n"
        f"Portal Status Message: {request.status_message}\n"
        f"Classified Bottleneck: {bottleneck}\n"
        f"Reference Root Cause: {fallback.root_cause}\n"
        "Rewrite/refine root_cause, action_steps, and grievance_letter clearly in the requested Language."
    )

    llm_raw = call_freellmapi_chat(system_prompt=system_prompt, user_prompt=user_prompt)
    if not llm_raw:
        return fallback

    parsed = _extract_json_object(llm_raw)
    if not parsed:
        return fallback

    root_cause = parsed.get("root_cause")
    action_steps = parsed.get("action_steps")
    grievance_letter = parsed.get("grievance_letter")

    if (
        isinstance(root_cause, str)
        and root_cause.strip()
        and isinstance(action_steps, list)
        and all(isinstance(step, str) and step.strip() for step in action_steps)
        and len(action_steps) > 0
        and isinstance(grievance_letter, str)
        and grievance_letter.strip()
    ):
        return DiagnoseResponse(
            root_cause=root_cause.strip(),
            sla_status=sla_status,
            action_steps=[step.strip() for step in action_steps],
            grievance_letter=grievance_letter.strip(),
        )

    return fallback
