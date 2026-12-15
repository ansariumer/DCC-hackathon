"""Pytest suite for Teammate 2 slice: security, tracker diagnostics, and Kisan voice helpline."""

from __future__ import annotations

import json
import sys
import xml.etree.ElementTree as ET
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import pytest
from cryptography.fernet import Fernet
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.engine import delay_analyzer  # noqa: E402
from app.main import app  # noqa: E402
from app.security import decrypt_payload, encrypt_payload, mask_aadhaar  # noqa: E402

client = TestClient(app)


@pytest.fixture(autouse=True)
def isolated_tracker_db(tmp_path, monkeypatch):
    """Use an isolated temporary SQLite DB per test and clear engine cache."""
    db_file = tmp_path / "test_tracker.db"
    monkeypatch.setenv("YOJANATRACE_DB_PATH", str(db_file))
    delay_analyzer._cached_engine.cache_clear()
    yield
    delay_analyzer._cached_engine.cache_clear()


def test_fernet_round_trip_and_env_key(monkeypatch):
    # 1. Auto-generated key round-trip for dict, list, and string
    sample_vault = {
        "citizen_id": "MH20269941",
        "masked_aadhaar": mask_aadhaar("Applicant Aadhaar 1234 5678 9012"),
        "documents": ["Aadhaar Card", "Maharashtra Domicile Certificate"],
    }
    assert "XXXX-XXXX-9012" in sample_vault["masked_aadhaar"]
    assert "1234" not in sample_vault["masked_aadhaar"]

    token = encrypt_payload(sample_vault)
    assert isinstance(token, str)
    assert "MH20269941" not in token
    assert decrypt_payload(token) == sample_vault

    # 2. Explicit FERNET_KEY from environment
    custom_key = Fernet.generate_key().decode("utf-8")
    monkeypatch.setenv("FERNET_KEY", custom_key)
    custom_token = encrypt_payload({"checklist": ["Income Certificate"], "verified": True})
    assert decrypt_payload(custom_token) == {"checklist": ["Income Certificate"], "verified": True}

    # 3. Mismatched key fails cleanly
    other_key = Fernet.generate_key()
    with pytest.raises(ValueError, match="Invalid Fernet token"):
        decrypt_payload(custom_token, key=other_key)


def test_seeded_tracker_applications_and_demos():
    res = client.get("/api/tracker/applications")
    assert res.status_code == 200
    apps = res.json()
    assert len(apps) == 3

    by_id = {item["application_id"]: item for item in apps}
    assert "MH20269941" in by_id
    assert by_id["MH20269941"]["current_stage"] == "ddo"
    assert by_id["MH20269941"]["days_stuck"] == 42
    assert by_id["MH20269941"]["sla_status"] == "Breached (15-day SLA)"
    assert by_id["MH20269941"]["vault_encrypted"] is True

    assert "PMK20264418" in by_id
    assert by_id["PMK20264418"]["status_message"] == "DBT Failed - NPCI Inactive"
    assert by_id["PMK20264418"]["sla_status"] == "Breached (7-day SLA)"

    # Verify CLAUDE.md /api/tracker/demos contract also works
    demos_res = client.get("/api/tracker/demos")
    assert demos_res.status_code == 200
    demos = demos_res.json()
    assert len(demos) == 3
    assert {"persona", "application_id", "stages", "issue"}.issubset(demos[0].keys())


def test_tracker_diagnose_deterministic_fallback_multilingual():
    # Force FreeLLMAPI offline so deterministic fallback is exercised
    with patch.object(delay_analyzer, "call_freellmapi_chat", return_value=None):
        for lang, expected_word in [("en", "NPCI"), ("hi", "NPCI"), ("mr", "NPCI")]:
            res = client.post(
                "/api/tracker/diagnose",
                json={
                    "application_id": "PMK20264418",
                    "scheme_name": "Pradhan Mantri Kisan Samman Nidhi (PM-KISAN)",
                    "current_stage": "failed",
                    "days_stuck": 18,
                    "status_message": "DBT Payment Failed - Aadhaar Not Seeded",
                    "language": lang,
                },
            )
            assert res.status_code == 200
            body = res.json()
            assert set(body.keys()) == {
                "root_cause",
                "sla_status",
                "action_steps",
                "grievance_letter",
            }
            assert body["sla_status"] == "Breached (7-day SLA)"
            assert expected_word in body["root_cause"]
            assert len(body["action_steps"]) >= 2
            assert "PMK20264418" in body["grievance_letter"]


