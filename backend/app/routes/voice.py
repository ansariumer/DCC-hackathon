"""Kisan Sahayak Voice Helpline routes (Twilio TwiML webhooks + Web Speech turn handler)."""

from __future__ import annotations

import json
import re
import time
from collections import defaultdict
from datetime import datetime, timedelta
from typing import Literal
from urllib.parse import parse_qs
from xml.sax.saxutils import escape

from fastapi import APIRouter, Request, Response
from pydantic import BaseModel, Field, field_validator, model_validator

from app.engine.delay_analyzer import (
    DiagnoseRequest,
    call_freellmapi_chat,
    diagnose_delay,
    get_tracked_application,
    list_tracked_applications,
)
from app.engine.rules_engine import (
    EligibilityRequest,
    LanguageType,
    SchemeRecord,
    evaluate_eligibility,
    load_schemes,
)

# base code -> (Twilio/Web Speech BCP-47 tag, display name)
_LANGUAGE_META: dict[str, tuple[str, str]] = {
    "en": ("en-IN", "English"),
    "hi": ("hi-IN", "Hindi"),
    "mr": ("mr-IN", "Marathi"),
}

VoiceIntent = Literal["delay_check", "eligibility", "greeting", "general_qa"]


def _base_language(lang: str | None) -> str:
    """Collapse en/en-IN, hi/hi-IN, and mr/mr-IN to en, hi, or mr."""
    raw = (lang or "en").strip().lower().replace("_", "-")
    base = raw.split("-")[0]
    return base if base in _LANGUAGE_META else "en"


def _normalize_language(lang: str | None) -> tuple[str, str, str]:
    """Return (base_code, bcp47_tag, display_name).

    "hi" and "hi-IN" are Hindi, "mr" and "mr-IN" are Marathi, "en" and "en-IN" are English.
    """
    base = _base_language(lang)
    bcp47, display_name = _LANGUAGE_META[base]
    return base, bcp47, display_name

router = APIRouter(prefix="/api/voice", tags=["voice"])

# Time-to-live for session memory: expire after 30 minutes of inactivity
_SESSION_TTL = timedelta(minutes=30)

# Session memory keyed by session_id: stores last 10 turns + extracted profile facts
_SESSION_MEMORY: dict[str, dict] = defaultdict(lambda: {"turns": [], "profile": {}, "created_at": datetime.utcnow(), "last_accessed": datetime.utcnow()})


def _prune_session_memory():
    """Remove sessions older than TTL to prevent unbounded growth."""
    now = datetime.utcnow()
    expired = [
        sid for sid, data in _SESSION_MEMORY.items()
        if now - data["last_accessed"] > _SESSION_TTL
    ]
    for sid in expired:
        del _SESSION_MEMORY[sid]


def _get_session(session_id: str) -> dict:
    """Retrieve and update last_accessed timestamp for a session."""
    now = datetime.utcnow()
    if session_id not in _SESSION_MEMORY:
        _SESSION_MEMORY[session_id] = {
            "turns": [],
            "profile": {},
            "created_at": now,
            "last_accessed": now,
        }
    _SESSION_MEMORY[session_id]["last_accessed"] = now
    return _SESSION_MEMORY[session_id]


def _trim_history(history: list, max_turns: int = 10) -> list:
    """Keep only the last max_turns entries (each turn = user + assistant = 2 messages)."""
    max_msgs = max_turns * 2
    if len(history) > max_msgs:
        return history[-max_msgs:]
    return history


_STATE_NAMES: dict[str, str] = {
    "maharashtra": "Maharashtra",
    "महाराष्ट्र": "Maharashtra",
    "karnataka": "Karnataka",
    "gujarat": "Gujarat",
    "delhi": "Delhi",
    "punjab": "Punjab",
    "uttar pradesh": "Uttar Pradesh",
    "madhya pradesh": "Madhya Pradesh",
    "rajasthan": "Rajasthan",
    "bihar": "Bihar",
    "tamil nadu": "Tamil Nadu",
}

_GREETING_RE = re.compile(
    # Repeated hellos ("hello hello") and Devanagari transliterations ("हेलो हेलो")
    # are the classic mic-checks farmers do before asking their real question.
    r"^(?:(?:hey+|hi+|hii+|hello+|yo|namaste|namaskar|नमस्ते|नमस्कार|हेलो|हाय|"
    r"good\s+(?:morning|afternoon|evening)|kem\s+cho|kasa\s+kay|kasa\s+ahes)\s+){0,3}"
    r"(?:hey+|hi+|hii+|hello+|yo|namaste|namaskar|नमस्ते|नमस्कार|हेलो|हाय|"
    r"good\s+(?:morning|afternoon|evening)|kem\s+cho|kasa\s+kay|kasa\s+ahes)"
    r"(?:\s+there)?[!.?\s]*$",
    re.IGNORECASE,
)

# Mic checks: callers confirming the line is live before stating their question.
# Trailing variants like "क्या आप सुन सकते हैं?" / "can you hear me?" are accepted
# only as a suffix, and the utterance must be ONLY hellos + a mic-check phrase.
_MIC_CHECK_RE = re.compile(
    r"^(?:(?:hello+|हेलो|hi+|hey+|नमस्ते|नमस्कार)\s+){0,3}"
    r"(?:(?:मेरी\s+|मेरा\s+|माझा\s+|माझी\s+)?आवाज\s+(?:आ\s+रही\s+है|आ\s+रहा\s+है|येतोय\s+का|येत\s+आहे\s+का)"
    r"|(?:can\s+you\s+hear\s+me|do\s+you\s+hear\s+me|am\s+i\s+audible)"
    r"|(?:माझा\s+आवाज\s+येतोय\s+का))"
    r"(?:\s*(?:क्या\s+आप\s+सुन\s+सकते\s+हैं|सुन\s+सकते\s+हैं\s+क्या|can\s+you\s+hear\s+me)[?.!]?)?"
    r"[!.?\s]*$",
    re.IGNORECASE,
)

