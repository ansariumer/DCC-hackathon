# Welfare Scheme Eligibility & Application Tracker
## Copilot implementation brief — MERN stack

Build a complete, responsive full-stack web application that helps people discover welfare schemes, check whether they qualify, submit an application with PDF documents, and track the application's status.

**Important:** Treat this document as the implementation specification. Build the application in the existing repository, keep frontend and backend in the same repository, and do not add login, sign-up, authentication pages, or test cases.

---

## 1. Project goals

The application must let a visitor:

1. Search and browse welfare schemes stored in MongoDB.
2. Open a scheme and read its description, benefits, eligibility requirements, and required documents.
3. Fill in a form to check eligibility for that particular scheme.
4. See a clear eligible / not eligible result, including the reasons.
5. If eligible, proceed to apply for the scheme.
6. Upload the required documents as PDF files.
7. Submit the application and receive a unique application ID.
8. Enter an application ID later and see the current application status.
9. See a rejection reason when an application has been rejected.

There is no user account system. Do not create login or sign-up screens.

This is an academic/demo project. Use clearly labelled sample schemes and sample eligibility rules. Do not claim that the application is connected to a real government department or that it can verify government documents.

---

## 2. Technology stack

Use the following stack:

### Frontend
- React with Vite
- JavaScript (do not introduce TypeScript unless the repository already uses it)
- Tailwind CSS for all styling
- React Router for page navigation
- Axios or the native Fetch API for HTTP requests
- React Hook Form is optional; controlled React forms are also acceptable

### Backend
- Node.js
- Express.js
- MongoDB with Mongoose
- Multer for receiving file uploads
- A PDF validation library or reliable PDF signature/header validation
- `helmet`, `cors`, `express-rate-limit`, and `express-validator` (or equivalent validation)

### Development tools
- npm
- dotenv for environment variables
- Nodemon for backend development
- Git

Use compatible, current stable package versions. Keep dependencies reasonably small.

---

## 3. Repository structure

Keep both applications in one repository. Use a structure similar to this:

```text
welfare-scheme-portal/
│
├── client/                         # React + Vite + Tailwind frontend
│   ├── public/
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   │   ├── Navbar.jsx
│   │   │   ├── SearchBar.jsx
│   │   │   ├── SchemeCard.jsx
│   │   │   ├── SchemeDetailsModal.jsx
│   │   │   ├── EligibilityForm.jsx
│   │   │   ├── EligibilityResult.jsx
│   │   │   ├── DocumentUpload.jsx
│   │   │   ├── ApplicationStatusForm.jsx
│   │   │   ├── StatusTimeline.jsx
│   │   │   ├── LoadingState.jsx
│   │   │   └── ErrorMessage.jsx
│   │   ├── pages/
│   │   │   ├── HomePage.jsx
│   │   │   ├── TrackApplicationPage.jsx
│   │   │   └── NotFoundPage.jsx
│   │   ├── services/
│   │   │   └── api.js
│   │   ├── hooks/
│   │   ├── utils/
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── index.css
│   ├── .env.example
│   └── package.json
│
├── server/                         # Express + MongoDB backend
│   ├── src/
│   │   ├── config/
│   │   │   └── db.js
│   │   ├── controllers/
│   │   │   ├── schemeController.js
│   │   │   ├── eligibilityController.js
│   │   │   ├── applicationController.js
│   │   │   └── adminController.js
│   │   ├── middleware/
│   │   │   ├── errorMiddleware.js
│   │   │   ├── uploadMiddleware.js
│   │   │   ├── validateRequest.js
│   │   │   └── adminSecret.js
│   │   ├── models/
│   │   │   ├── Scheme.js
│   │   │   └── Application.js
│   │   ├── routes/
│   │   │   ├── schemeRoutes.js
│   │   │   ├── eligibilityRoutes.js
│   │   │   ├── applicationRoutes.js
│   │   │   └── adminRoutes.js
│   │   ├── services/
│   │   │   ├── eligibilityService.js
│   │   │   ├── applicationIdService.js
│   │   │   └── documentService.js
│   │   ├── seed/
│   │   │   └── seedSchemes.js
│   │   ├── utils/
│   │   │   └── asyncHandler.js
│   │   └── app.js
│   ├── private_uploads/            # Must not be publicly served or committed
│   ├── .env.example
│   ├── .gitignore
│   └── package.json
│
├── .gitignore
├── package.json                    # Root scripts for running both apps
└── README.md
```

