"""Kisan Sahayak Voice Helpline routes (Twilio TwiML webhooks + Web Speech turn handler)."""

from __future__ import annotations

import re
from collections import defaultdict
from typing import Literal
from urllib.parse import parse_qs
from xml.sax.saxutils import escape

from fastapi import APIRouter, Request, Response
from pydantic import BaseModel, Field, field_validator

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
    OccupationType,
    evaluate_eligibility,
)

router = APIRouter(prefix="/api/voice", tags=["voice"])

# Lightweight in-memory conversation store keyed by session_id / CallSid.
_SESSION_MEMORY: dict[str, list[dict[str, str]]] = defaultdict(list)

_DELAY_KEYWORDS = (
    "paisa",
    "paise",
    "nahi aaya",
    "nahi mila",
    "ruka",
    "stuck",
    "delay",
    "failed",
    "fail",
    "pending",
    "ddo",
    "npci",
    "pfms",
    "dbt",
    "aadhaar",
    "seed",
    "installment",
    "kist",
    "status",
    "track",
    "adakla",
    "thambala",
    "अटका",
    "रुका",
    "पैसे",
    "किश्त",
    "प्रलंबित",
    "थांबले",
    "हप्ता",
)


class VoiceTurnRequest(BaseModel):
    """Input contract for POST /api/voice/turn."""

    session_id: str = Field(..., min_length=1)
    transcript: str = Field(..., min_length=1)
    language: str = "hi-IN"

    @field_validator("session_id", "transcript", "language", mode="before")
    @classmethod
    def strip_text(cls, value: str) -> str:
        return value.strip() if isinstance(value, str) else value


class VoiceTurnResponse(BaseModel):
    """Output contract for POST /api/voice/turn."""

    reply_text: str
    detected_intent: Literal["delay_check", "eligibility"]
    suggested_action: str


def _normalize_language(raw_lang: str) -> tuple[LanguageType, str]:
    """Map locale tags (hi-IN, mr-IN, en-IN) to (short_code, tts_bcp47)."""
    lowered = raw_lang.strip().lower()
    if lowered.startswith("mr"):
        return "mr", "mr-IN"
    if lowered.startswith("en"):
        return "en", "en-IN"
    return "hi", "hi-IN"


def _detect_intent(transcript: str) -> Literal["delay_check", "eligibility"]:
    lowered = transcript.lower()
    if re.search(r"\b(?:mh|pmk|sva)\d{6,}\b", lowered):
        return "delay_check"
    if any(keyword in lowered for keyword in _DELAY_KEYWORDS):
        return "delay_check"
    return "eligibility"


def _extract_profile_from_transcript(transcript: str) -> EligibilityRequest:
    """Extract deterministic eligibility inputs from natural-language voice text."""
    lowered = transcript.lower()

    occupation: OccupationType = "farmer"
    if any(w in lowered for w in ("student", "scholarship", "college", "mahadbt", "chhatra", "छात्र", "विद्यार्थी")):
        occupation = "student"
    elif any(w in lowered for w in ("vendor", "svanidhi", "hawker", "रेहड़ी", "पथविक्रेता")):
        occupation = "vendor"
    elif any(w in lowered for w in ("worker", "labour", "labor", "eshram", "e-shram", "majdoor", "श्रमिक", "कामगार")):
        occupation = "worker"
    elif any(w in lowered for w in ("senior", "pension", "old age", "shravanbal", "ignoaps", "वृद्ध", "ज्येष्ठ")):
        occupation = "senior"
    elif any(w in lowered for w in ("farmer", "kisan", "crop", "shetkari", "किसान", "शेतकरी")):
        occupation = "farmer"

    category = "General"
    if "obc" in lowered or "ओबीसी" in lowered:
        category = "OBC"
    elif re.search(r"\bsc\b", lowered) or "scheduled caste" in lowered:
        category = "SC"
    elif re.search(r"\bst\b", lowered) or "scheduled tribe" in lowered:
        category = "ST"
    elif "ews" in lowered:
        category = "EWS"
    elif "sebc" in lowered:
        category = "SEBC"

    state = "Maharashtra"
    for candidate in ("karnataka", "gujarat", "delhi", "punjab", "uttar pradesh", "madhya pradesh"):
        if candidate in lowered:
            state = candidate.title()
            break

    default_ages = {"student": 20, "farmer": 42, "vendor": 34, "worker": 32, "senior": 66}
    age = default_ages[occupation]
    age_match = re.search(r"\b(\d{2})\s*(?:years?|yrs?|yr|saal|sal|वर्ष|वर्षे)\b", lowered)
    if age_match:
        parsed_age = int(age_match.group(1))
        if 15 <= parsed_age <= 100:
            age = parsed_age

    annual_income = 120000
    lakh_match = re.search(r"(\d+(?:\.\d+)?)\s*(?:lakh|lac|लाख)", lowered)
    if lakh_match:
        annual_income = int(float(lakh_match.group(1)) * 100000)
    else:
        num_match = re.search(r"\b(\d{5,7})\b", lowered)
        if num_match:
            annual_income = int(num_match.group(1))

    return EligibilityRequest(
        age=age,
        state=state,
        annual_income=annual_income,
        category=category,
        occupation=occupation,
        language="en",
    )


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