_SCHEME_QUESTION_RE = re.compile(
    r"criteria|criterion|document|benefit|deadline|how (?:do|to|can)|"
    r"what (?:is|are|about)|tell me|question|about|scheme|"
    r"पात्रता|दस्तावेज|लाभ|अटी|कागदपत्र|योजना",
    re.IGNORECASE,
)

_PERSONAL_ELIGIBILITY_RE = re.compile(
    r"\b(am i eligible|do i qualify|can i (?:get|apply)|which schemes?|what schemes?|"
    r"check my eligibility|eligible for me|schemes? (?:can|do) i)\b|"
    r"मेरी पात्रता|कौन सी योजना|माझी पात्रता|कोणत्या योजना",
    re.IGNORECASE,
)

_EXTRA_SCHEME_ALIASES: dict[str, tuple[str, ...]] = {
    "pm-kisan": (
        "pm kisan",
        "pm-kisan",
        "pmkisan",
        "kisan samman",
        "kisan nidhi",
        "प्रधानमंत्री किसान",
        "पीएम किसान",
        "किसान सम्मान",
    ),
    "namo-shetkari": ("namo shetkari", "namo shetkari mahasanman", "shetkari mahasanman", "नमो शेतकरी"),
    "pm-svanidhi": ("svanidhi", "pm svanidhi", "street vendor", "atma nirbhar nidhi"),
    "pmfby": ("fasal bima", "pmfby", "crop insurance"),
    "eshram-portal": ("e-shram", "eshram", "uan card"),
    "pm-sym": ("shram yogi", "pm-sym", "pm sym"),
    "ignoaps": ("ignoaps", "old age pension", "indira gandhi national old"),
    "shravanbal-pension": ("shravanbal", "श्रावणबाळ"),
    "nsp-central-sector": ("nsp", "central sector", "college scholarship"),
}


def _extract_profile_from_text(transcript: str) -> dict:
    """Return only profile fields the caller actually stated. Never invent defaults."""
    lowered = transcript.lower()
    found: dict = {}

    if re.search(r"\b(students?|college student|chhatra)\b", lowered) or any(
        token in lowered for token in ("विद्यार्थी", "छात्र हूँ", "vidyarthi")
    ):
        found["occupation"] = "student"
    elif re.search(r"\b(vendors?|hawkers?|street vendors?)\b", lowered) or any(
        token in lowered for token in ("रेहड़ी", "पथविक्रेता")
    ):
        found["occupation"] = "vendor"
    elif re.search(r"\b(workers?|labou?rs?|majdoors?)\b", lowered) or any(
        token in lowered for token in ("श्रमिक", "कामगार", "e-shram", "eshram")
    ):
        found["occupation"] = "worker"
    elif re.search(r"\b(seniors?|old age|pensioners?)\b", lowered) or any(
        token in lowered for token in ("वृद्ध", "ज्येष्ठ", "shravanbal", "ignoaps")
    ):
        found["occupation"] = "senior"
    elif re.search(r"\b(farmers?|shetkaris?)\b", lowered) or any(
        token in lowered for token in ("शेतकरी", "मैं किसान", "मी शेतकरी", "i am a farmer")
    ):
        found["occupation"] = "farmer"

    if "obc" in lowered or "ओबीसी" in lowered:
        found["category"] = "OBC"
    elif re.search(r"\bsc\b", lowered) or "scheduled caste" in lowered:
        found["category"] = "SC"
    elif re.search(r"\bst\b", lowered) or "scheduled tribe" in lowered:
        found["category"] = "ST"
    elif re.search(r"\bews\b", lowered):
        found["category"] = "EWS"
    elif "sebc" in lowered:
        found["category"] = "SEBC"

    for needle, label in _STATE_NAMES.items():
        if needle in lowered:
            found["state"] = label
            break

    age_match = re.search(
        r"\b(\d{1,3})\s*(?:years?|yrs?|yr|year old|saal|sal|वर्ष|वर्षे)\b",
        lowered,
    ) or re.search(r"\b(?:age|umr|उम्र|वय)\s*[:\-]?\s*(\d{1,3})\b", lowered)
    if age_match:
        parsed_age = int(age_match.group(1))
        if 1 <= parsed_age <= 120:
            found["age"] = parsed_age

    lakh_match = re.search(r"(\d+(?:\.\d+)?)\s*(?:lakh|lac|लाख)", lowered)
    if lakh_match:
        found["annual_income"] = int(float(lakh_match.group(1)) * 100000)
    else:
        num_match = re.search(r"\b(\d{5,7})\b", lowered)
        if num_match:
            found["annual_income"] = int(num_match.group(1))

    return found


def _scheme_aliases(scheme: SchemeRecord) -> list[str]:
    """Build match phrases for one curated scheme record."""
    aliases = {scheme.id.replace("-", " "), scheme.id.replace("-", "")}
    for acronym in re.findall(r"\(([^)]+)\)", scheme.name):
        cleaned = acronym.lower().strip()
        aliases.add(cleaned)
        aliases.add(re.sub(r"[\s\-]+", "", cleaned))
    bare_name = re.sub(r"\([^)]*\)", "", scheme.name).lower()
    bare_name = re.sub(r"\s+", " ", bare_name).strip()
    if len(bare_name) >= 10:
        aliases.add(bare_name)
    aliases.update(_EXTRA_SCHEME_ALIASES.get(scheme.id, ()))
    return [alias for alias in aliases if len(alias) >= 4]


def _match_schemes(transcript: str) -> list[SchemeRecord]:
    """Score curated schemes mentioned in the caller's words."""
    lowered = transcript.lower()
    compact = re.sub(r"[\s\-]+", "", lowered)
    scored: list[tuple[int, SchemeRecord]] = []
    for scheme in load_schemes():
        score = 0
        for alias in _scheme_aliases(scheme):
            alias_compact = re.sub(r"[\s\-]+", "", alias)
            if alias in lowered or (alias_compact and alias_compact in compact):
                score += 4 + min(len(alias), 24) // 4
        if score:
            scored.append((score, scheme))
    if not scored:
        return []
    scored.sort(key=lambda item: (-item[0], item[1].priority, item[1].id))
    best = scored[0][0]
    return [scheme for score, scheme in scored if score >= max(best - 2, 4)][:2]