You may adjust the structure if necessary, but keep responsibilities separated. Do not put all backend logic in one file or all frontend UI in one component.

---

## 4. Main pages and user experience

### 4.1 Home page — `/`

Create a clean, modern, accessible landing page.

It should contain:
- A navbar with the application name/logo and links to **Home** and **Track Application**.
- A clear hero heading, such as “Find Welfare Schemes You May Be Eligible For”.
- A short explanation of the service.
- A prominent scheme search input near the top of the page.
- Search results displayed as responsive scheme cards.
- Category filters or category chips (for example: Students, Farmers, Senior Citizens, Women, General).
- A useful empty state when no scheme matches.
- A loading state while searching.
- A visible link/button to track an existing application.

Each scheme card should show:
- Scheme name
- Short description
- Category
- A short benefits summary
- “View Details” or “Check Eligibility” action

Search must query the backend and MongoDB. Do not implement a frontend-only hardcoded search.

### 4.2 Scheme details modal

When a user selects a scheme, open an accessible modal. The modal should display:
- Scheme title
- Full description
- Benefits
- Category
- Eligibility criteria in readable language
- Required documents
- “Check Eligibility” button
- Close button

The modal should be responsive, scrollable on smaller screens, and close using the close button and Escape key. Prevent accidental background interaction while it is open.

### 4.3 Eligibility form

After the user selects “Check Eligibility”, show the eligibility form for the selected scheme. The selected scheme name must be visible as the form title.

Collect the following information where relevant:

**Personal details**
- Full name
- Email address
- Phone number
- Date of birth or age
- Gender: Male, Female, Other (radio buttons)
- Full residential address
- State
- District
- PIN/postal code

**Background and household details**
- Education level
- Occupation
- Annual family income (INR)
- Number of family members
- Category, if a particular sample scheme requires it
- Additional scheme-specific fields only when needed

Do not ask for unnecessary information. Use conditional fields for scheme-specific details. For example, a farmer scheme may ask for land ownership/land size, while a student scheme may ask for course and institution.

#### Frontend validation

Provide clear inline validation messages. Validate:
- Required fields are not empty.
- Name contains a reasonable number of characters and does not contain invalid characters.
- Email has a valid format.
- Phone number is valid for the intended Indian demo context (10 digits, with sensible handling of an optional `+91` prefix).
- Age is within a sensible range and consistent with date of birth if both are collected. Prefer collecting date of birth and calculating age on the server, or collect age only; do not create contradictory values.
- Annual income is a non-negative number.
- Family member count is a positive integer.
- PIN code has the expected format.
- Select/radio fields contain one of the allowed options.
- Scheme-specific numeric values are valid.

Repeat all important validation on the backend. Never trust frontend validation alone.

Do not log personal form data to the console.

### 4.4 Eligibility result

When the user submits the eligibility form:
1. Send the selected scheme ID and form details to the backend.
2. The backend loads the scheme from MongoDB.
3. The backend evaluates the submitted details against that scheme's eligibility rules.
4. Return an eligibility decision and a list of reasons.
5. Display the result clearly.

For an eligible user:
- Show a positive eligibility result.
- Show the next step: “Proceed to Apply”.
- Do not create an application until the user chooses to apply and submits the required documents.

For a non-eligible user:
- Show “You do not currently meet the eligibility criteria for this scheme”.
- List the criteria that were not met in simple language.
- Allow the user to return to scheme details or search for another scheme.