def _handle_delay_turn(transcript: str, lang: LanguageType) -> VoiceTurnResponse:
    matched_app = _match_tracked_application(transcript)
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
                language=lang,
            )
        )
        first_step = diag.action_steps[0] if diag.action_steps else ""
        deterministic_reply = f"{diag.root_cause} {first_step}".strip()
        suggested_action = f"Run Root-Probe diagnosis for {matched_app.application_id} ({diag.sla_status})"
    else:
        if lang == "hi":
            deterministic_reply = (
                "आपका डीबीटी भुगतान NPCI आधार मैपिंग या DDO सत्यापन के कारण अटका हो सकता है। "
                "कृपया अपनी बैंक शाखा में आधार सीडिंग जांचें और पोर्टल पर आवेदन स्थिति देखें।"
            )
        elif lang == "mr":
            deterministic_reply = (
                "तुमचे डीबीटी पेमेंट NPCI आधार सीडिंग किंवा DDO तपासणीमुळे अडकले असू शकते. "
                "कृपया बँक शाखेत आधार-बँक लिंक तपासा आणि पोर्टलवर अर्जाची स्थिती पहा."
            )
        else:
            deterministic_reply = (
                "Your DBT payment may be delayed due to inactive NPCI Aadhaar seeding or DDO scrutiny. "
                "Please verify Aadhaar-bank seeding at your branch and check your portal stage."
            )
        suggested_action = "Open Root-Probe Delay Tracker to diagnose status and generate grievance letter"

    reply_text = _maybe_polish_voice_reply(
        transcript=transcript,
        deterministic_facts=deterministic_reply,
        lang=lang,
        session_history=[],
    )
    return VoiceTurnResponse(
        reply_text=reply_text,
        detected_intent="delay_check",
        suggested_action=suggested_action,
    )