def _match_schemes_with_history(transcript: str, history: list[dict]) -> list[SchemeRecord]:
    """Prefer schemes named in this turn, otherwise the most recent user turn."""
    direct = _match_schemes(transcript)
    if direct:
        return direct
    for turn in reversed(history):
        if turn.get("role") == "user":
            earlier = _match_schemes(str(turn.get("text") or ""))
            if earlier:
                return earlier
    return []


def _is_delay_request(lowered: str) -> bool:
    if re.search(r"\b(?:mh|pmk|sva)\d{6,}\b", lowered):
        return True
    return any(
        keyword in lowered
        for keyword in (
            "paisa",
            "paise",
            "nahi aaya",
            "nahi mila",
            "aaya nahi",
            "not received",
            "not credited",
            "didn't get",
            "did not get",
            "ruka",
            "stuck",
            "delay",
            "aala nahi",
            "aaya nahi",
            "nahi aala",
            "failed",
            "fail",
            "pending",
            "ddo",
            "npci",
            "pfms",
            "dbt",
            "installment",
            "kist",
            "status",
            "track",
            "अटका",
            "रुका",
            "पैसे",
            "किश्त",
            "प्रलंबित",
            "थांबले",
            "हप्ता",
            "आले नाही",
        )
    )


def _is_scheme_question(lowered: str, schemes: list[SchemeRecord]) -> bool:
    """True when the caller asks about a scheme's rules rather than their own eligibility."""
    if not schemes:
        return False
    if re.search(r"eligibility criteria|criteria for|documents? (?:for|required)|benefits? of", lowered):
        return True
    if _PERSONAL_ELIGIBILITY_RE.search(lowered) and "criteria" not in lowered and "document" not in lowered:
        return False
    return _SCHEME_QUESTION_RE.search(lowered) is not None


def _is_personal_eligibility(transcript: str) -> bool:
    """True when the caller wants a personal scheme match or states a profile."""
    lowered = transcript.lower()
    if _match_schemes(transcript) and re.search(
        r"eligibility criteria|criteria for|question on|question about|what are the",
        lowered,
    ):
        return False
    if _PERSONAL_ELIGIBILITY_RE.search(lowered):
        return True
    extracted = _extract_profile_from_text(transcript)
    self_intro = bool(
        re.search(r"\b(i am|i'm|main hoon|मेरा|मेरी|मैं|मी आहे|मी)\b", lowered)
    )
    profile_fields = {"occupation", "annual_income", "age"} & set(extracted)
    return self_intro and bool(profile_fields)


def _detect_intent(transcript: str, history: list[dict] | None = None) -> VoiceIntent:
    """Route greetings, payment delays, scheme Q&A, and personal eligibility separately."""
    lowered = transcript.lower().strip()
    history = history or []

    if _GREETING_RE.match(lowered) or _MIC_CHECK_RE.match(lowered):
        return "greeting"
    if _is_delay_request(lowered):
        return "delay_check"

    schemes = _match_schemes_with_history(transcript, history)
    if _is_scheme_question(lowered, schemes):
        return "general_qa"
    if _is_personal_eligibility(transcript):
        return "eligibility"
    return "general_qa"


def _extract_application_id(transcript: str) -> str | None:
    """Extract application ID like MH20269941 from transcript."""
    id_match = re.search(r"\b([a-z]{2,4}\d{6,})\b", transcript.lower())
    if id_match:
        return id_match.group(1).upper()
    return None


def _build_profile_summary(profile: dict) -> str:
    """Build a human-readable profile summary from extracted fields."""
    parts = []
    if profile.get("age"):
        parts.append(f"age {profile['age']}")
    if profile.get("state"):
        parts.append(f"from {profile['state']}")
    if profile.get("annual_income"):
        parts.append(f"income ₹{profile['annual_income']:,}")
    if profile.get("category") and profile["category"] != "General":
        parts.append(f"category {profile['category']}")
    if profile.get("occupation") and profile["occupation"] != "farmer":
        parts.append(f"occupation {profile['occupation']}")
    return ", ".join(parts) if parts else ""


def _history_snippet(session_history: list[dict], limit: int = 8) -> str:
    """Format recent turns for the FreeLLMAPI prompt."""
    if not session_history:
        return "None"
    lines: list[str] = []
    for message in session_history[-limit:]:
        role = message.get("role") or "user"
        text = " ".join(str(message.get("text") or "").split())
        if text:
            lines.append(f"{role}: {text[:400]}")
    return "\n".join(lines) if lines else "None"


def _clean_spoken_reply(raw: str) -> str:
    return " ".join(raw.replace("*", "").replace("#", "").splitlines()).strip()


def _maybe_polish_voice_reply(
    transcript: str,
    deterministic_facts: str,
    lang: str,
    session_history: list[dict],
) -> tuple[str, bool]:
    """Polish a short spoken reply via FreeLLMAPI. Second value is True when the gateway wrote it."""
    base, _bcp47, lang_name = _normalize_language(lang)
    system_prompt = (
        "You are Kisan Sahayak, a warm voice helpline assistant for Indian welfare schemes. "
        f"Reply only in {lang_name}. Use 2 or 3 short spoken sentences "
        "(no markdown, no bullet points, no emojis). "
        "Output ONLY the final spoken reply for the caller. Never include internal reasoning, analysis, or step-by-step instructions. "
        "Strictly stick to the verified facts provided. "
        "Do not promise that an application will be approved."
    )
    user_prompt = (
        f"Language: {lang_name} ({base})\n"
        f"Conversation:\n{_history_snippet(session_history)}\n"
        f"Caller said: {transcript}\n"
        f"Verified facts: {deterministic_facts}\n"
        f"Respond only in {lang_name} for voice playback:"
    )
    llm_reply = call_freellmapi_chat(system_prompt=system_prompt, user_prompt=user_prompt, max_tokens=220)
    if llm_reply:
        cleaned = _clean_spoken_reply(llm_reply)
        if cleaned:
            return cleaned, True
    return deterministic_facts, False


# ---------------------------------------------------------------------------
# Intent-specific handlers
# ---------------------------------------------------------------------------