The backend must be the source of truth for eligibility. Do not implement eligibility decisions only in React.

### 4.5 Application submission and PDF uploads

Only allow the user to proceed to application submission after the backend has returned an eligible result.

Show the required document upload fields for the selected scheme. Examples:
- Government ID proof
- Birth/date-of-birth proof
- Address proof
- Income certificate
- Student ID / admission proof
- Farmer/land-related proof

The required documents must come from the selected scheme's data in MongoDB. Do not require every document for every scheme.

#### Upload requirements

- Accept PDF files only.
- Set a configurable maximum file size (default: 5 MB per file).
- Validate both the file extension and MIME type, and inspect the PDF signature/header where practical. Do not rely only on the browser's `accept` attribute or the supplied MIME type.
- Reject empty, malformed, or oversized uploads with a useful error.
- Use generated random filenames; never use the original filename as the storage path.
- Store files in `server/private_uploads/` or another private storage location outside the public web root.
- Never expose the upload directory through Express static hosting.
- Store file metadata in MongoDB (document type, generated storage name/key, original display name if needed, MIME type, size, upload time). Do not store the raw PDF binary in ordinary application JSON documents.
- Do not return filesystem paths or private storage keys to the browser.
- Do not provide a public URL for uploaded documents.
- Restrict upload count and accepted document types based on the selected scheme.
- Clean up uploaded files if application creation fails partway through.
- Add `private_uploads/` to `.gitignore`. Never commit real uploaded documents.

For a real deployment, use private object storage (for example, a private S3-compatible bucket) with encryption, access controls, retention policies, and malware scanning. Local private disk storage is acceptable for this academic demo, but it is not a complete production document-management solution.

#### Application creation

When all required documents are valid and the user confirms submission:
- Create an application record in MongoDB.
- Generate a unique, hard-to-guess application ID on the backend (for example, a cryptographically random ID with a readable prefix). Enforce a unique MongoDB index and retry if a collision occurs.
- Save the scheme reference and a snapshot of the scheme name.
- Save the applicant details needed for the application.
- Save document metadata.
- Set the initial status to `Submitted`.
- Save timestamps.
- Return the application ID and initial status to the frontend.
- Display a success screen with the application ID and a reminder to save it.

Do not create an application ID during the eligibility-check step. Generate it only after successful application submission.

### 4.6 Track application — `/track`

This page must work independently of the application flow. A visitor who has already applied can open this page directly.

It should contain:
- Heading: “Track Your Application”
- A field to enter an application ID
- A submit button
- Loading, success, and error states
- A clear error if the ID does not exist
- The application status and submission/update details if it exists

When a valid ID is found, display:
- Application ID
- Scheme name
- Current status
- Submission date
- Last updated date
- Rejection reason, only when the status is `Rejected`

Use a status timeline or step indicator. The allowed statuses are:

1. `Submitted`
2. `In Progress`
3. `In Review`
4. `Approved`
5. `Rejected`

`Approved` and `Rejected` are final states. Do not show a rejection reason for other statuses.

Possible rejection reasons include:
- Details in the submitted documents do not match the information entered in the application.
- A submitted document has expired.
- The submitted document could not be accepted as valid/authorized.
- An incorrect document was submitted.
- A required document is missing or unreadable.
- The application does not meet a scheme-specific requirement after document review.

Use a controlled list of rejection reason codes on the backend, with a readable message for each. An optional staff note can be stored separately if required. Never let a public tracking request submit or change a rejection reason.

**Privacy note:** An application ID is a reference number, not strong identity verification. For this demo, the tracking endpoint may return only limited status information and must never return applicant contact details, address, uploaded documents, or internal notes. In a real public service, add an additional verification factor (such as OTP to the registered phone/email) before disclosing application information. Do not add login/signup as part of this project.

---

## 5. Scheme data and eligibility rules

