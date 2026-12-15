# YojanaTrace Frontend

Frontend for **CyberStrike 2026 — PS 04: YojanaTrace** — Intelligent Public Welfare Scheme Eligibility & Application Tracking System.

## Tech Stack
- **React 18** + **Vite**
- **Tailwind CSS** for styling
- **Lucide React** for icons
- **React Router** for navigation
- **i18next** for i18n (English / Hindi / Marathi)
- **Tesseract.js** (WASM) for client-side OCR + Canvas redaction

## Project Structure
```
frontend/
├── public/
│   └── favicon.svg
├── src/
│   ├── components/
│   │   ├── RootProbeTracker.jsx    # Stage timeline + root cause analysis
│   │   ├── DelayModal.jsx          # Grievance letter modal (copy/download)
│   │   └── KisanVoiceDialer.jsx    # Web Speech API voice assistant
│   ├── pages/
│   │   ├── EligibilityWizard.jsx   # 5-question form → POST /api/eligibility/check
│   │   ├── SchemeCards.jsx         # Eligible schemes with criteria & AI summary
│   │   └── PIIVault.jsx            # Upload → Tesseract OCR → Canvas redaction
│   ├── i18n.js                     # i18next config (en/hi/mr)
│   ├── App.jsx                     # Routes + Navbar + Demo data
│   ├── main.jsx                    # Entry point
│   └── index.css                   # Tailwind + custom animations
├── package.json
├── vite.config.js
├── tailwind.config.js
├── postcss.config.js
└── .env.example
```

## Quick Start

```bash
cd frontend
npm install
npm run dev
```
Runs on **http://localhost:5173** (proxies `/api` → `http://localhost:8000`)

## Key Features Implemented

### 1. Eligibility Wizard (`/eligibility`)
- 5-field form: Age, State, Income, Category, Occupation
- Calls `POST /api/eligibility/check` (proxied to backend)
- Shows loading state, navigates to `/results` on success

### 2. Scheme Cards (`/results`)
- Displays eligible schemes with:
  - Official `.gov.in` source URL + `last_verified_date`
  - Criteria met (green badges)
  - AI plain-language summary
  - **Indicative disclaimer** in footer

### 3. PII Vault (`/vault`)
- Upload document (Aadhaar, marksheet)
- **Mock Tesseract.js + Canvas redaction** (2s simulated WASM processing)
- Draws black boxes over detected PII regions
- Toggle masked/unmasked view
- "Proceed with Masked Document" CTA

### 4. Root-Probe Tracker (`/tracker`)
- Sidebar with 3 pre-loaded demo stuck applications
- Stage timeline: Submitted → Institute → DDO → PFMS/NPCI → Disbursed
- Highlights current stuck stage with bottleneck alert
- Root cause analysis cards (SLA, Bottleneck, Action)
- **"Diagnose" button** → Opens DelayModal

### 5. Delay Modal (Grievance Letter)
- Root cause, SLA status, days stuck, action steps (numbered)
- **Auto-generated formal grievance letter** (pre-filled with app ID, scheme, dates)
- **Copy to clipboard** / **Download .txt** buttons

### 6. Kisan Voice Helpline (`/voice`)
- **Web Speech API** (SpeechRecognition + speechSynthesis)
- Language selector: Hindi / Marathi / English
- Mock intent detection: PM-Kisan, payment failed, Aadhaar seeding, general farmer queries
- Speaks responses aloud
- Chat history with timestamps
- Works offline (no backend needed for demo)

## Environment Variables
Copy `.env.example` to `.env`:
```env
VITE_API_URL=http://localhost:8000
VITE_FREE_LLM_API=http://127.0.0.1:31415/v1
```

## Compliance Guardrails (Implemented)
✅ Every scheme card shows `source_url` (`.gov.in`) + `last_verified_date`  
✅ Global footer disclaimer: *"Indicative only... final approval rests with sanctioning authority"*  
✅ PII Vault masks Aadhaar locally in-browser before any upload (Canvas redaction)  
✅ Voice helper never guarantees approval — only explains process  

## Backend Integration
Frontend expects these endpoints (proxied via Vite):
| Method | Endpoint | Purpose |
|--------|----------|---------|
| POST | `/api/eligibility/check` | Deterministic rules + AI summary |
| POST | `/api/tracker/diagnose` | Root-probe delay forensics |
| GET | `/api/tracker/demos` | Pre-seeded personas |
| POST | `/api/voice/turn` | Voice assistant turn |

See `backend/` folder for FastAPI implementation.