def _match_tracked_application(transcript: str):
    """Match a demo/tracked application from transcript ID or scheme keywords."""
    lowered = transcript.lower()
    apps = list_tracked_applications()

    id_match = re.search(r"\b([a-z]{2,4}\d{6,})\b", lowered)
    if id_match:
        found = get_tracked_application(id_match.group(1).upper())
        if found is not None:
            return found

    if any(k in lowered for k in ("kisan", "किसान", "npci", "installment", "kist", "हप्ता")):
        for app in apps:
            if "kisan" in app.scheme_id:
                return app
    if any(k in lowered for k in ("mahadbt", "scholarship", "ddo", "student", "शिष्यवृत्ती", "छात्रवृत्ति")):
        for app in apps:
            if "mahadbt" in app.scheme_id:
                return app
    if any(k in lowered for k in ("svanidhi", "vendor", "pfms")):
        for app in apps:
            if "svanidhi" in app.scheme_id:
                return app

    return apps[1] if len(apps) > 1 else (apps[0] if apps else None)


def _apply_spoken_reply(
    result: dict,
    transcript: str,
    deterministic_reply: str,
    lang: str,
    session_history: list[dict],
) -> None:
    """Store a spoken reply and mark ai_powered only when FreeLLMAPI produced it."""
    reply, ai_powered = _maybe_polish_voice_reply(
        transcript=transcript,
        deterministic_facts=deterministic_reply,
        lang=lang,
        session_history=session_history,
    )
    result["reply_text"] = reply
    result["ai_powered"] = ai_powered


def _handle_delay_turn(
    transcript: str,
    lang: str,
    session_profile: dict | None = None,
    session_history: list[dict] | None = None,
) -> dict:
    """Handle a delay-check intent with full context awareness."""
    base = _base_language(lang)
    history = session_history or []
    matched_app = _match_tracked_application(transcript)
    application_id = _extract_application_id(transcript)

    result: dict = {
        "reply_text": "",
        "detected_intent": "delay_check",
        "suggested_action": "",
        "language": base,
        "session_id": "",
        "ai_powered": False,
        "matched_schemes": [],
        "next_step": "",
    }

    if matched_app is not None:
        stage = matched_app.current_stage
        if stage not in {"submitted", "institute", "ddo", "pfms_npci", "failed"}:
            stage = "failed"
        diag = diagnose_delay(
            DiagnoseRequest(
                application_id=matched_app.application_id,
                scheme_name=matched_app.scheme_name,
                current_stage=stage,  # type: ignore[arg-type]
                days_stuck=matched_app.days_stuck,
                status_message=matched_app.status_message,
                language=base,  # type: ignore[arg-type]
            ),
            allow_llm=False,
        )
        first_step = diag.action_steps[0] if diag.action_steps else ""
        deterministic_reply = f"{diag.root_cause} {first_step}".strip()
        _apply_spoken_reply(result, transcript, deterministic_reply, base, history)
        result["suggested_action"] = f"Run Root-Probe diagnosis for {matched_app.application_id} ({diag.sla_status})"
        result["matched_schemes"] = [matched_app.scheme_name]
        result["next_step"] = f"Apply the above steps for {matched_app.scheme_name} within 48 hours"
    elif application_id:
        # Look up specific application by ID
        app = get_tracked_application(application_id)
        if app is not None:
            stage = app.current_stage
            if stage not in {"submitted", "institute", "ddo", "pfms_npci", "failed"}:
                stage = "failed"
            diag = diagnose_delay(
                DiagnoseRequest(
                    application_id=app.application_id,
                    scheme_name=app.scheme_name,
                    current_stage=stage,  # type: ignore[arg-type]
                    days_stuck=app.days_stuck,
                    status_message=app.status_message,
                    language=base,  # type: ignore[arg-type]
                ),
                allow_llm=False,
            )
            first_step = diag.action_steps[0] if diag.action_steps else ""
            deterministic_reply = f"{diag.root_cause} {first_step}".strip()
            _apply_spoken_reply(result, transcript, deterministic_reply, base, history)
            result["suggested_action"] = f"Run Root-Probe diagnosis for {app.application_id} ({diag.sla_status})"
            result["matched_schemes"] = [app.scheme_name]
            result["next_step"] = f"Apply the above steps for {app.scheme_name} within 48 hours"
        else:
            # Application not found in tracker - give general guidance
            deterministic_reply = (
                "Your DBT payment may be delayed due to inactive NPCI Aadhaar seeding or DDO scrutiny. "
                "Please verify Aadhaar-bank seeding at your branch and check your portal stage."
            )
            result["reply_text"] = deterministic_reply
            result["suggested_action"] = "Open Root-Probe Delay Tracker to diagnose status and generate grievance letter"
    else:
        # No specific application matched - deterministic fallback
        if base == "hi":
            deterministic_reply = (
                "आपका डीबीटी भुगतान NPCI आधार मैपिंग या DDO सत्यापन के कारण अटका हो सकता है। "
                "कृपया अपनी बैंक शाखा में आधार सीडिंग जांचें और पोर्टल पर आवेदन स्थिति देखें।"
            )
        elif base == "mr":
            deterministic_reply = (
                "तुमचे डीबीटी पेमेंट NPCI आधार सीडिंग किंवा DDO तपासणीमुळे अडकले असू शकते. "
                "कृपया बँक शाखेत आधार-बँक लिंक तपासा आणि पोर्टलवर अर्जाची स्थिती पहा."
            )
        else:
            deterministic_reply = (
                "Your DBT payment may be delayed due to inactive NPCI Aadhaar seeding or DDO scrutiny. "
                "Please verify Aadhaar-bank seeding at your branch and check your portal stage."
            )

        _apply_spoken_reply(result, transcript, deterministic_reply, base, history)
        result["suggested_action"] = "Open Root-Probe Delay Tracker to diagnose status and generate grievance letter"

    return result


