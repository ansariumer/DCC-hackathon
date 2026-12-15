# Welfare Scheme Eligibility & Application Portal

A full-stack MERN demo for browsing illustrative welfare schemes, checking scheme-specific eligibility, uploading private PDF documents, submitting applications, and tracking status.

> All schemes and eligibility data are illustrative. This application is not connected to a real government department and does not verify government documents.

## Tech stack

- React, Vite, Tailwind CSS, React Router
- Node.js and Express
- MongoDB and Mongoose
- Multer for private PDF uploads

## Prerequisites

- Node.js 18 or newer
- npm
- MongoDB locally or a MongoDB Atlas connection string

## Setup

```powershell
npm run install:all
copy server\.env.example server\.env
copy frontend\.env.example frontend\.env
npm run seed
```

Set `MONGODB_URI` and `ADMIN_SECRET` in `server/.env`. The frontend uses `http://localhost:5000/api` by default.

## Run

```powershell
npm run dev
```

- Frontend: http://localhost:5173
- Backend: http://localhost:5000

Use `npm run dev:client` or `npm run dev:server` to run one application.

## MongoDB and seed data

The local MongoDB URI is `mongodb://127.0.0.1:27017/welfare_scheme_portal`. Atlas users should replace `MONGODB_URI`.

```powershell
npm run seed
```

The seed script repeatedly upserts six clearly labelled demo schemes.

## Private uploads

PDFs are saved in `server/private_uploads/`. Express never serves this directory, and the files are ignored by Git. This local disk implementation is for an academic demo only. A production system requires encrypted private object storage, malware scanning, retention controls, and document-review access controls.

Do not upload real identity documents.

## API summary

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/schemes` | Search and browse schemes |
| GET | `/api/schemes/:id` | Get scheme details |
| POST | `/api/eligibility/check` | Check eligibility |
| POST | `/api/applications` | Submit with PDF documents |
| GET | `/api/applications/track/:applicationId` | Get limited public status |
| PATCH | `/api/admin/applications/:applicationId/status` | Update demo status |

## Update demo status

Call the admin endpoint with Postman or another API client. Set `x-admin-secret` to `ADMIN_SECRET` from `server/.env`.

```http
PATCH http://localhost:5000/api/admin/applications/WEL-EXAMPLE/status
x-admin-secret: replace_with_a_long_random_secret
Content-Type: application/json

{
  "status": "Rejected",
  "rejectionReasonCode": "DOCUMENT_EXPIRED",
  "note": "Demo document review outcome"
}
```

Allowed statuses are `Submitted`, `In Progress`, `In Review`, `Approved`, and `Rejected`.

Allowed rejection reason codes:

- `DETAILS_MISMATCH`
- `DOCUMENT_EXPIRED`
- `DOCUMENT_NOT_AUTHORIZED`
- `WRONG_DOCUMENT`
- `DOCUMENT_MISSING_UNREADABLE`
- `SCHEME_REQUIREMENT_NOT_MET`