Store schemes in MongoDB. Do not hardcode the scheme catalogue in the frontend.

Create a `Scheme` Mongoose model with fields similar to:

```js
{
  name: String,
  slug: String,
  shortDescription: String,
  description: String,
  category: String,
  benefits: [String],
  eligibilityRules: {
    minAge: Number,
    maxAge: Number,
    allowedOccupations: [String],
    allowedEducationLevels: [String],
    maxAnnualIncome: Number,
    minFamilyMembers: Number,
    maxFamilyMembers: Number,
    requiredState: String,
    requiresFarmer: Boolean,
    requiresStudent: Boolean,
    requiresLandOwnership: Boolean
  },
  requiredDocuments: [
    {
      documentType: String,
      label: String,
      description: String,
      required: Boolean
    }
  ],
  isActive: Boolean,
  createdAt: Date,
  updatedAt: Date
}
```

Use a flexible but controlled schema. Add only the rule fields that the application actually supports. Do not store executable JavaScript, MongoDB queries, or arbitrary expressions in scheme records.

Create at least 6 realistic **sample/demo** schemes spanning different groups, such as:
- Student education assistance
- Farmer support
- Senior citizen assistance
- Women-focused support
- Low-income household assistance
- Skill development / employment support

Use fictional/demo scheme names or clearly label sample data as illustrative. Do not imply that sample criteria or benefits are official government policy. Include enough different eligibility rules to demonstrate that the eligibility engine evaluates each scheme differently.

### Eligibility engine

Implement a reusable backend service, for example `eligibilityService.js`.

It should:
- Receive a scheme and validated applicant data.
- Evaluate each supported rule.
- Return `{ eligible: boolean, reasons: [] }`.
- Return understandable failure messages, such as “The maximum age for this scheme is 25” or “This scheme is limited to students”.
- Treat a missing optional rule as “no restriction”, not as a failed rule.
- Handle boundary values correctly.
- Reject unknown or malformed rule values safely.

Keep this logic out of route files and React components. Add new rule types in one controlled place so that new schemes can be introduced without rewriting the whole application.

---

## 6. MongoDB models

### 6.1 Scheme model

Use the scheme structure described above. Add:
- Required-field validation
- A unique index for `slug`
- An index for `isActive` and `category`
- Timestamps

### 6.2 Application model

Create an `Application` model with fields similar to:

```js
{
  applicationId: String,          // unique, indexed
  scheme: ObjectId,                // reference to Scheme
  schemeName: String,              // snapshot for tracking history
  applicant: {
    fullName: String,
    email: String,
    phone: String,
    dateOfBirth: Date,
    gender: String,
    address: String,
    state: String,
    district: String,
    pinCode: String,
    education: String,
    occupation: String,
    annualFamilyIncome: Number,
    familyMembers: Number,
    additionalDetails: Object
  },
  documents: [
    {
      documentType: String,
      originalName: String,
      storageKey: String,
      mimeType: String,
      size: Number,
      uploadedAt: Date
    }
  ],
  eligibility: {
    checked: Boolean,
    eligible: Boolean,
    checkedAt: Date
  },
  status: String,                  // enum
  rejectionReasonCode: String,
  rejectionReason: String,          // populated only when Rejected
  statusHistory: [
    {
      status: String,
      note: String,
      changedAt: Date
    }
  ],
  submittedAt: Date,
  updatedAt: Date
}
```

Use Mongoose timestamps. Add a unique index on `applicationId` and indexes that support application lookup and status administration.

The status history should record each status change. On rejection, require a valid rejection reason code and readable reason. When status is not `Rejected`, clear the rejection reason fields.

Do not expose the entire Mongoose document from the public tracking endpoint. Return a deliberately selected response object.

---

## 7. Backend API design

Use a base URL of `/api`. Return consistent JSON responses and suitable HTTP status codes.