def _handle_eligibility_turn(
    transcript: str,
    lang: LanguageType,
    session_profile: dict | None,
    session_history: list[dict[str, str]],
) -> dict:
    """Handle an eligibility intent with context-aware rules engine and optional LLM polish."""
    base_lang, _bcp47, _lang_name = _normalize_language(lang)
    result: dict = {
        "reply_text": "",
        "detected_intent": "eligibility",
        "suggested_action": "",
        "language": lang,
        "session_id": "",
        "ai_powered": False,
        "matched_schemes": [],
        "next_step": "",
    }

    # Use rules engine for deterministic evaluation (profile from session or extract from transcript)
    if session_profile:
        profile = session_profile
    else:
        profile = _extract_profile_from_text(transcript)
    profile["language"] = lang

    # Update session profile with extracted data
    if session_profile:
        for key in ["age", "state", "annual_income", "category", "occupation"]:
            if key in profile:
                session_profile[key] = profile[key]

    try:
        eligibility_result = evaluate_eligibility(EligibilityRequest(**profile))
    except Exception:
        # Fallback if rules engine fails
        eligibility_result = type('obj', (object,), {
            'eligible': [],
            'near_miss': [],
            'deduplicated_documents': []
        })()

    top_schemes = eligibility_result.eligible[:3]
    names = ", ".join(s.name for s in top_schemes) if top_schemes else ""

    if top_schemes:
        if base_lang == "hi":
            deterministic_reply = (
                f"आपकी जानकारी के अनुसार आप {len(eligibility_result.eligible)} योजनाओं के लिए संभावित रूप से पात्र हैं, "
                f"जैसे {names}। अंतिम स्वीकृति संबंधित विभाग द्वारा की जाएगी।"
            )
        elif base_lang == "mr":
            deterministic_reply = (
                f"तुमच्या माहितीनुसार तुम्ही {len(eligibility_result.eligible)} योजनांसाठी प्राथमिकदृष्ट्या पात्र आहात, "
                f"जसे की {names}. अंतिम मंजुरी संबंधित विभागाकडून दिली जाईल."
            )
        else:
            deterministic_reply = (
                f"Based on your details, you are indicatively eligible for {len(eligibility_result.eligible)} scheme(s), "
                f"including {names}. Final approval rests with the sanctioning authority."
            )

        # Pass session_history to LLM polisher for context-aware replies
        _apply_spoken_reply(result, transcript, deterministic_reply, lang, session_history)
        result["suggested_action"] = f"Review {len(eligibility_result.eligible)} eligible scheme(s) and {len(eligibility_result.deduplicated_documents)} required documents"
        result["matched_schemes"] = [s.name for s in top_schemes]
        result["next_step"] = "Gather required documents and submit via the Eligibility Wizard"
    else:
        if base_lang == "hi":
            deterministic_reply = (
                "दी गई जानकारी के आधार पर अभी कोई सीधी पात्र योजना नहीं मिली। "
                "कृपया अपनी आय, श्रेणी या राज्य की जानकारी दोबारा जांचें।"
            )
        elif base_lang == "mr":
            deterministic_reply = (
                "दिलेल्या माहितीनुसार सध्या थेट पात्र योजना आढळली नाही. "
                "कृपया उत्पन्न, प्रवर्ग किंवा राज्याची माहिती पुन्हा तपासा."
            )
        else:
            deterministic_reply = (
                "No direct scheme match was found for those details. "
                "Please verify your annual income, category, or state on the Eligibility Wizard."
            )

        # Pass session_history to LLM polisher for context-aware replies
        _apply_spoken_reply(result, transcript, deterministic_reply, lang, session_history)
        result["suggested_action"] = "Check near-miss schemes in the Eligibility Wizard"

    return result


