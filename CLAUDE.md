# CyberStrike 2026 — PS 04: YojanaTrace (Public Welfare Scheme Eligibility & Tracking)

## 1. Project Overview & Theme Alignment
- **Problem Statement (PS 04):** Intelligent Public Welfare Scheme Eligibility and Application Tracking System (`WEB / MOBILE / AI`).
- **Hackathon Theme (`ROOT PROBE`):** Probing beneath opaque government portal status screens (e.g., *"Under DDO"*, *"DBT Payment Failed"*) to expose hidden NPCI/KYC/document bottlenecks and fix them.
- **Target Users:** College students (MahaDBT/NSP), farmers (PM-Kisan/Namo Shetkari), street vendors, informal workers, and senior citizens.
- **Mandatory Compliance Guardrails (Keep in Mind):**
  1. **Cite official sources with dates:** Every scheme MUST include a verified `.gov.in` `source_url` and `last_verified_date`.
  2. **Never guarantee approval:** Always display an indicative-eligibility disclaimer (*final approval rests with the sanctioning authority*).
  3. **Protect personal documents:** Mask Aadhaar (`XXXX-XXXX-1234`) and PII locally in-browser before any backend/AI processing.

---

## 2. Tech Stack & Architecture
- **Frontend (`frontend/` — `http://localhost:5173`):**
  - React (Vite) + Tailwind CSS + Lucide Icons + `i18next` (English / Hindi / Marathi UI toggle).
  - **Client-Side Privacy Vault:** `Tesseract.js` (WASM) + HTML5 `<canvas>` regex redaction to detect and black out Aadhaar/ID numbers locally in the browser before upload.
  - **In-App Voice Helpline Simulator:** Browser Web Speech API (`SpeechRecognition` + `speechSynthesis`) fallback dialer for offline/low-signal auditorium demos.
- **Backend (`backend/` — `http://localhost:8000`):**
  - Python + FastAPI + Pydantic + SQLite (`SQLModel`) + `cryptography` (Fernet AES encryption at rest for saved vault metadata).
  - **Deterministic Rules Engine (`backend/app/rules_engine.py`):** Evaluates strict JSON eligibility criteria (`max_income`, `age_range`, `occupation`, `category`, `state`, `mutually_exclusive_with`) with **zero LLM guessing**.
- **AI Layer (FreeLLMAPI Gateway — `http://127.0.0.1:31415/v1`):**
  - Accessed via standard `openai` Python SDK (`base_url="http://127.0.0.1:31415/v1"`, `model="auto"`, key in `.env`).
  - **Strictly Scoped AI Roles (Never decides raw eligibility):**
    1. *Plain-Language Explainer:* Translates deterministic `Criteria Met / Unmet` outputs into clear English, Hindi, or Marathi.
    2. *Root-Probe Delay Decoder & Grievance Writer:* Diagnoses stuck PFMS/NPCI/DDO statuses and drafts formal escalation letters.
    3. *Kisan Voice Assistant:* Conversational multi-turn Q&A helper for farmers calling via phone or in-app helpline.
- **Voice Telephony Integration (`backend/app/voice.py`):**
  - **Twilio Voice Webhook** (`POST /api/voice/incoming` & `POST /api/voice/respond`) returning TwiML XML (`<Gather input="speech" language="hi-IN">`) for real phone calls via `ngrok`, backed by the same eligibility/tracker service and Web Speech API simulator.

---

## 3. Repository Structure & 4-Person Team Boundaries
*Claude Code Rule: Only modify files inside your assigned folder unless explicitly asked.*

```text
Cyber-Strike/
├── CLAUDE.md                        # Shared project contract (this file)
├── .env                             # Local secrets (NEVER commit to Git)
├── frontend/
│   └── src/
│       ├── pages/                   # [Member 3] Eligibility Wizard, Scheme Cards, Local PII Vault
│       └── components/              # [Member 4] Root-Probe Stage Tracker, Delay Modal, Kisan Voice Dialer
└── backend/
    ├── data/
    │   └── schemes.json             # [Member 1] 15-20 curated Central/Maharashtra schemes + URLs + dates
    └── app/
        ├── rules_engine.py          # [Member 1] Deterministic eligibility + document deduplicator
        ├── ai_service.py            # [Member 2] FreeLLMAPI client (explanations, grievance letters, voice)
        ├── voice.py                 # [Member 2] Twilio TwiML webhooks + Web Speech voice turn handler
        └── main.py                  # [Member 2] FastAPI routes, CORS, SQLite models, Fernet encryption
```

---

## 4. Shared API Contract (Frontend <-> Backend)
Backend runs on `http://localhost:8000` with CORS enabled for `http://localhost:5173`.

1. **`POST /api/eligibility/check`** — Deterministic rule evaluation + AI plain-language summary
   - **Request:** `{ "age": 20, "state": "Maharashtra", "annual_income": 180000, "category": "OBC", "occupation": "student | farmer | vendor | worker | senior", "language": "en | hi | mr" }`
   - **Response:** `{ "disclaimer": "Indicative only...", "eligible": [{ "id": "mahadbt-postmatric", "name": "string", "benefit": "string", "source_url": "https://...", "last_verified_date": "2026-11-15", "criteria_met": ["string"], "ai_summary": "string" }], "near_miss": [{ "name": "string", "criteria_unmet": ["string"], "source_url": "https://..." }], "deduplicated_documents": [{ "doc_name": "string", "validity_rule": "string" }] }`

2. **`POST /api/tracker/diagnose`** — "Root Probe" application delay forensics & grievance draft
   - **Request:** `{ "application_id": "MH20269941", "scheme_name": "string", "current_stage": "submitted | institute | ddo | pfms_npci | failed", "days_stuck": 18, "status_message": "DBT Payment Failed - Aadhaar Not Seeded", "language": "en | hi | mr" }`
   - **Response:** `{ "root_cause": "string", "sla_status": "Breached (7-day SLA)", "action_steps": ["string"], "grievance_letter": "string" }`

3. **`GET /api/tracker/demos`** — Pre-seeded realistic citizen personas & stuck applications for live demo
   - **Response:** `[{ "persona": "Rohan (Student)", "application_id": "string", "stages": [...], "issue": "string" }]`

4. **`POST /api/voice/turn`** (In-App Simulator) & **`POST /api/voice/incoming`** (Twilio TwiML)
   - **Request (`/turn`):** `{ "session_id": "string", "transcript": "Mujhe PM Kisan ka paisa nahi aaya", "language": "hi-IN" }`
   - **Response (`/turn`):** `{ "reply_text": "string", "detected_intent": "delay_check | eligibility", "suggested_action": "string" }`

---

## 5. Run Commands & Coding Rules
- **Backend:** `cd backend && uvicorn app.main:app --reload --port 8000`
- **Frontend:** `cd frontend && npm run dev`
- **AI Gateway Check:** Ensure FreeLLMAPI desktop app is open on `http://127.0.0.1:31415`.
- **Coding Style:** Keep modules flat, typed (Pydantic / TypeScript or clean JSX), and hackathon-ready. Always include fallback mock responses in `ai_service.py` if FreeLLMAPI hits a temporary rate limit during live judging.