### Schemes

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/schemes` | Get active schemes; support search, category filter, pagination |
| GET | `/api/schemes/:id` | Get one active scheme by ID |

For `GET /api/schemes`, support query parameters:
- `search` — search scheme name, short description, description, or category
- `category` — optional category filter
- `page` — page number
- `limit` — page size with a safe maximum

Use MongoDB text indexes or a safe case-insensitive search strategy. Escape user-provided search text if constructing a regular expression. Do not pass raw user input into MongoDB query operators.

Example response:

```json
{
  "success": true,
  "data": {
    "schemes": [],
    "pagination": {
      "page": 1,
      "limit": 10,
      "total": 0,
      "totalPages": 0
    }
  }
}
```

### Eligibility

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/eligibility/check` | Validate applicant details and check eligibility for a scheme |

Example request:

```json
{
  "schemeId": "MONGODB_SCHEME_ID",
  "applicant": {
    "fullName": "Example Person",
    "email": "person@example.com",
    "phone": "9876543210",
    "dateOfBirth": "2004-05-10",
    "gender": "Other",
    "address": "Example address",
    "state": "Maharashtra",
    "district": "Mumbai",
    "pinCode": "400001",
    "education": "Undergraduate",
    "occupation": "Student",
    "annualFamilyIncome": 180000,
    "familyMembers": 4
  }
}
```

Example response:

```json
{
  "success": true,
  "data": {
    "eligible": true,
    "reasons": [],
    "scheme": {
      "id": "MONGODB_SCHEME_ID",
      "name": "Example Student Assistance"
    }
  }
}
```

For a non-eligible result, return `eligible: false` and a `reasons` array. A valid eligibility failure is not a server error; return a successful eligibility-check response with a negative decision.