def test_tracker_diagnose_uses_mocked_freellmapi_gateway():
    mock_payload = json.dumps(
        {
            "root_cause": "DDO digital voucher batch has been pending beyond the 15-day SLA.",
            "action_steps": [
                "Verify no document query is open in MahaDBT login.",
                "Get the forwarding lot number from your college scholarship clerk.",
                "Submit the grievance letter to the District DDO.",
            ],
            "grievance_letter": "To, District DDO, Please release voucher for MH20269941.",
        }
    )
    fake_completion = SimpleNamespace(
        choices=[SimpleNamespace(message=SimpleNamespace(content=mock_payload))]
    )

    with patch.object(delay_analyzer, "OpenAI") as mock_openai_cls:
        mock_client = mock_openai_cls.return_value
        mock_client.chat.completions.create.return_value = fake_completion

        res = client.post(
            "/api/tracker/diagnose",
            json={
                "application_id": "MH20269941",
                "scheme_name": "Post Matric Scholarship to OBC Students (MahaDBT)",
                "current_stage": "ddo",
                "days_stuck": 42,
                "status_message": "Under DDO Scrutiny - Pending Voucher Sanction",
                "language": "en",
            },
        )
        assert res.status_code == 200
        body = res.json()
        assert body["sla_status"] == "Breached (15-day SLA)"
        assert body["root_cause"] == "DDO digital voucher batch has been pending beyond the 15-day SLA."
        assert len(body["action_steps"]) == 3
        assert "MH20269941" in body["grievance_letter"]

        mock_openai_cls.assert_called_once()
        kwargs = mock_openai_cls.call_args.kwargs
        assert kwargs["base_url"] == "http://127.0.0.1:31415/v1"
        assert kwargs["api_key"] == "not-needed"
        create_kwargs = mock_client.chat.completions.create.call_args.kwargs
        assert create_kwargs["model"] == "auto"


def test_voice_incoming_twiml_and_respond():
    # Initial Twilio incoming call webhook returns valid TwiML with Hindi Gather
    res = client.post("/api/voice/incoming", data={"CallSid": "CA123", "From": "+919876543210"})
    assert res.status_code == 200
    assert "application/xml" in res.headers["content-type"]

    root = ET.fromstring(res.text)
    assert root.tag == "Response"
    gather = root.find("Gather")
    assert gather is not None
    assert gather.attrib["input"] == "speech"
    assert gather.attrib["language"] == "hi-IN"
    assert gather.find("Say") is not None

    # Twilio Gather speech callback
    with patch("app.routes.voice.call_freellmapi_chat", return_value=None):
        resp2 = client.post(
            "/api/voice/respond",
            data={
                "CallSid": "CA123",
                "SpeechResult": "Mujhe PM Kisan ka paisa nahi aaya",
                "Language": "hi-IN",
            },
        )
    assert resp2.status_code == 200
    root2 = ET.fromstring(resp2.text)
    say_node = root2.find("Gather/Say")
    assert say_node is not None and say_node.text
    assert "NPCI" in say_node.text


def test_voice_turn_delay_and_eligibility_offline_and_mocked():
    # 1. Delay intent offline fallback (Hindi)
    with patch("app.routes.voice.call_freellmapi_chat", return_value=None):
        delay_res = client.post(
            "/api/voice/turn",
            json={
                "session_id": "sess-1",
                "transcript": "Mujhe PM Kisan ka paisa nahi aaya",
                "language": "hi-IN",
            },
        )
    assert delay_res.status_code == 200
    delay_body = delay_res.json()
    assert set(delay_body.keys()) == {"reply_text", "detected_intent", "suggested_action"}
    assert delay_body["detected_intent"] == "delay_check"
    assert "NPCI" in delay_body["reply_text"]

    # 2. Eligibility intent using deterministic rules_engine.py (Marathi)
    with patch("app.routes.voice.call_freellmapi_chat", return_value=None):
        elig_res = client.post(
            "/api/voice/turn",
            json={
                "session_id": "sess-2",
                "transcript": "I am a 20 years old OBC student in Maharashtra with 120000 income",
                "language": "mr-IN",
            },
        )
    assert elig_res.status_code == 200
    elig_body = elig_res.json()
    assert elig_body["detected_intent"] == "eligibility"
    assert "Post Matric Scholarship" in elig_body["reply_text"]

    # 3. Mocked FreeLLMAPI voice polish
    with patch(
        "app.routes.voice.call_freellmapi_chat",
        return_value="आपका पीएम-किसान भुगतान NPCI लिंकिंग की वजह से रुका है। कृपया बैंक में आधार सीडिंग कराएं।",
    ):
        mocked_res = client.post(
            "/api/voice/turn",
            json={
                "session_id": "sess-1",
                "transcript": "Mera PMK20264418 status check karo",
                "language": "hi-IN",
            },
        )
    assert mocked_res.status_code == 200
    assert mocked_res.json()["detected_intent"] == "delay_check"
    assert "NPCI" in mocked_res.json()["reply_text"]


    # 4. Frontend KisanVoiceDialer sends `{ message, language, session_id }`
    with patch("app.routes.voice.call_freellmapi_chat", return_value=None):
        msg_res = client.post(
            "/api/voice/turn",
            json={
                "message": "Mujhe PM Kisan ka paisa nahi aaya",
                "language": "hi-IN",
                "session_id": "kisan-web-1",
            },
        )
    assert msg_res.status_code == 200
    assert msg_res.json()["detected_intent"] == "delay_check"


def test_existing_eligibility_and_schemes_still_work():
    schemes_res = client.get("/api/schemes")
    assert schemes_res.status_code == 200
    assert schemes_res.json()["total"] == 15

    elig_res = client.post(
        "/api/eligibility/check",
        json={
            "age": 20,
            "state": "Maharashtra",
            "annual_income": 180000,
            "category": "OBC",
            "occupation": "student",
            "language": "en",
        },
    )
    assert elig_res.status_code == 200
    assert elig_res.json()["eligible"][0]["id"] == "mahadbt-freeship-obc"