def _handle_general_qa(
    transcript: str,
    lang: LanguageType,
    session_profile: dict | None,
    session_history: list[dict[str, str]],
) -> dict:
    """Handle general Q&A about schemes via FreeLLMAPI with scheme context."""
    # Extract scheme name from transcript for context
    lowered = transcript.lower()
    scheme_name = None
    for kw in ["pm kisan", "pm-kisan", "pmkisan", "mahadbt", "navascholar", "navinya", "kisan", "scheme"]:
        if kw in lowered:
            # Try to extract a more specific scheme name
            if kw in ["pm kisan", "pm-kisan", "pmkisan"]:
                scheme_name = "PM Kisan Samman Nidhi"
            elif kw in ["mahadbt", "महाdbt"]:
                scheme_name = "Maharashtra Post-Matric Scholarship"
            elif kw in ["navascholar", "नवास्चोलर"]:
                scheme_name = "Navas Scholar Scheme"
            elif kw in ["navinya", "नवीना"]:
                scheme_name = "Navinya Scheme"
            elif kw == "kisan":
                scheme_name = "Farmer Welfare Scheme"
            elif kw == "scheme":
                # Generic - let FreeLLMAPI determine from context
                scheme_name = None
            break

    # Build deterministic facts from rules engine for grounding
    if session_profile:
        profile = session_profile
    else:
        profile = _extract_profile_from_text(transcript)

    eligibility_result = None
    try:
        from app.engine.rules_engine import evaluate_eligibility, EligibilityRequest
        eligibility_result = evaluate_eligibility(EligibilityRequest(**profile))
        deterministic_facts = f"Based on your profile ({len(eligibility_result.eligible)} eligible schemes, {len(eligibility_result.deduplicated_documents)} required documents), "
    except Exception:
        deterministic_facts = ""

    # Build the LLM prompt with scheme context and deterministic grounding.
    # Normalize en/en-IN, hi/hi-IN, mr/mr-IN so the reply language always
    # matches the language the caller actually selected in the UI.
    base_lang, _bcp47, lang_name = _normalize_language(lang)

    # Localized fallback strings + disclaimer, used whenever the LLM is
    # unavailable so en/hi/mr callers never hear another language's text.
    localized = {
        "en": {
            "unavailable": "I'm sorry, I couldn't retrieve scheme information at this time. Please try again later.",
            "eligible": "You can get information about schemes like {names}. Final approval rests with the sanctioning authority.",
            "no_info": "I don't have specific scheme information for your profile at this time. Please use the Eligibility Wizard to check your eligibility.",
            "disclaimer": " Final approval rests with the sanctioning authority.",
        },
        "hi": {
            "unavailable": "माफ़ कीजिए, अभी योजना की जानकारी नहीं मिल पाई है। कृपया थोड़ी देर बाद फिर प्रयास करें।",
            "eligible": "आप {names} जैसी योजनाओं के बारे में जानकारी प्राप्त कर सकते हैं। अंतिम स्वीकृति संबंधित विभाग द्वारा की जाएगी।",
            "no_info": "इस समय आपकी प्रोफ़ाइल के लिए कोई विशिष्ट योजना जानकारी उपलब्ध नहीं है। कृपया पात्रता जांचने के लिए Eligibility Wizard का उपयोग करें।",
            "disclaimer": " अंतिम स्वीकृति संबंधित विभाग द्वारा की जाएगी।",
        },
        "mr": {
            "unavailable": "माफ करा, सध्या योजना माहिती मिळू शकली नाही. कृपया थोड्या वेळाने पुन्हा प्रयत्न करा.",
            "eligible": "तुम्ही {names} सारख्या योजनांची माहिती मिळवू शकता. अंतिम मंजुरी संबंधित विभागाकडून दिली जाईल.",
            "no_info": "सध्या तुमच्या प्रोफाइलसाठी विशिष्ट योजना माहिती उपलब्ध नाही. कृपया पात्रता तपासण्यासाठी Eligibility Wizard वापरा.",
            "disclaimer": " अंतिम मंजुरी संबंधित विभागाकडून दिली जाईल.",
        },
    }
    texts = localized[base_lang]

    # Create scheme context string
    scheme_context = f"Scheme: {scheme_name}. " if scheme_name else ""

    system_prompt = (
        "You are Kisan Sahayak, an informed welfare schemes assistant. "
        "Answer the user's question about Indian government welfare schemes using both the verified scheme data "
        "and your general knowledge. Always cite official .gov.in sources with verification dates when possible. "
        f"Reply STRICTLY in {lang_name} only — the same language the caller selected. "
        "Output ONLY the final spoken reply for the caller. Never include internal reasoning, analysis, or step-by-step instructions. "
        "Include an indicative-eligibility disclaimer: 'Final approval rests with the sanctioning authority.' "
        "Do NOT make up specific amounts, dates, or eligibility thresholds not found in the provided data."
    )
    # Scheme context string for the user prompt
    scheme_context_str = f"{scheme_context} " if scheme_context else ""

    user_prompt = (
        f"Reply language: {lang_name} ({_bcp47}) — strictly in this language only.\n"
        f"{scheme_context_str}User Question: {transcript}\n"
        f"Grounding Facts: {deterministic_facts}\n"
        "Provide a helpful answer about the scheme's eligibility criteria, benefits, or documents required. "
        f"Reply in 2-3 short spoken sentences in {lang_name} only."
    )
    llm_reply = call_freellmapi_chat(system_prompt=system_prompt, user_prompt=user_prompt, max_tokens=250)

    result: dict = {
        "reply_text": llm_reply if llm_reply else texts["unavailable"],
        "detected_intent": "general_qa",
        "suggested_action": "Ask about another scheme or check your eligibility",
        "language": lang,
        "session_id": "",
        "ai_powered": bool(llm_reply),
        "matched_schemes": [scheme_name] if scheme_name else [],
        "next_step": "Ask about another scheme or use the Eligibility Wizard",
    }

    # Post-process the reply if we got one
    if llm_reply:
        result["reply_text"] = _clean_spoken_reply(llm_reply)
        cleaned_lower = result["reply_text"].lower()
        # Ensure the indicative-eligibility disclaimer is present in any language.
        disclaimer_markers = (
            "approval rests", "sanctioning authority", "अंतिम स्वीकृति", "अंतिम मंजुरी",
        )
        if not any(marker in cleaned_lower for marker in disclaimer_markers):
            result["reply_text"] += texts["disclaimer"]
    else:
        # Fallback to deterministic info, fully localized to the selected language.
        if eligibility_result and eligibility_result.eligible:
            names = ", ".join(s.name for s in eligibility_result.eligible[:3])
            result["reply_text"] = f"{deterministic_facts}{texts['eligible'].format(names=names)}"
        else:
            result["reply_text"] = texts["no_info"]

    return result


def _handle_greeting(lang: LanguageType) -> dict:
    """Handle greeting intent with warm welcome message."""
    base_lang, _bcp47, _lang_name = _normalize_language(lang)
    result: dict = {
        "reply_text": "",
        "detected_intent": "greeting",
        "suggested_action": "",
        "language": lang,
        "session_id": "",
        "ai_powered": False,
        "matched_schemes": [],
        "next_step": "",
    }

    if base_lang == "hi":
        result["reply_text"] = "नमस्ते! मैं किसान सहायक हूँ, आपके लिए भारतीय welfare योजनाओं की मददगार। क्या आप अपनी पात्रता जांचना चाहते हैं या कोई डीबीटी भुगतान की समस्या बताना चाहते हैं?"
    elif base_lang == "mr":
        result["reply_text"] = "नमस्कार! मी किसान सहायक आहे, भारतीय कल्याण योजनांसाठी तुम्ही मदत करू शकतो. तुम्ही पात्रता परीक्षण करायचा किंवा केवळ डीबीटी भुगतानाची समस्या बता तसाच का?"
    else:
        result["reply_text"] = "Namaste! I'm Kisan Sahayak, your assistant for Indian welfare schemes. Would you like to check your eligibility or tell me about any DBT payment issue?"

    result["suggested_action"] = "Start eligibility check or delay diagnosis"
    return result


# ---------------------------------------------------------------------------
# Core processing
# ---------------------------------------------------------------------------