### Applications

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/applications` | Submit an eligible application with documents |
| GET | `/api/applications/track/:applicationId` | Retrieve limited tracking information |

For application submission, use `multipart/form-data`. Include:
- `schemeId`
- `eligibilityData` (JSON string containing the validated applicant data and eligibility result/reference)
- document file fields

The backend must independently re-check eligibility during submission. Do not trust an `eligible: true` value sent by the browser. It must also verify that the uploaded document types match the selected scheme's required documents.

Return `201 Created` on success:

```json
{
  "success": true,
  "message": "Application submitted successfully",
  "data": {
    "applicationId": "WEL-EXAMPLE-UNIQUE-ID",
    "status": "Submitted",
    "submittedAt": "ISO_DATE"
  }
}
```

Tracking response example:

```json
{
  "success": true,
  "data": {
    "applicationId": "WEL-EXAMPLE-UNIQUE-ID",
    "schemeName": "Example Student Assistance",
    "status": "In Review",
    "submittedAt": "ISO_DATE",
    "updatedAt": "ISO_DATE",
    "statusHistory": []
  }
}
```

If rejected, include `rejectionReason`. Otherwise omit it or return `null`. Never return applicant personal data or document metadata from this public endpoint.

If the application ID does not exist, return HTTP `404` with a clear message:

```json
{
  "success": false,
  "message": "No application was found with this application ID."
}
```

### Status administration for the demo

The project needs a way to move applications through their statuses, otherwise the tracking feature can only ever show `Submitted`.

Do not add a public admin page or user login system. Instead, implement a small, server-side status-update endpoint protected by a secret stored in an environment variable:

| Method | Endpoint | Purpose |
|---|---|---|
| PATCH | `/api/admin/applications/:applicationId/status` | Update status for demo/admin use |

Require an `x-admin-secret` header and compare it safely with `ADMIN_SECRET` from the backend environment. Add rate limiting. Never expose the secret in the frontend or commit it to Git.

Accept only the allowed statuses. Require a valid rejection reason code when status is `Rejected`. Reject invalid status transitions, such as moving an already `Approved` application back to `In Progress`, unless an explicit administrative override is deliberately implemented. Record every change in `statusHistory`.

For the academic demo, this endpoint can be called using Postman or another API client. Explain this in the README. A full admin dashboard is not required.

---

## 8. Backend security and reliability

Implement the following:
- Store secrets and database credentials in environment variables.
- Validate and sanitize all incoming data on the server.
- Use Mongoose schemas and controlled query construction.
- Use Helmet for common HTTP security headers.
- Configure CORS for the actual frontend origin in development/production.
- Apply rate limits to search, eligibility, tracking, uploads, and admin endpoints as appropriate.
- Set JSON body-size limits.
- Use a consistent error-handling middleware.
- Do not send stack traces, secrets, database details, or filesystem paths to the client.
- Do not log passwords, identity numbers, uploaded file contents, or full applicant records.
- Do not expose private uploaded documents through static routes.
- Avoid mass assignment: explicitly select fields to save rather than saving arbitrary request bodies.
- Use safe, controlled status and rejection reason enums.
- Use a unique index for application IDs.
- Ensure failed application creation cleans up files already uploaded.
- Add request timeouts and sensible upload limits where appropriate.

This is a demo handling sensitive-looking personal data. Use fake data while developing. Do not upload real identity documents. A real government-facing service would require a security/privacy review, access control, consent, encryption/key management, secure document review, retention/deletion policies, and appropriate legal compliance.

---

## 9. Frontend design requirements

Use Tailwind CSS throughout. The design should look like a polished public-service portal rather than a generic developer dashboard.

Suggested visual direction:
- Clean light background
- Deep navy or dark teal for primary elements
- One restrained accent colour for calls to action
- Clear typography and generous spacing
- Rounded cards with subtle borders/shadows
- Strong contrast and visible focus states
- Responsive layout for mobile, tablet, and desktop
- Consistent spacing, buttons, form fields, labels, and alerts

Accessibility:
- Use semantic HTML.
- Associate every form label with its input.
- Use field-level error messages.
- Ensure keyboard access to the modal and controls.
- Use visible focus indicators.
- Do not communicate status using colour alone; include text and/or icons.
- Use appropriate `aria` attributes for modal and status feedback.

UX states to implement:
- Initial state
- Loading state
- Empty search results
- API/network error
- Form validation errors
- Eligibility success
- Eligibility failure
- Upload progress or uploading indicator
- Application submission success
- Invalid/nonexistent application ID
- Application status found
- Rejected application with reason

Avoid browser `alert()` for normal feedback. Use inline alerts, toast messages, or modal feedback.

---

## 10. Frontend/backend integration

Create a central API service in `client/src/services/api.js`.

The frontend must:
- Read the backend base URL from `VITE_API_BASE_URL`.
- Call the real Express API for scheme search and details.
- Submit eligibility details to the backend.
- Submit PDF files using `FormData`.
- Track applications using the application ID.
- Display backend validation and error messages safely.
- Handle loading states and prevent duplicate submissions.
- Never contain MongoDB credentials, `ADMIN_SECRET`, or server-only environment variables.

For Vite development, configure a proxy for `/api` to the Express server if that is simpler. Choose one consistent approach and document it.

---

## 11. Seed data

Create a seed script that inserts at least 6 sample schemes into MongoDB.

The seed script should:
- Be safe to run repeatedly (upsert by `slug`, or clear only the demo scheme collection intentionally).
- Include different categories and eligibility requirements.
- Include required document definitions for each scheme.
- Include active/inactive support if useful.
- Clearly label all sample schemes and criteria as demo/illustrative.
- Print a short success/error message without printing personal data.

Do not make up official government scheme names, official benefits, or official eligibility requirements. If real schemes are used later, verify their details against authoritative government sources and keep the source URL and last-verified date in the data.

---

## 12. Environment variables

Create `.env.example` files with placeholders. Do not commit real `.env` files.

### `server/.env.example`

```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb://127.0.0.1:27017/welfare_scheme_portal
CLIENT_ORIGIN=http://localhost:5173
ADMIN_SECRET=replace_with_a_long_random_secret
MAX_FILE_SIZE_MB=5
```

### `client/.env.example`

```env
VITE_API_BASE_URL=http://localhost:5000/api
```

If using the Vite proxy, document the corresponding alternative.

---

## 13. Root scripts and developer experience

Create a root `package.json` so a developer can install dependencies and run both frontend and backend from the repository root.

Recommended root scripts:
- `npm run install:all` — install root, client, and server dependencies (or document the exact equivalent).
- `npm run dev` — run the frontend and backend concurrently.
- `npm run dev:client` — run only Vite.
- `npm run dev:server` — run only Express.
- `npm run seed` — run the scheme seed script.

Use a package such as `concurrently` for the combined development command if needed. Ensure the commands work on Windows PowerShell as well as macOS/Linux; avoid shell-specific command syntax where possible.

---

## 14. README documentation

Create a useful root `README.md` with:
- Project overview and feature list
- Tech stack
- Folder structure
- Prerequisites
- Installation steps
- MongoDB local setup and MongoDB Atlas alternative
- Environment variable setup
- How to seed sample schemes
- How to run frontend and backend
- Frontend and backend URLs
- API endpoint summary
- How to update an application's status through Postman using the admin secret
- Where private uploaded PDFs are stored during local development
- A clear note that sample schemes are illustrative and this is not an official government service

Do not include real secrets or personal information.

---

## 15. Implementation order

Build the application in manageable stages, keeping the project runnable as you go:

1. Inspect the repository and preserve any existing useful code.
2. Set up the root, `client`, and `server` packages.
3. Create the Express app, environment configuration, MongoDB connection, and error middleware.
4. Create the Scheme and Application models.
5. Create and run the scheme seed script.
6. Implement scheme list, search, and details APIs.
7. Implement the reusable eligibility service and eligibility API.
8. Implement secure PDF upload handling and application submission.
9. Implement application tracking.
10. Implement the secret-protected demo status update endpoint.
11. Build the React pages and reusable components.
12. Connect the frontend to the backend APIs.
13. Add validation, loading states, error states, and responsive Tailwind styling.
14. Write the README and verify the complete manual user flow.

Do not generate test cases or a test suite. Focus on implementing the application and documenting how to run it. You should still manually inspect the application and resolve obvious runtime/build errors while developing; this is not a request to create automated tests.

---

## 16. Definition of done

The implementation is complete when all of the following work:

- [ ] Frontend and backend are in one repository.
- [ ] Tailwind CSS is used for the frontend.
- [ ] MongoDB contains at least 6 seeded demo schemes.
- [ ] The home page searches schemes through the backend API.
- [ ] A user can open a scheme details modal.
- [ ] A user can submit an eligibility form for a selected scheme.
- [ ] The backend evaluates that scheme's stored eligibility criteria.
- [ ] An ineligible user cannot proceed to application submission.
- [ ] An eligible user can upload the scheme's required PDF documents.
- [ ] Uploaded PDFs are stored privately and are not publicly accessible.
- [ ] A successful submission creates an application record and unique application ID.
- [ ] The user can track an application directly from the Track page.
- [ ] A nonexistent application ID produces a clear API error and UI message.
- [ ] The tracking page displays all allowed statuses.
- [ ] A rejected application displays a clear rejection reason.
- [ ] Status updates are possible through the secret-protected demo endpoint.
- [ ] Personal details and uploaded documents are not exposed by the tracking endpoint.
- [ ] There are no login or sign-up pages.
- [ ] There are no generated test cases or test suites.
- [ ] README setup instructions work on a fresh development machine.

**Copilot instruction:** Implement this specification end to end. Make sensible implementation decisions where details are not prescribed, but do not remove required features. Keep code readable and beginner-friendly, use clear names, and explain any important setup commands in the README. Do not replace backend functionality with frontend mock data.
