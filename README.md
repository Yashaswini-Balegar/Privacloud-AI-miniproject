# Priva Cloud AI

**Privacy-aware document storage, PII detection, image redaction, and controlled file sharing.**

Priva Cloud AI is a full-stack web application for storing supported document images, detecting selected personal information, reviewing a redacted copy, and sharing a document through a time-limited recipient verification flow. The current frontend uses a teal-and-white visual theme.

> **Project version:** 1.6.0 (see [`VERSION`](./VERSION))<br>
> **Author / project owner:** Yashaswini Balegar
> **Repository:** [Privacloud-AI-miniproject](https://github.com/Yashaswini-Balegar/Privacloud-AI-miniproject)

## Abstract

Documents often contain personal identifiers that should not be exposed when files are shared. Priva Cloud AI combines image upload, server-side OCR, pattern-based detection, image redaction, and recipient verification in one application. The original image remains in the owner's storage; when sensitive regions are found, the backend creates a separate masked image. A share link is associated with a recipient email, expires according to the scan risk level, and is intended for one-time download after email and OTP verification.

## Problem Statement

Finding and obscuring sensitive values in a document before sharing it is manual and error-prone. A forwarded or long-lived link can also expose information to unintended recipients. The project explores an application workflow that helps users identify selected information in document images and limits access to a shared copy.

## Proposed Solution

The browser client communicates with an Express API. The API accepts JPG/JPEG/PNG files, preprocesses them with Sharp, extracts text and bounding boxes with Tesseract.js, and checks for supported Indian identifiers using regular expressions. It stores scan metadata and produces a separate redacted PNG when sensitive regions are detected. Sharing uses a hashed random token, recipient email matching, an emailed six-digit OTP, a risk-based expiry time, and a one-time download state.

## Features

- Email/password sign-up and login, with Supabase Auth or the local fallback store depending on backend configuration.
- Image upload for JPG, JPEG, and PNG, with a 25 MB per-file limit and a configurable per-user quota (10 GB by default).
- OCR and pattern-based detection for Aadhaar, PAN, Indian mobile phone numbers, and email addresses.
- Risk classification and share-link TTLs: HIGH (5 minutes), MEDIUM (10 minutes), LOW (15 minutes), and NONE (15 minutes).
- Separate image redaction output; the original upload is not overwritten by the masking service.
- Vault file listing, filtering, preview, and deletion.
- Owner-facing privacy analysis and a security activity view.
- Recipient email matching and six-digit OTP verification for the transfer flow.
- Time-limited share links with revoke and one-time download handling.
- Dashboard and analytics views.
- Supabase-backed storage/database mode and a local JSON/blob fallback for standalone development.

## Technologies

| Area | Technologies |
|---|---|
| Frontend | React 18, React Router 6, Vite 6, Tailwind CSS 3, Lucide React, Recharts |
| Backend | Node.js (Node 20 in the Docker image), Express 4 |
| Image and OCR | Sharp, Tesseract.js, bundled English trained data (`backend/eng.traineddata`) |
| Authentication / persistence | Supabase JS client, Supabase Auth/PostgreSQL/Storage when configured; local JSON/blob store otherwise |
| Email | Nodemailer with optional SMTP configuration |
| Upload and API middleware | Multer, Helmet, CORS, express-rate-limit, dotenv |
| Database schema | PostgreSQL schema and RLS policies in `supabase/schema.sql` |
| Tests | Node.js built-in test runner (`node:test`) |
| Deployment configuration | Render (`render.yaml`, `backend/Dockerfile`) and Vercel (`vercel.json`) |

`pdf-parse` and `backend/src/services/pdfService.js` are present, but the active upload middleware accepts JPG/JPEG/PNG images only.

## System Architecture

```text
Browser
  React + Vite SPA
  Pages, components, AuthContext
        |
        | HTTP /api/* (Vite proxy in development)
        v
  Express API (Node.js)
  Routes -> Controllers -> Services / Utilities
        |
        +---------------------+
        |                     |
        v                     v
  Supabase mode         Local fallback mode
  Auth, PostgreSQL,     backend/.local_storage/
  Storage bucket        db.json and blob files
```

In development, Vite serves the frontend on port `5173` and proxies `/api` requests to `http://localhost:5000`. `VITE_API_BASE_URL` can be set for a different API origin. The backend listens on `PORT` (default `5000`).

### Main request flow

1. A user signs in and selects a supported image.
2. The frontend submits the image to the backend upload endpoint.
3. The backend stores the original image, runs OCR and PII detection, and stores the resulting metadata.
4. If sensitive regions are detected, the backend composites opaque masks into a separate PNG.
5. The owner reviews the file and can create a share for a recipient email.
6. The recipient follows the transfer link, verifies the email and OTP, then requests the one-time download.

## Database and Storage

When Supabase is configured, the backend uses Supabase for authentication integration, PostgreSQL data, and object storage. Apply [`supabase/schema.sql`](./supabase/schema.sql) in the Supabase SQL editor and create a **private** Storage bucket named `privacloud-storage` (or set another name with `SUPABASE_STORAGE_BUCKET`).

The schema defines:

- `public.files` — file metadata, storage paths, scan state, detected counts, and risk information.
- `public.shares` — hashed share tokens, recipient email, OTP metadata, short-lived OTP verification credential hashes, expiry, and share state.
- `public.security_events` — protected Layer 2 events, independent of user-managed history.
- `public.personal_activity_history` — user-isolated Layer 1 activity records with archive state and RLS policies.
- Row-level security policies for the tables and a `claim_share_download` PostgreSQL function.

For an existing deployment, apply the current schema before deploying the updated backend. Its additive columns and constraint/function updates preserve existing rows. The recipient download endpoint now requires the short-lived credential returned only after OTP verification, as well as a one-time share claim.

The backend selects Supabase database and storage mode only when both `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are configured. `SUPABASE_ANON_KEY` can be used by the backend Auth client but does not enable cloud database or storage mode by itself. Keep the service-role key on the backend only; never put it in a `VITE_*` variable or browser code.

Without Supabase configuration, `LocalStoreFallback` persists records in `backend/.local_storage/db.json` and uploaded blobs in `backend/.local_storage/blobs/`. This mode is intended for local development and is not a substitute for production database/storage configuration.

## Installation and Local Development

### Prerequisites

- Node.js 20 or newer is recommended (the Docker image uses Node 20).
- npm.
- Optional: a Supabase project and SMTP account for cloud persistence and real email delivery.

### Install dependencies

Run in separate terminals or from the repository root:

```sh
cd backend
npm install
```

```sh
cd frontend
npm install
```

`package-lock.json` files are included, so `npm ci` can be used instead for reproducible installs.

### Configure environment

Copy the templates, then replace placeholders locally. Do not commit the resulting `.env` files.

Windows PowerShell:

```powershell
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env
```

macOS / Linux:

```sh
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

The root `.env.example` is a combined reference. The backend reads `backend/.env` when started from the `backend` directory; Vite reads `frontend/.env` when started from `frontend`.

For local development, set `JWT_SECRET` to a unique random value with at least 32 characters. To keep the one-click demo login enabled, set `DEMO_LOGIN_ENABLED=true` and set `DEMO_PASSWORD` to a unique password of at least 16 characters. The demo password stays in the backend `.env`; it is never included in the frontend bundle. Demo login is disabled by default in the committed template and should remain disabled in production.

Generate random values locally with Node.js, then put the output in `backend/.env`:

```sh
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"
```

Use the first output for `JWT_SECRET` and the second for `DEMO_PASSWORD`. Do not paste either value into source code, frontend variables, or committed files.

#### Backend variables

| Variable | Purpose |
|---|---|
| `PORT` | Express listening port; defaults to `5000`. |
| `NODE_ENV` | Runtime environment. |
| `FRONTEND_URL` | Frontend origin used when constructing share URLs. |
| `CORS_ORIGINS` | Optional comma-separated additional frontend origins allowed to call the API. |
| `USER_QUOTA_GB` | Local/configured per-user quota in GB; defaults to `10`. |
| `JWT_SECRET` | Required unique secret (at least 32 characters) for HMAC-signed local session tokens. |
| `DEMO_LOGIN_ENABLED` | Set to `true` to enable the local demo shortcut; otherwise demo login is disabled. |
| `DEMO_PASSWORD` | Unique demo-account password (at least 16 characters); used only by the backend. |
| `SUPABASE_URL` | Supabase project URL. |
| `SUPABASE_SERVICE_ROLE_KEY` | Backend-only Supabase service key. Keep private. |
| `SUPABASE_ANON_KEY` | Optional public key used by the Supabase Auth client when cloud mode is configured; it does not enable backend database or storage mode by itself. |
| `SUPABASE_STORAGE_BUCKET` | Storage bucket name; defaults to `privacloud-storage`. |
| `SMTP_SERVICE` | Optional Nodemailer service identifier (for example, Gmail). |
| `SMTP_HOST`, `SMTP_PORT` | Optional custom SMTP host and port. |
| `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Optional email delivery credentials and sender. Keep credentials private. |

#### Frontend variables

| Variable | Purpose |
|---|---|
| `VITE_API_BASE_URL` | API base URL; defaults to `/api` (proxied to the local backend by Vite). |
| `VITE_SUPABASE_URL` | Supabase project URL for the frontend client. |
| `VITE_SUPABASE_ANON_KEY` | Supabase anon/public key for the frontend client; never use a service-role key here. |

Environment values shown in the example files are placeholders. Add real credentials only to local ignored `.env` files or the relevant deployment provider's secret configuration.

### Run the application

Terminal 1 — backend:

```sh
cd backend
npm run dev
```

For a non-watch run:

```sh
cd backend
npm start
```

Terminal 2 — frontend:

```sh
cd frontend
npm run dev
```

Open `http://localhost:5173`. The backend health endpoint is `http://localhost:5000/health`.

### Build the frontend

```sh
cd frontend
npm run build
```

Vite writes the production bundle to `frontend/dist/`.

### Run backend tests

```sh
cd backend
npm test
```

The test files are under `backend/tests/` and use Node's built-in test runner.

### Generate sample images

```sh
node sample-data/generate_sample_docs.js
```

This script writes the synthetic sample images in `sample-data/`.

## API Overview

The API is mounted in [`backend/src/app.js`](./backend/src/app.js).

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/health` | Backend health information. |
| `POST` | `/api/auth/signup` | Create an account. |
| `POST` | `/api/auth/login` | Authenticate and return a session token. |
| `POST` | `/api/auth/demo-login` | Sign in to the configured demo account when demo login is enabled. |
| `POST` | `/api/auth/forgot-password` | Request password recovery OTP (local mode) or recovery email link (Supabase mode). |
| `POST` | `/api/auth/verify-reset-otp` | Verify 6-digit password recovery OTP and issue a short-lived reset token. |
| `POST` | `/api/auth/reset-password` | Complete password recovery with a verified reset token / OTP / recovery token. |
| `POST` | `/api/auth/change-password` | Change the authenticated user's password after verifying the current password. |
| `GET` | `/api/auth/me` | Return the authenticated user. |
| `POST` | `/api/upload`, `/api/files/upload`, `/api/files` | Upload a supported image. |
| `GET` | `/api/files` | List the current user's files and quota. |
| `GET`, `DELETE` | `/api/files/:id` | Read or delete file metadata and stored content. |
| `POST` | `/api/scan/:id` | OCR, detect selected PII, and create a masked image when applicable. |
| `GET` | `/api/scan/:id/masked`, `/api/scan/:id/original` | Retrieve masked or owner-only original previews. |
| `POST`, `GET` | `/api/share/:id`, `/api/shares` | Create or list recipient shares. |
| `POST` | `/api/share/:id/revoke` | Revoke a share. |
| `GET` | `/api/analytics/summary` | Return dashboard/security-event summary data. |
| `GET` | `/api/transfer/:token` | Inspect a public transfer link. |
| `POST` | `/api/transfer/:token/request-otp` | Validate recipient email and request an OTP. |
| `POST` | `/api/transfer/:token/verify-otp` | Verify the recipient OTP. |
| `POST` | `/api/transfer/:token/download` | Require the OTP-verification credential, then claim and download the shared content. |
| `GET` | `/api/audit/personal` | Read the authenticated user's active or archived history. |
| `PATCH`, `DELETE` | `/api/audit/personal/:id` | Restore/archive or delete the authenticated user's personal event. |
| `DELETE` | `/api/audit/personal` | Clear the authenticated user's selected history scope. |
| `GET` | `/api/audit/personal/export` | Export the authenticated user's history as CSV or PDF. |
| `GET` | `/api/audit/protected` | Read the authenticated user's protected security evidence. |

## Security and Privacy Notes

- Uploaded content is buffered in memory by Multer before being saved to the configured storage backend.
- The masking service creates a separate PNG; it does not overwrite the source image.
- OCR output is used to locate candidate regions; the scanner returns counts, risk metadata, and bounding boxes to the scan controller.
- Share tokens are generated from random bytes and hashed before storage. OTPs are time-limited and validated by the transfer flow.
- Helmet, CORS configuration, and an API rate limiter are configured in the Express application.
- Supabase RLS policies are defined in the schema. Keep service-role credentials server-side and use a private storage bucket.
- The local JSON/blob fallback is for development. Configure Supabase and secure deployment secrets for hosted use.

Security behavior depends on deployment configuration and should be reviewed before production use. Do not commit secrets, real user files, or local storage data.

## Repository Structure

```text
PrivaCloud-AI/
├── .agent/
│   └── workflows/                   # Project workflow commands
├── .agents/
│   ├── agents/                      # Project agent definitions
│   └── skills/                      # Project workflow skills
├── .gemini/
│   └── GEMINI.md
├── .gsd/
│   ├── examples/
│   └── templates/
├── .env.example                     # Combined placeholder reference
├── .gitignore
├── GSD-STYLE.md
├── PROJECT_RULES.md
├── README.md
├── VERSION
├── adapters/
│   ├── CLAUDE.md
│   ├── GEMINI.md
│   └── GPT_OSS.md
├── backend/
│   ├── .env.example
│   ├── Dockerfile
│   ├── eng.traineddata
│   ├── package.json
│   ├── package-lock.json
│   ├── src/
│   │   ├── app.js
│   │   ├── server.js
│   │   ├── config/
│   │   │   └── supabase.js
│   │   ├── controllers/
│   │   │   ├── analyticsController.js
│   │   │   ├── auditController.js
│   │   │   ├── authController.js
│   │   │   ├── fileController.js
│   │   │   ├── scanController.js
│   │   │   ├── shareController.js
│   │   │   └── transferController.js
│   │   ├── middleware/
│   │   │   ├── authMiddleware.js
│   │   │   └── uploadMiddleware.js
│   │   ├── routes/
│   │   │   ├── analyticsRoutes.js
│   │   │   ├── auditRoutes.js
│   │   │   ├── authRoutes.js
│   │   │   ├── fileRoutes.js
│   │   │   ├── scanRoutes.js
│   │   │   ├── shareRoutes.js
│   │   │   └── transferRoutes.js
│   │   ├── services/
│   │   │   ├── auditService.js
│   │   │   ├── emailService.js
│   │   │   ├── maskingService.js
│   │   │   ├── ocrService.js
│   │   │   ├── pdfService.js
│   │   │   ├── scannerService.js
│   │   │   └── shareService.js
│   │   └── utils/
│   │       ├── authUtils.js
│   │       └── patterns.js
│   └── tests/
│       ├── auth_password.test.js
│       ├── dual_layer_audit.test.js
│       ├── extreme_master.test.js
│       ├── masking.test.js
│       ├── ocr_integration.test.js
│       ├── patterns.test.js
│       ├── pdf.test.js
│       └── share.test.js
├── docs/
│   ├── DEMO_SCRIPT.md
│   ├── DEPLOYMENT_GUIDE.md
│   ├── PRESENTATION_OUTLINE.md
│   ├── PROJECT_REPORT.md
│   └── VIVA_PREP.md
├── frontend/
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   ├── package-lock.json
│   ├── postcss.config.js
│   ├── tailwind.config.js
│   ├── vercel.json
│   ├── vite.config.js
│   └── src/
│       ├── App.jsx
│       ├── main.jsx
│       ├── index.css
│       ├── components/
│       │   ├── ErrorBoundary.jsx
│       │   ├── Header.jsx
│       │   ├── RiskBadge.jsx
│       │   └── Sidebar.jsx
│       ├── context/
│       │   └── AuthContext.jsx
│       ├── pages/
│       │   ├── AccountSettings.jsx
│       │   ├── Analytics.jsx
│       │   ├── Dashboard.jsx
│       │   ├── Login.jsx
│       │   ├── MyFiles.jsx
│       │   ├── PrivacyAnalysis.jsx
│       │   ├── SecureSharing.jsx
│       │   ├── SecurityActivity.jsx
│       │   ├── TransferPage.jsx
│       │   └── UploadScan.jsx
│       └── services/
│           ├── api.js
│           └── supabaseClient.js
├── model_capabilities.yaml
├── render.yaml
├── sample-data/
│   ├── generate_sample_docs.js
│   ├── sample_cert_low_risk.png
│   ├── sample_identity_high_risk.png
│   └── sample_pan_medium_risk.png
├── scripts/                         # Search, setup, and validation scripts
├── supabase/
│   └── schema.sql
└── vercel.json
```

The repository also includes the individual workflow, agent, skill, example, and template files under `.agent/`, `.agents/`, and `.gsd/`.

## Deployment Configuration

- [`render.yaml`](./render.yaml) configures the backend service with `backend/` as its root directory.
- [`backend/Dockerfile`](./backend/Dockerfile) builds the API container on Node 20 Alpine.
- [`vercel.json`](./vercel.json) and [`frontend/vercel.json`](./frontend/vercel.json) provide frontend build/rewrite configuration.
- See [`docs/DEPLOYMENT_GUIDE.md`](./docs/DEPLOYMENT_GUIDE.md) for deployment steps. Add actual secrets only in the deployment provider's environment settings.

## Possible Future Enhancements

These are ideas, not features currently claimed by this repository:

- Add automated CI checks for frontend builds and backend tests.
- Expand accessible UI testing and responsive visual regression coverage.
- Add additional document formats only after designing and testing a safe processing pipeline.
- Add operational monitoring and documented production key-rotation procedures.
- Review the local fallback storage mode for any deployment beyond local development.

## Project Information

- **Name:** Priva Cloud AI
- **Version:** 1.6.0
- **Author / project owner:** Yashaswini Balegar
- **License:** No license file is currently included. Contact the project owner before reuse or redistribution.