def process_voice_turn(payload: VoiceTurnRequest) -> VoiceTurnResponse:
    """Process a conversational voice turn with multi-turn context and intent-aware routing."""
    # Prune expired sessions periodically
    _prune_session_memory()

    # Get/update session
    session = _get_session(payload.session_id)
    session_id = payload.session_id

    # Normalize language using local mapping
    _, lang_code, _ = _normalize_language(payload.language)

    # Detect intent
    intent = _detect_intent(payload.transcript)

    # Extract profile/profile facts from transcript for session memory
    profile_facts = _extract_profile_from_text(payload.transcript)

    # Update session profile merging new facts
    for key, value in profile_facts.items():
        if key not in session["profile"] or key in {"age", "annual_income"}:
            session["profile"][key] = value

    # Update session history - add user message
    session["turns"].append({"role": "user", "text": payload.transcript, "intent": intent, "timestamp": time.time()})
    session["turns"] = _trim_history(session["turns"], max_turns=10)

    # Build base response
    response_dict: dict = {
        "reply_text": "",
        "detected_intent": intent,
        "suggested_action": "",
        "language": lang_code,
        "session_id": session_id,
        "ai_powered": False,
        "matched_schemes": [],
        "next_step": "",
    }

    # Route based on intent (handlers use base language codes for logic;
    # the response language is restored to the BCP-47 code below)
    base_lang = lang_code.split("-")[0]
    if intent == "greeting":
        greeting_result = _handle_greeting(base_lang)
        response_dict.update(greeting_result)
    elif intent == "delay_check":
        delay_result = _handle_delay_turn(payload.transcript, base_lang, session["profile"])
        response_dict.update(delay_result)
    elif intent == "eligibility":
        elig_result = _handle_eligibility_turn(payload.transcript, base_lang, session["profile"], session["turns"])
        response_dict.update(elig_result)
    elif intent == "general_qa":
        # Route to FreeLLMAPI for scheme-specific Q&A
        general_qa_result = _handle_general_qa(payload.transcript, base_lang, session["profile"], session["turns"])
        response_dict.update(general_qa_result)
    else:
        # Default to eligibility handling
        elig_result = _handle_eligibility_turn(payload.transcript, base_lang, session["profile"], session["turns"])
        response_dict.update(elig_result)

    # Restore the BCP-47 language code (e.g., "hi-IN") in the response
    response_dict["language"] = lang_code

    # Add assistant message to history
    session["turns"].append({"role": "assistant", "text": response_dict["reply_text"]})
    session["turns"] = _trim_history(session["turns"], max_turns=10)

    # Convert dict to VoiceTurnResponse
    response = VoiceTurnResponse(
        reply_text=response_dict["reply_text"],
        detected_intent=response_dict["detected_intent"],
        suggested_action=response_dict["suggested_action"],
        language=response_dict["language"],
        session_id=response_dict["session_id"],
        ai_powered=response_dict["ai_powered"],
        matched_schemes=response_dict["matched_schemes"],
        next_step=response_dict["next_step"],
    )

    # Store assistant reply in session history for next turn
    session["last_assistant_reply"] = response.reply_text

    return response


# ---------------------------------------------------------------------------
# Twilio webhooks
# ---------------------------------------------------------------------------

def _build_twiml_gather(prompt_text: str, language_bcp47: str = "hi-IN") -> str:
    safe_prompt = escape(prompt_text)
    safe_lang = escape(language_bcp47)
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        "<Response>\n"
        f'  <Gather input="speech" language="{safe_lang}" speechTimeout="auto" action="/api/voice/respond" method="POST">\n'
        f'    <Say language="{safe_lang}">{safe_prompt}</Say>\n'
        "  </Gather>\n"
        f'  <Say language="{safe_lang}">हमें आपकी आवाज़ नहीं मिली। कृपया दोबारा कॉल करें।</Say>\n'
        "</Response>\n"
    )


async def _parse_twilio_form(request: Request) -> dict[str, str]:
    raw_body = (await request.body()).decode("utf-8", errors="ignore")
    if not raw_body:
        return {}
    parsed = parse_qs(raw_body, keep_blank_values=True)
    return {k: v[0] if v else "" for k, v in parsed.items()}

# ---------------------------------------------------------------------------
# Models (expanded)
# ---------------------------------------------------------------------------

class VoiceTurnResponse(BaseModel):
    """Output contract for POST /api/voice/turn - enriched with multi-turn context."""

    reply_text: str
    detected_intent: Literal["delay_check", "eligibility", "greeting", "general_qa"]
    suggested_action: str
    language: LanguageType = "hi-IN"
    session_id: str = "web-session"
    ai_powered: bool = False
    matched_schemes: list[str] = Field(default_factory=list)
    next_step: str = ""


class VoiceTurnRequest(BaseModel):
    """Input contract for POST /api/voice/turn (accepts transcript or message)."""

    session_id: str = Field(default="web-session", min_length=1)
    transcript: str = Field(..., min_length=1)
    language: str = "hi-IN"

    @model_validator(mode="before")
    @classmethod
    def coerce_message_to_transcript(cls, data):
        if isinstance(data, dict):
            updated = dict(data)
            if not updated.get("transcript") and updated.get("message"):
                updated["transcript"] = updated["message"]
            if not updated.get("session_id"):
                updated["session_id"] = "web-session"
            return updated
        return data

    @field_validator("session_id", "transcript", "language", mode="before")
    @classmethod
    def strip_text(cls, value: str) -> str:
        return value.strip() if isinstance(value, str) else value

@router.post("/turn", response_model=VoiceTurnResponse)
async def voice_turn_endpoint(payload: VoiceTurnRequest) -> VoiceTurnResponse:
    return process_voice_turn(payload)

@router.post("/incoming")
async def twilio_incoming_call(request: Request) -> Response:
    """Twilio Voice webhook answering incoming calls with Hindi Gather TwiML."""
    form_data = await _parse_twilio_form(request)
    speech_result = form_data.get("SpeechResult", "").strip()
    call_sid = form_data.get("CallSid", "twilio-default").strip() or "twilio-default"

    if speech_result:
        turn_resp = process_voice_turn(
            VoiceTurnRequest(
                session_id=call_sid,
                transcript=speech_result,
                language="hi-IN",
            )
        )
        twiml = _build_twiml_gather(turn_resp.reply_text, "hi-IN")
        return Response(content=twiml, media_type="application/xml")

    greeting = (
        "नमस्ते, किसान सहायक हेल्पलाइन योजना-ट्रेस में आपका स्वागत है। "
        "कृपया अपनी योजना पात्रता या रुके हुए डीबीटी भुगतान की समस्या बताएं।"
    )
    twiml = _build_twiml_gather(greeting, "hi-IN")
    return Response(content=twiml, media_type="application/xml")