def _handle_eligibility_turn(
    transcript: str,
    lang: LanguageType,
    session_history: list[dict[str, str]],
) -> VoiceTurnResponse:
    profile = _extract_profile_from_transcript(transcript)
    profile.language = lang
    result = evaluate_eligibility(profile)

    top_schemes = result.eligible[:3]
    names = ", ".join(s.name for s in top_schemes)

    if top_schemes:
        if lang == "hi":
            deterministic_reply = (
                f"आपकी जानकारी के अनुसार आप {len(result.eligible)} योजनाओं के लिए संभावित रूप से पात्र हैं, "
                f"जैसे {names}। अंतिम स्वीकृति संबंधित विभाग द्वारा की जाएगी।"
            )
        elif lang == "mr":
            deterministic_reply = (
                f"तुमच्या माहितीनुसार तुम्ही {len(result.eligible)} योजनांसाठी प्राथमिकदृष्ट्या पात्र आहात, "
                f"जसे की {names}. अंतिम मंजुरी संबंधित विभागाकडून दिली जाईल."
            )
        else:
            deterministic_reply = (
                f"Based on your details, you are indicatively eligible for {len(result.eligible)} scheme(s), "
                f"including {names}. Final approval rests with the sanctioning authority."
            )
        suggested_action = f"Review {len(result.eligible)} eligible scheme(s) and {len(result.deduplicated_documents)} required documents"
    else:
        if lang == "hi":
            deterministic_reply = (
                "दी गई जानकारी के आधार पर अभी कोई सीधी पात्र योजना नहीं मिली। "
                "कृपया अपनी आय, श्रेणी या राज्य की जानकारी दोबारा जांचें।"
            )
        elif lang == "mr":
            deterministic_reply = (
                "दिलेल्या माहितीनुसार सध्या थेट पात्र योजना आढळली नाही. "
                "कृपया उत्पन्न, प्रवर्ग किंवा राज्याची माहिती पुन्हा तपासा."
            )
        else:
            deterministic_reply = (
                "No direct scheme match was found for those details. "
                "Please verify your annual income, category, or state on the Eligibility Wizard."
            )
        suggested_action = "Check near-miss schemes in the Eligibility Wizard"

    reply_text = _maybe_polish_voice_reply(
        transcript=transcript,
        deterministic_facts=deterministic_reply,
        lang=lang,
        session_history=session_history,
    )
    return VoiceTurnResponse(
        reply_text=reply_text,
        detected_intent="eligibility",
        suggested_action=suggested_action,
    )


def _maybe_polish_voice_reply(
    transcript: str,
    deterministic_facts: str,
    lang: LanguageType,
    session_history: list[dict[str, str]],
) -> str:
    """Optionally polish a short TTS reply via FreeLLMAPI while keeping grounded facts."""
    lang_name = {"en": "English", "hi": "Hindi", "mr": "Marathi"}[lang]
    history_snippet = ""
    if session_history:
        recent = session_history[-2:]
        history_snippet = " | ".join(f"{m['role']}: {m['text']}" for m in recent)

    system_prompt = (
        "You are Kisan Sahayak, a warm voice helpline assistant for Indian welfare schemes. "
        "Reply in 2 short spoken sentences suitable for Text-to-Speech (no markdown, no bullet points, no emojis). "
        "Strictly stick to the verified facts provided."
    )
    user_prompt = (
        f"Language: {lang_name}\n"
        f"Previous Context: {history_snippet or 'None'}\n"
        f"Caller Said: {transcript}\n"
        f"Verified Facts: {deterministic_facts}\n"
        "Respond concisely for voice playback:"
    )
    llm_reply = call_freellmapi_chat(system_prompt=system_prompt, user_prompt=user_prompt, max_tokens=180)
    if llm_reply:
        return " ".join(llm_reply.replace("*", "").splitlines()).strip()
    return deterministic_facts


def process_voice_turn(payload: VoiceTurnRequest) -> VoiceTurnResponse:
    """Process a single conversational voice turn and update session memory."""
    lang_code, _ = _normalize_language(payload.language)
    history = _SESSION_MEMORY[payload.session_id]
    intent = _detect_intent(payload.transcript)

    if intent == "delay_check":
        response = _handle_delay_turn(payload.transcript, lang_code)
    else:
        response = _handle_eligibility_turn(payload.transcript, lang_code, history)

    history.append({"role": "user", "text": payload.transcript})
    history.append({"role": "assistant", "text": response.reply_text})
    if len(history) > 10:
        del history[:-10]

    return response


@router.post("/turn", response_model=VoiceTurnResponse)
def voice_turn(payload: VoiceTurnRequest) -> VoiceTurnResponse:
    """Handle conversational turns from browser Web Speech API or external voice clients."""
    return process_voice_turn(payload)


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
    _, bcp47 = _normalize_language(language)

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