@router.post("/respond")
async def twilio_speech_respond(request: Request) -> Response:
    """Twilio Gather action webhook handling transcribed farmer speech."""
    form_data = await _parse_twilio_form(request)
    speech_result = form_data.get("SpeechResult", "").strip()
    call_sid = form_data.get("CallSid", "twilio-default").strip() or "twilio-default"
    language = form_data.get("Language", "hi-IN").strip() or "hi-IN"
    _, bcp47, _ = _normalize_language(language)

    if not speech_result:
        retry_msg = "माफ़ कीजिए, आपकी बात स्पष्ट सुनाई नहीं दी। कृपया अपना प्रश्न दोबारा बोलें।"
        return Response(content=_build_twiml_gather(retry_msg, bcp47), media_type="application/xml")

    turn_resp = process_voice_turn(
        VoiceTurnRequest(
            session_id=call_sid,
            transcript=speech_result,
            language=bcp47,
        )
    )
    twiml = _build_twiml_gather(turn_resp.reply_text, bcp47)
    return Response(content=twiml, media_type="application/xml")


# ---------------------------------------------------------------------------
# New: Voice Call Mode endpoint (POST /api/voice/call-mode)
# ---------------------------------------------------------------------------

@router.post("/call-mode")
async def voice_call_mode(request: Request) -> Response:
    """Toggle Voice Call Mode: simulate incoming call with hands-free auto-listen + TTS playback.

    This endpoint initiates a simulated incoming call flow:
    - Returns TwiML with <Gather input="speech"> for hands-free listening
    - Auto-plays a TTS prompt asking the user about their issue
    - Designed for in-app voice call mode demos
    """
    form_data = await _parse_twilio_form(request)
    call_sid = form_data.get("call_sid", "demo-call").strip() or "demo-call"
    language = form_data.get("language", "hi-IN").strip() or "hi-IN"
    _, bcp47, _ = _normalize_language(language)

    # Warm greeting in the selected language
    greetings = {
        "hi": "नमस्ते! आप किसान सहायक हेल्पलाइन से जुड़े हैं। कृपया बताएं कि आपको अपनी योजना पात्रता या रुका हुआ भुगतान कैसा लग रहा है?",
        "mr": "नमस्कार! तुम्ही किसान साहाय्यक हेल्पलाइनाखून जोडले आहे. कृपया बतावा तुम्ही तुम्ही योजना पात्रता किंवा रुका हुआ भुगतान बदलत काल्यामुळे खालीलायचे आइडिया का?",
        "en": "Hello! You're connected to the Kisan Sahayak helpline. Please tell us about your scheme eligibility or delayed payment issue?",
    }

    greeting = greetings.get(language, greetings["hi"])

    # Build TwiML with Gather for hands-free speech input
    safe_lang = escape(bcp47)
    safe_prompt = escape(greeting)

    twiml = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        "<Response>\n"
        f'  <Gather input="speech" language="{safe_lang}" speechTimeout="5s" action="/api/voice/call-response" method="POST" timeout="10">\n'
        f'    <Say language="{safe_lang}">{safe_prompt}</Say>\n'
        "  </Gather>\n"
        f'  <Say language="{safe_lang}">हमें आपकी आवाज़ नहीं मिली। कृपया दोबारा प्रयास करें।</Say>\n'
        "</Response>\n"
    )

    return Response(content=twiml, media_type="application/xml")


@router.post("/call-response")
async def voice_call_response(request: Request) -> Response:
    """Handle the call-mode Gather response with speech input."""
    form_data = await _parse_twilio_form(request)
    speech_result = form_data.get("SpeechResult", "").strip()
    call_sid = form_data.get("CallSid", "demo-call").strip() or "demo-call"
    language = form_data.get("Language", "hi-IN").strip() or "hi-IN"
    _, bcp47, _ = _normalize_language(language)

    if not speech_result:
        retry_msg = "माफ़ कीजिए, आपकी बात स्पष्ट सुनाई नहीं दी। कृपया अपना प्रश्न दोबारा बोलें।"
        twiml = (
            '<?xml version="1.0" encoding="UTF-8"?>\n'
            "<Response>\n"
            f'  <Gather input="speech" language="{bcp47}" speechTimeout="5s" action="/api/voice/call-response" method="POST" timeout="10">\n'
            f'    <Say language="{bcp47}">{retry_msg}</Say>\n'
            "  </Gather>\n"
            f'  <Say language="{bcp47}">हमें आपकी आवाज़ नहीं मिली। कृपया दोबारा कॉल करें।</Say>\n'
            "</Response>\n"
        )
        return Response(content=twiml, media_type="application/xml")

    # Process the speech result as a normal voice turn
    turn_resp = process_voice_turn(
        VoiceTurnRequest(
            session_id=call_sid,
            transcript=speech_result,
            language=bcp47,
        )
    )

    # Build TwiML response with the reply
    safe_lang = escape(bcp47)
    safe_reply = escape(turn_resp.reply_text)

    twiml = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        "<Response>\n"
        f'  <Gather input="speech" language="{safe_lang}" speechTimeout="5s" action="/api/voice/call-response" method="POST" timeout="10">\n'
        f'    <Say language="{safe_lang}">{safe_reply}</Say>\n'
        "  </Gather>\n"
        f'  <Say language="{safe_lang}">अगर और मदद चाहिए, तो कृपया दोबारा पूछें।</Say>\n'
        "</Response>\n"
    )

    return Response(content=twiml, media_type="application/xml")


# ---------------------------------------------------------------------------
# New: Session reset endpoint
# ---------------------------------------------------------------------------

@router.post("/reset")
async def voice_session_reset(request: Request) -> Response:
    """Reset the conversation session, clearing frontend messages and backend session_id."""
    form_data = await _parse_twilio_form(request)
    session_id = form_data.get("session_id", "").strip()

    # Clear the session memory
    if session_id and session_id in _SESSION_MEMORY:
        del _SESSION_MEMORY[session_id]

    return Response(content=json.dumps({"status": "session_reset", "session_cleared": session_id}),
                    media_type="application/json")


