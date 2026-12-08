# Privacloud AI – Secure File Vault

> **Privacy-Aware Cloud Storage, Automatic PII Masking & One-Time Secure File Sharing**  
> **Version:** `1.6.0` (from `VERSION`)

**Privacloud AI – Secure File Vault** is a full-stack web application built with **React + Vite + Tailwind CSS** on the frontend and **Node.js + Express + Sharp + Tesseract.js + Nodemailer + Supabase** on the backend. It allows users to upload document images (`JPG`/`JPEG`/`PNG`), automatically scan them with OCR and regular expressions for sensitive Indian Personal Identifiable Information (**Aadhaar**, **PAN**, **Phone**, **Email**), generate a separate permanently redacted (black-masked) PNG copy while keeping the original private, and share the masked copy through a time-limited, single-use link protected by recipient email matching and a 6-digit email OTP.

---

## Table of Contents

1. [How the Project Works (Beginner-Friendly Step-by-Step)](#1-how-the-project-works-beginner-friendly-step-by-step)
2. [Technologies & Installed Dependencies](#2-technologies--installed-dependencies)
3. [System Architecture & Component Communication](#3-system-architecture--component-communication)
4. [Complete Folder & File Structure](#4-complete-folder--file-structure)
5. [Detailed Feature Breakdown](#5-detailed-feature-breakdown)
   - [Authentication (Signup, Login & Session Handling)](#51-authentication-signup-login--session-handling)
   - [File Upload & Private Storage](#52-file-upload--private-storage)
   - [OCR & Sensitive Information (PII) Detection](#53-ocr--sensitive-information-pii-detection)
   - [Risk Classification & Expiry Policy](#54-risk-classification--expiry-policy)
   - [Permanent Pixel-Level Image Masking](#55-permanent-pixel-level-image-masking)
   - [Secure One-to-One Sharing, Email Verification & OTP](#56-secure-one-to-one-sharing-email-verification--otp)
   - [Security Activity Audit Log & Dashboard Metrics](#57-security-activity-audit-log--dashboard-metrics)
6. [Database Configuration & Dual Storage Mode](#6-database-configuration--dual-storage-mode)
7. [API Routes Reference](#7-api-routes-reference)
8. [Installation, Configuration & Running Locally](#8-installation-configuration--running-locally)
9. [Automated Tests & Verification Notes](#9-automated-tests--verification-notes)
10. [Existing Codebase Observations & Unwired/Legacy Files](#10-existing-codebase-observations--unwiredlegacy-files)

---

## 1. How the Project Works (Beginner-Friendly Step-by-Step)

If you are presenting this project in a college evaluation or viva, here is the exact lifecycle of a document inside **Privacloud AI – Secure File Vault** from start to finish:

1. **User Logs In or Signs Up (`/login`)**
   - The user opens the React app, sees the animated cosmic starfield login page, and either creates an account, logs in with email and password, or clicks **Fast Demo Login** (which logs in using the seeded demo account `security.officer@privacloud.ai`).
2. **User Uploads a Document Image (`/upload`)**
   - The user drags and drops (or browses for) a `.jpg`, `.jpeg`, or `.png` image (up to **25 MB**). PDF files are rejected on both the frontend and backend.
   - The backend stores the original image untouched in private storage (`<userId>/<fileId>-<safeName>`) and creates a file record with `scan_status: 'PENDING'`.
3. **Automatic OCR & Sensitive Data Scan (`POST /api/scan/:id`)**
   - Immediately after upload, the frontend calls the scan endpoint.
   - The backend preprocesses the image using **Sharp** (upscales to at least 1800px wide, converts to grayscale, normalizes contrast, sharpens) and passes it to **Tesseract.js** (`eng` language data) to extract text and word/line bounding boxes.
   - The scanner checks the extracted text against Indian PII regex patterns (Aadhaar, PAN, Phone, Email) and assigns a strict priority risk level: **HIGH** (Aadhaar/PAN -> 5 min link expiry), **MEDIUM** (Phone -> 10 min expiry), **LOW** (Email -> 15 min expiry), or **NONE**.
   - **No raw sensitive text** (such as the actual Aadhaar or PAN number) is stored in the database—only category counts and risk levels.
4. **Automatic Redaction / Masking (`maskingService.js`)**
   - If sensitive data and bounding boxes are detected, the backend draws solid black (`#000000`) SVG rectangles (with `+4px` safety padding and a dashed red border) at the exact coordinates of the detected PII and composites them permanently into a **separate PNG file** (`<userId>/masked-<fileId>.png`).
   - The original uploaded image stays completely unmodified in the owner's private vault.
5. **Owner Reviews the Original vs. Masked Copy (`/privacy-analysis` and `/files`)**
   - The owner can view the **Vault Original** (owner-only endpoint) side-by-side with the **Opaque Redacted Copy** before sharing.
6. **Owner Creates a One-to-One Share Link (`/shares`)**
   - The owner picks a document and enters **one authorized recipient email address**.
   - The backend generates a 256-bit random token, stores only its **SHA-256 hash**, calculates the link expiration time from the file's risk level (`5m`, `10m`, or `15m`), and emails the transfer link (`/transfer/:token`) via **Nodemailer** (or logs it in mock console mode if SMTP is not configured).
7. **Recipient Verifies Email & 6-Digit OTP (`/transfer/:token`)**
   - The recipient opens the share link and enters their email address. If it does not match the authorized email, the server returns `403 Access Denied` and logs `ACCESS_DENIED`.
   - When the email matches, the server generates a **6-digit OTP** (valid for 5 minutes, hashed with SHA-256, max 5 failed attempts) and emails it to the recipient (or returns `dev_otp` in local mock SMTP mode for testing).
   - Once the OTP is verified, the share becomes `VERIFIED`.
8. **Single-Use Download & Link Destruction**
   - The recipient clicks download. The backend immediately marks the share as `USED` and streams **only the masked copy** (`storage_path_masked`, or `storage_path_original` if the document was clean and had no sensitive data).
   - Any subsequent attempt to reuse, inspect, or download from that link—or access an expired or revoked link—is rejected with **HTTP 410 Gone**.
9. **Audit Trail (`/activity`)**
   - Every major action (`FILE_UPLOAD`, `SCAN_COMPLETED`, `MASK_CREATED`, `SHARE_CREATED`, `SHARE_REVOKED`, `OTP_REQUESTED`, `OTP_VERIFIED`, `OTP_REJECTED`, `DOWNLOAD_COMPLETED`, `ACCESS_DENIED`, `LINK_EXPIRED`) is recorded in `security_events`.

---

## 2. Technologies & Installed Dependencies

### Backend (`backend/package.json` — `"name": "privacloud-backend"`, ES Modules)

| Package | Version | Purpose in This Project |
| :--- | :--- | :--- |
| `express` | `^4.21.2` | REST API server, routing, and error handling |
| `@supabase/supabase-js` | `^2.49.1` | Connects to Supabase Auth, PostgreSQL database, and Storage bucket when configured |
| `tesseract.js` | `^5.1.1` | Server-side Optical Character Recognition (OCR) using `backend/eng.traineddata` |
| `sharp` | `^0.33.5` | Image preprocessing for OCR (resize, grayscale, normalize, sharpen) and SVG-to-PNG pixel masking |
| `multer` | `^1.4.5-lts.1` | Handles `multipart/form-data` uploads in RAM (`memoryStorage()`) with a 25 MB limit |
| `nodemailer` | `^10.6.1` | Sends share invitation and 6-digit OTP emails via SMTP (with console/mock fallback) |
| `helmet` | `^8.0.0` | Sets security HTTP headers (`crossOriginResourcePolicy: false` for preview images) |
| `cors` | `^2.8.5` | Enables cross-origin API requests (`origin: true`, `credentials: true`) |
| `express-rate-limit` | `^7.5.0` | Limits `/api/` routes to 300 requests per 15-minute window |
| `dotenv` | `^16.4.7` | Loads environment variables from `.env` |
| `pdf-parse` | `^2.4.5` | Used by `backend/src/services/pdfService.js` and `backend/tests/pdf.test.js` (not used on active image-only upload routes) |

### Frontend (`frontend/package.json` — `"name": "privacloud-frontend"`, ES Modules)

| Package | Version | Purpose in This Project |
| :--- | :--- | :--- |
| `react` / `react-dom` | `^18.3.1` | UI rendering and component state |
| `react-router-dom` | `^6.28.1` | Client-side routing (`/login`, `/`, `/files`, `/upload`, `/privacy-analysis`, `/shares`, `/activity`, `/analytics`, `/transfer/:token`) |
| `lucide-react` | `^1.16.0` | Icons used across sidebar, upload, DLP view, sharing, and activity pages |
| `recharts` | `^2.15.0` | Chart library imported in `frontend/src/pages/Analytics.jsx` |
| `@supabase/supabase-js` | `^2.49.1` | Initializes optional frontend Supabase client (`frontend/src/services/supabaseClient.js`) |
| `vite` | `^6.0.7` | Dev server (port `5173` with `/api` proxy to `http://localhost:5000`) and production bundler |
| `tailwindcss` | `^3.4.17` | Cosmic dark theme utility styling (`tailwind.config.js`, `index.css`) |

---

## 3. System Architecture & Component Communication

```text
+-------------------------------------------------------------------+
|                     React Frontend (Vite :5173)                   |
|  Login / ProtectedLayout (Sidebar + Header) / TransferPage        |
|  AuthContext (sessionStorage) -> frontend/src/services/api.js     |
+---------------------------------+---------------------------------+
                                  | HTTP/REST (/api/* proxy or VITE_API_BASE_URL)
                                  v
+-------------------------------------------------------------------+
|                 Express Backend API (Node.js :5000)               |
|  Middleware: helmet, cors, express-rate-limit, requireAuth, multer|
|                                                                   |
|  Routes -> Controllers -> Services & Utils:                       |
|   - /api/auth/*      -> authController     -> authUtils           |
|   - /api/upload      -> fileController                            |
|   - /api/files/*     -> fileController                            |
|   - /api/scan/*      -> scanController     -> scannerService      |
|                                               -> ocrService       |
|                                               -> maskingService   |
|   - /api/share(s)/*  -> shareController    -> emailService        |
|   - /api/transfer/*  -> transferController -> emailService        |
|   - /api/analytics/* -> analyticsController                       |
+---------------------------------+---------------------------------+
                                  |
             +--------------------+--------------------+
             | (If SUPABASE_URL & key configured)      | (Otherwise: Offline Fallback)
             v                                         v
+----------------------------------+    +----------------------------------+
| Supabase Cloud                   |    | LocalStoreFallback               |
| - Supabase Auth                  |    | - backend/.local_storage/db.json |
| - PostgreSQL (files, shares,     |    | - backend/.local_storage/blobs/  |
|   security_events)               |    |   (hex-encoded file paths)       |
| - Storage Bucket                 |    | - Seeded demo users              |
+----------------------------------+    +----------------------------------+
```

### How Frontend and Backend Communicate
- In development, `frontend/vite.config.js` proxies `/api` requests to `http://localhost:5000`. In production or custom setups, `frontend/src/services/api.js` reads `import.meta.env.VITE_API_BASE_URL || '/api'`.
- Authenticated requests attach `Authorization: Bearer <token>` (or `x-demo-user-id` if no token is present) from `sessionStorage`.
- Preview `<img>` tags cannot set custom `Authorization` headers, so `api.getMaskedPreviewUrl(id)` and `api.getOriginalPreviewUrl(id)` append `?token=...` (or `?demoUserId=...`) as query parameters, which `backend/src/middleware/authMiddleware.js` accepts.
- Public recipient pages (`/transfer/:token`) call `/api/transfer/:token*` without any login token.

---

## 4. Complete Folder & File Structure

```text
CloudyAI/
├── .env.example                     # Root reference environment variables
├── .gitignore                       # Ignores node_modules, .env, dist, .local_storage
├── VERSION                          # Current version string (1.6.0)
├── render.yaml                      # Render deployment config for backend
├── vercel.json                      # Root Vercel SPA rewrite & frontend build config
├── supabase/
│   └── schema.sql                   # PostgreSQL schema, indexes, RLS policies, claim_share_download RPC
├── sample-data/
│   ├── generate_sample_docs.js      # Sharp script that generates 3 synthetic sample PNGs
│   ├── sample_identity_high_risk.png
│   ├── sample_pan_medium_risk.png
│   └── sample_cert_low_risk.png
├── docs/                            # Academic report, presentation outline, viva prep, demo & deploy guides
│   ├── DEMO_SCRIPT.md
│   ├── DEPLOYMENT_GUIDE.md
│   ├── PRESENTATION_OUTLINE.md
│   ├── PROJECT_REPORT.md
│   └── VIVA_PREP.md
├── backend/
│   ├── .env.example                 # Backend environment template (PORT, Supabase, SMTP)
│   ├── Dockerfile                   # Node 20 Alpine container with sharp build tools
│   ├── eng.traineddata              # Tesseract English OCR trained model data
│   ├── package.json                 # Backend dependencies & scripts
│   ├── src/
│   │   ├── server.js                # Boots Express app on PORT (default 5000) & logs storage mode
│   │   ├── app.js                   # Express middleware, rate limiter, health check, route mounting
│   │   ├── config/
│   │   │   └── supabase.js          # Supabase client + LocalStoreFallback + quota constants (10 GB / 25 MB)
│   │   ├── middleware/
│   │   │   ├── authMiddleware.js    # Validates Bearer/query token (HMAC or Supabase) & demo headers
│   │   │   └── uploadMiddleware.js  # Multer memoryStorage; enforces JPG/JPEG/PNG and 25 MB limit
│   │   ├── utils/
│   │   │   ├── authUtils.js         # PBKDF2-SHA512 password hashing & HMAC-SHA256 session tokens
│   │   │   └── patterns.js          # PII regexes, calculateRisk, calculateExpiry, token/OTP hashing
│   │   ├── services/
│   │   │   ├── ocrService.js        # Sharp preprocessing + Tesseract.js OCR with scaled bounding boxes
│   │   │   ├── scannerService.js    # Combines OCR output, PII regexes, Aadhaar triple detection & risk scoring
│   │   │   ├── maskingService.js    # Sharp SVG solid-black pixel redaction into a separate PNG copy
│   │   │   ├── emailService.js      # Nodemailer SMTP / mock console dispatch for share links & OTPs
│   │   │   ├── pdfService.js        # Legacy/standalone PDF parsing & raster fallback (unused by image upload route)
│   │   │   └── shareService.js      # Legacy/alternate share helper (unused by shareRoutes.js)
│   │   ├── controllers/
│   │   │   ├── authController.js    # signup, login, me (Supabase Auth or LocalStoreFallback)
│   │   │   ├── fileController.js    # uploadFile, listFiles, getFile, deleteFile + quota enforcement
│   │   │   ├── scanController.js    # scanFile, getMaskedPreview, getOriginalPreview
│   │   │   ├── shareController.js   # createShare, revokeShare, listShares
│   │   │   ├── transferController.js# getTransferInfo, requestOtp, verifyOtp, downloadMaskedFile
│   │   │   └── analyticsController.js # getAnalyticsSummary (KPIs, counts, security_events)
│   │   └── routes/
│   │       ├── authRoutes.js        # /api/auth/*
│   │       ├── fileRoutes.js        # /api/files/*
│   │       ├── scanRoutes.js        # /api/scan/*
│   │       ├── shareRoutes.js       # /api/share/* and /api/shares/*
│   │       ├── transferRoutes.js    # /api/transfer/*
│   │       └── analyticsRoutes.js   # /api/analytics/*
│   └── tests/
│       ├── extreme_master.test.js   # 26-test core verification suite
│       ├── masking.test.js          # Sharp pixel masking verification tests
│       ├── ocr_integration.test.js  # OCR + masking integration test
│       ├── patterns.test.js         # Pattern & legacy risk-scoring tests
│       ├── pdf.test.js              # PDF service tests
│       └── share.test.js            # Legacy shareService tests
└── frontend/
    ├── .env.example                 # VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, VITE_API_BASE_URL
    ├── index.html                   # Dark theme HTML shell (Privacloud AI – Secure File Vault)
    ├── package.json                 # Frontend dependencies & Vite scripts
    ├── postcss.config.js            # Tailwind + Autoprefixer
    ├── tailwind.config.js           # Custom cosmic/violet/cyan theme palette
    ├── vercel.json                  # SPA rewrite to /index.html
    ├── vite.config.js               # Vite server & /api proxy to localhost:5000
    └── src/
        ├── main.jsx                 # React root wrapped in ErrorBoundary
        ├── App.jsx                  # Router, ProtectedLayout, and page route definitions
        ├── index.css                # Tailwind layers, glassmorphic utilities, radar animation
        ├── context/
        │   └── AuthContext.jsx      # Auth state, sessionStorage persistence, login/signup/logout
        ├── services/
        │   ├── api.js               # Fetch wrapper & endpoint helpers
        │   └── supabaseClient.js    # Optional Supabase JS client
        ├── components/
        │   ├── CosmicBackground.jsx # HTML5 Canvas animated starfield
        │   ├── ErrorBoundary.jsx    # React error fallback UI
        │   ├── Header.jsx           # Search input, Zero-Plaintext badge, Upload CTA
        │   ├── Sidebar.jsx          # Navigation links, storage quota meter, user profile/logout
        │   ├── RiskBadge.jsx        # HIGH (5m) / MEDIUM (10m) / LOW (15m) / NO PII badge
        │   ├── Navbar.jsx           # Legacy top navbar component (not mounted in App.jsx)
        │   ├── MaskedPreviewModal.jsx # Legacy preview modal (not mounted in active pages)
        │   └── ShareModal.jsx       # Legacy share modal (not mounted in active pages)
        └── pages/
            ├── Login.jsx            # Sign In / Create Account tabs + Fast Demo Login
            ├── Dashboard.jsx        # Vault overview, KPIs, recent files, activity feed, use-cases table
            ├── MyFiles.jsx          # Grid/list file vault, search, risk filter, delete
            ├── UploadScan.jsx       # Drag-and-drop upload, scan progress, entity counts, dual preview
            ├── PrivacyAnalysis.jsx  # Side-by-side / original-only / masked-only DLP inspection
            ├── SecureSharing.jsx    # 1-to-1 recipient email share generator & active shares table
            ├── SecurityActivity.jsx # Searchable, filterable security_events timeline
            ├── TransferPage.jsx     # Public recipient flow: email -> 6-digit OTP -> one-time download
            ├── Analytics.jsx        # Legacy Recharts analytics page (mounted on /analytics)
            └── Signup.jsx           # Standalone signup page (App.jsx routes /signup to Login.jsx)
```

---

## 5. Detailed Feature Breakdown

### 5.1 Authentication (Signup, Login & Session Handling)

- **What it does:** Registers new users, verifies credentials on login, maintains authenticated sessions in `sessionStorage`, and provides a one-click offline demo login (`security.officer@privacloud.ai` / `demo-vault-password`).
- **Why it is used:** Ensures each user's uploaded documents, masked copies, and sharing links are isolated to their own account (`user_id`).
- **How it works in this project:**
  - **Local Fallback Mode:** Passwords are salted with 16 random bytes and hashed using `crypto.pbkdf2Sync` (SHA-512, 100,000 iterations, 64-byte output) and verified with `crypto.timingSafeEqual`. Session tokens are JSON payloads (with a 7-day `exp`) signed with HMAC-SHA256 (`JWT_SECRET` or built-in fallback secret).
  - **Supabase Mode:** Calls `supabase.auth.signUp()` and `supabase.auth.signInWithPassword()`, and `authMiddleware.js` validates tokens via `supabase.auth.getUser(token)` (with HMAC fallback).
  - **Frontend:** `AuthContext.jsx` checks `sessionStorage` on startup (`api.getMe()`) and clears stale `localStorage` demo keys on load so fresh browser sessions land on `/login`.
- **Implementing files:**
  - Backend: [`backend/src/controllers/authController.js`](backend/src/controllers/authController.js), [`backend/src/utils/authUtils.js`](backend/src/utils/authUtils.js), [`backend/src/middleware/authMiddleware.js`](backend/src/middleware/authMiddleware.js), [`backend/src/routes/authRoutes.js`](backend/src/routes/authRoutes.js)
  - Frontend: [`frontend/src/context/AuthContext.jsx`](frontend/src/context/AuthContext.jsx), [`frontend/src/pages/Login.jsx`](frontend/src/pages/Login.jsx), [`frontend/src/pages/Signup.jsx`](frontend/src/pages/Signup.jsx)

---

### 5.2 File Upload & Private Storage

- **What it does:** Accepts image uploads (`.jpg`, `.jpeg`, `.png`), enforces per-file size limits (**25 MB**) and per-user vault quotas (**10 GB** by default, configurable via `USER_QUOTA_GB`), stores the original document in private storage, and supports listing and permanent deletion.
- **Why it is used:** Prevents unsupported file types (such as PDFs with hidden vector text layers) from entering the image pipeline and keeps user files isolated from public access.
- **How it works in this project:**
  - `UploadScan.jsx` validates file extension/MIME type, 25 MB limit, and remaining quota in the browser before posting `FormData` to `POST /api/upload`.
  - `uploadMiddleware.js` buffers the file in RAM (`multer.memoryStorage()`) with a 25 MB limit and rejects non-JPG/PNG files with `INVALID_FILE_TYPE`.
  - `fileController.js` generates a UUID `fileId`, builds `<userId>/<fileId>-<safeFilename>`, uploads to Supabase Storage or `LocalStoreFallback`, inserts a row into `files` (`scan_status: 'PENDING'`, `masking_status: 'NONE'`), and logs `FILE_UPLOAD` in `security_events`.
  - Deleting a file (`DELETE /api/files/:id`) removes both `storage_path_original` and `storage_path_masked` (and associated shares in local mode).
- **Implementing files:**
  - Backend: [`backend/src/middleware/uploadMiddleware.js`](backend/src/middleware/uploadMiddleware.js), [`backend/src/controllers/fileController.js`](backend/src/controllers/fileController.js), [`backend/src/routes/fileRoutes.js`](backend/src/routes/fileRoutes.js), [`backend/src/app.js`](backend/src/app.js)
  - Frontend: [`frontend/src/pages/UploadScan.jsx`](frontend/src/pages/UploadScan.jsx), [`frontend/src/pages/MyFiles.jsx`](frontend/src/pages/MyFiles.jsx)

---

### 5.3 OCR & Sensitive Information (PII) Detection

- **What it does:** Extracts text and exact pixel bounding boxes from uploaded document images and detects Indian sensitive personal identifiers: **Aadhaar**, **PAN**, **Phone**, and **Email**.
- **Why it is used:** Automates privacy discovery so users do not manually locate or redact sensitive fields before sharing documents.
- **How it works in this project:**
  1. `ocrService.js` reads image dimensions via `sharp`, upscales the width to `Math.max(1800, origWidth)` (recording `scaleFactor`), converts to grayscale, normalizes contrast, sharpens, and encodes to PNG.
  2. `tesseract.js` (`createWorker('eng')`) runs OCR on the enhanced image and returns lines and words with bounding boxes. Each bounding box is divided by `scaleFactor` to map back to the original image's coordinates.
  3. `scannerService.js` normalizes whitespace and runs `PII_PATTERNS` from `patterns.js`:
     - **Aadhaar:** `/(?:\b\d{4}[\s\-\.\/]{1,3}\d{4}[\s\-\.\/]{1,3}\d{4}\b|\b\d{12}\b|\b[xX\*•]{4}[\s\-\.\/]?[xX\*•]{4}[\s\-\.\/]?\d{4}\b)/g`
     - **PAN:** `/\b[A-Za-z]{5}[0-9]{4}[A-Za-z]\b/g`
     - **Phone:** `/(?:\+?91[\s\-]?)?[6-9]\d{4}[\s\-]?\d{5}\b|(?:\+?91[\s\-]?)?[6-9]\d{9}\b/g`
     - **Email:** `/\b[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}\b/g`
  4. It also scans consecutive 3-word sequences in every line for 4-digit/masked Aadhaar triples (e.g., `4532` `8910` `5621` or `XXXX` `XXXX` `1234`) and Aadhaar keyword lines (`aadhaar`, `aadhar`, `uidai`, `आधार`, `mera aadhaar` + 4 digits).
  5. Detected regions are collected as `detectedSensitiveBoxes` (word-level boxes when matched per token, triple-word union boxes for Aadhaar triples, or full line `block.bbox` fallback when a line match spans multiple tokens).
  6. Only category counts and risk metadata are persisted—raw PII strings remain in volatile memory only.
- **Implementing files:**
  - Backend: [`backend/src/services/ocrService.js`](backend/src/services/ocrService.js), [`backend/src/services/scannerService.js`](backend/src/services/scannerService.js), [`backend/src/utils/patterns.js`](backend/src/utils/patterns.js)

---

### 5.4 Risk Classification & Expiry Policy

- **What it does:** Classifies every scanned document into `HIGH`, `MEDIUM`, `LOW`, or `NONE` risk and strictly sets the share link Time-To-Live (TTL).
- **Why it is used:** High-impact government IDs require shorter link lifetimes than simple contact information to minimize exposure windows.
- **How it works in this project (`calculateRisk` & `calculateExpiry` in `patterns.js`):**

| Detected PII | Assigned `riskLevel` | Enforced Link TTL | Score Weights in `scannerService.js` |
| :--- | :--- | :--- | :--- |
| Aadhaar (`>= 1`) **or** PAN (`>= 1`) | `HIGH` | **5 minutes** | Aadhaar: 40 pts, PAN: 30 pts |
| Phone (`>= 1`, no Aadhaar/PAN) | `MEDIUM` | **10 minutes** | Phone: 10 pts |
| Email only (`>= 1`) | `LOW` | **15 minutes** | Email: 10 pts |
| None detected | `NONE` | **15 minutes** (default) | 0 pts |

- **Implementing files:**
  - Backend: [`backend/src/utils/patterns.js`](backend/src/utils/patterns.js), [`backend/src/services/scannerService.js`](backend/src/services/scannerService.js)
  - Frontend: [`frontend/src/components/RiskBadge.jsx`](frontend/src/components/RiskBadge.jsx)

---

### 5.5 Permanent Pixel-Level Image Masking

- **What it does:** Creates a separate redacted PNG copy of any document where sensitive data was detected, permanently hiding the detected regions while preserving the original file untouched in private storage.
- **Why it is used:** Prevents external recipients from reading or recovering hidden text (unlike CSS overlays or removable PDF annotations, solid pixels overwrite the underlying image data).
- **How it works in this project:**
  - In `scanController.js` (`POST /api/scan/:id`), if `scanResult.hasSensitiveData && scanResult.detectedSensitiveBoxes.length > 0`, it invokes `generateMaskedImage(fileBuffer, scanResult.detectedSensitiveBoxes)`.
  - `maskingService.js` reads the original image dimensions with `sharp`, adds `PADDING = 4` pixels around each bounding box (`x0, y0, width, height`), generates an SVG overlay with solid black rectangles (`fill="#000000" rx="3" ry="3"`) and dashed red borders (`stroke="#ef4444"`), and composites the SVG onto a new `.png()` buffer.
  - The masked copy is uploaded to `${userId}/masked-${id}.png`, the file record is updated with `storage_path_masked` and `masking_status: 'MASKED'`, and `MASK_CREATED` is logged.
  - `GET /api/scan/:id/masked` (and `/masked-preview`) serves `storage_path_masked` (falling back to `storage_path_original` only for clean files with no masked copy).
  - `GET /api/scan/:id/original` (and `/original-preview`) checks `user_id` ownership and serves `storage_path_original` only to the authenticated owner.
- **Implementing files:**
  - Backend: [`backend/src/services/maskingService.js`](backend/src/services/maskingService.js), [`backend/src/controllers/scanController.js`](backend/src/controllers/scanController.js), [`backend/src/routes/scanRoutes.js`](backend/src/routes/scanRoutes.js)
  - Frontend: [`frontend/src/pages/UploadScan.jsx`](frontend/src/pages/UploadScan.jsx), [`frontend/src/pages/PrivacyAnalysis.jsx`](frontend/src/pages/PrivacyAnalysis.jsx)

---

### 5.6 Secure One-to-One Sharing, Email Verification & OTP

- **What it does:** Lets a document owner issue a time-limited, single-use transfer link bound to one specific recipient email address and gated behind a 6-digit email OTP.
- **Why it is used:** Even if a share URL is forwarded or leaked, an unauthorized user cannot pass the email check or OTP challenge, and once downloaded once, the link self-destructs (`HTTP 410 Gone`).
- **How it works in this project:**
  1. **Share Creation (`POST /api/share/:id`):**
     - `shareController.js` validates `recipient_email`, verifies file ownership, calculates `expiresAt` via `calculateExpiry(file.risk_level)`, generates a 256-bit token (`crypto.randomBytes(32).toString('hex')`), stores only `SHA-256(token)` in `shares`, logs `SHARE_CREATED`, and calls `sendShareInvitationEmail`.
  2. **Link Inspection (`GET /api/transfer/:token`):**
     - Hashes the URL token, checks `REVOKED` (`410`), `USED` (`410`), and server clock expiration (`now > expires_at` -> updates status to `EXPIRED`, logs `LINK_EXPIRED`, returns `410`). Returns filename, risk level, remaining seconds, and a masked email hint (e.g., `y***5@gmail.com`).
  3. **Recipient Email Check & OTP Dispatch (`POST /api/transfer/:token/request-otp`):**
     - Compares submitted email against `share.authorized_email`. On mismatch, logs `ACCESS_DENIED` (`FAILURE`) and returns `403`.
     - On match, generates a 6-digit OTP (`crypto.randomInt(100000, 999999)`), hashes it with SHA-256 (`otp + ':privacloud-otp-salt'`), stores `otp_hash` with a 5-minute `otp_expires_at`, sets `status: 'OTP_PENDING'`, logs `OTP_REQUESTED`, and sends the email via `sendOtpEmail`. If SMTP credentials (`SMTP_USER`, `SMTP_PASS`) are not set, `emailService.js` logs the OTP to the backend terminal and returns `dev_otp` so the UI displays an Auto-Fill mock helper.
  4. **OTP Verification (`POST /api/transfer/:token/verify-otp`):**
     - Enforces link expiry (`410`), email match (`403`), OTP expiry (`400`), and max 5 attempts (`429`). Checks `hashOTP(otp) === share.otp_hash`. On mismatch, increments `otp_attempts` and logs `OTP_REJECTED`. On success, sets `status: 'VERIFIED'` and logs `OTP_VERIFIED`.
  5. **One-Time Masked Download (`POST /api/transfer/:token/download`):**
     - Rejects `USED` (`410`), non-`VERIFIED` (`403`), or expired (`410`) links.
     - Marks `status: 'USED'` and `used_at` (in Supabase, uses `.eq('status', 'VERIFIED')` as an optimistic concurrency guard), logs `DOWNLOAD_COMPLETED`, fetches `file.storage_path_masked || file.storage_path_original`, and sends it as `masked-<filename>.png`.
  6. **Revocation (`POST /api/share/:id/revoke`):**
     - Owner can revoke a share at any time (`status: 'REVOKED'`, logs `SHARE_REVOKED`).
- **Implementing files:**
  - Backend: [`backend/src/controllers/shareController.js`](backend/src/controllers/shareController.js), [`backend/src/controllers/transferController.js`](backend/src/controllers/transferController.js), [`backend/src/services/emailService.js`](backend/src/services/emailService.js), [`backend/src/routes/shareRoutes.js`](backend/src/routes/shareRoutes.js), [`backend/src/routes/transferRoutes.js`](backend/src/routes/transferRoutes.js)
  - Frontend: [`frontend/src/pages/SecureSharing.jsx`](frontend/src/pages/SecureSharing.jsx), [`frontend/src/pages/TransferPage.jsx`](frontend/src/pages/TransferPage.jsx)

---

### 5.7 Security Activity Audit Log & Dashboard Metrics

- **What it does:** Aggregates storage usage, file counts, risk distribution, PII entity counts, share statistics, and a filterable chronological audit trail of security events.
- **Why it is used:** Gives the owner visibility into every scan, redaction, share creation, failed access attempt, OTP challenge, and download.
- **How it works in this project:**
  - `analyticsController.js` (`GET /api/analytics/summary`) computes storage usage, `risk_distribution` (`HIGH`, `MEDIUM`, `LOW`, `NONE`), `pii_counts`, share counts (`total`, `active`, `used`, `revoked`, `expired`), and returns `security_events` (optionally filtered by `event_type` and `event_status`).
  - `Dashboard.jsx` renders KPI cards, recent files, recent activity, and a real-world use-cases table.
  - `SecurityActivity.jsx` renders the full timeline with search and event-type filter tabs.
- **Implementing files:**
  - Backend: [`backend/src/controllers/analyticsController.js`](backend/src/controllers/analyticsController.js), [`backend/src/routes/analyticsRoutes.js`](backend/src/routes/analyticsRoutes.js)
  - Frontend: [`frontend/src/pages/Dashboard.jsx`](frontend/src/pages/Dashboard.jsx), [`frontend/src/pages/SecurityActivity.jsx`](frontend/src/pages/SecurityActivity.jsx)

---

## 6. Database Configuration & Dual Storage Mode

Configured in [`backend/src/config/supabase.js`](backend/src/config/supabase.js):

1. **Production / Cloud Mode (Supabase):**
   - Activated automatically when `SUPABASE_URL` starts with `http`, `SUPABASE_SERVICE_ROLE_KEY` (or `SUPABASE_ANON_KEY`) is present, and `SUPABASE_URL` does not contain `your-project-id`.
   - Uses PostgreSQL schema from [`supabase/schema.sql`](supabase/schema.sql):
     - `public.files`: stores `id`, `user_id`, `filename`, `storage_path_original`, `storage_path_masked`, `size_bytes`, `mime_type` (`image/jpeg`, `image/jpg`, `image/png`), `risk_level` (`HIGH`, `MEDIUM`, `LOW`, `NONE`), `risk_reason`, `detected_info` (JSONB), `scan_status`, `masking_status`, `ocr_confidence`, `uploaded_at`.
     - `public.shares`: stores `id`, `file_id`, `token_hash` (UNIQUE), `authorized_email`, `otp_hash`, `otp_expires_at`, `otp_attempts`, `expires_at`, `status` (`CREATED`, `OTP_PENDING`, `VERIFIED`, `DOWNLOADING`, `USED`, `EXPIRED`, `REVOKED`), `verified_at`, `used_at`, `created_at`.
     - `public.security_events`: stores `id`, `user_id`, `file_id`, `share_id`, `event_type`, `event_status`, `safe_metadata` (JSONB), `created_at`.
     - **Row Level Security (RLS):** Enabled on `files`, `shares`, and `security_events` for authenticated users (`auth.uid() = user_id`).
     - **Storage Bucket:** Defaults to `privacloud-storage` (`SUPABASE_STORAGE_BUCKET`).
     - Note: `supabase/schema.sql` also defines a `claim_share_download` PostgreSQL RPC function (`SELECT ... FOR UPDATE`), while `transferController.js` currently uses a direct `.update(...).eq('status', 'VERIFIED')` optimistic guard on `shares`.

2. **Offline / Local Sandbox Mode (`LocalStoreFallback`):**
   - Activated automatically if Supabase credentials are not configured.
   - Persists database records to `backend/.local_storage/db.json` and file binaries to `backend/.local_storage/blobs/`.
   - Seeds two demo users on first run:
     - `security.officer@privacloud.ai` (password: `demo-vault-password`)
     - `demo.developer@privacloud.ai` (password: `demo-vault-password`)

---

## 7. API Routes Reference

Mounted in [`backend/src/app.js`](backend/src/app.js):

| Method & Endpoint | Auth Required | Handler | Description |
| :--- | :--- | :--- | :--- |
| `GET /health` | No | Inline in `app.js` | Service health check JSON |
| `POST /api/auth/signup` | No | `authController.signup` | Create account (Supabase or PBKDF2 local store) |
| `POST /api/auth/login` | No | `authController.login` | Login and receive session token |
| `GET /api/auth/me` | Yes | `authController.me` | Return current authenticated user |
| `POST /api/upload` | Yes | `fileController.uploadFile` | Upload JPG/JPEG/PNG (<= 25 MB, <= 10 GB quota) |
| `POST /api/files/upload` / `POST /api/files` | Yes | `fileController.uploadFile` | Alias upload routes |
| `GET /api/files` | Yes | `fileController.listFiles` | List user's files and quota usage |
| `GET /api/files/:id` | Yes | `fileController.getFile` | Fetch single file metadata (owner only) |
| `DELETE /api/files/:id` | Yes | `fileController.deleteFile` | Delete original, masked copy, and record |
| `POST /api/scan/:id` | Yes | `scanController.scanFile` | Run OCR + PII regex scan + generate masked PNG |
| `GET /api/scan/:id/masked` (& `/masked-preview`) | Yes | `scanController.getMaskedPreview` | Stream masked image (or clean original if no PII) |
| `GET /api/scan/:id/original` (& `/original-preview`) | Yes | `scanController.getOriginalPreview` | Stream original image (owner only) |
| `POST /api/share/:id` (or `/api/shares/:id`) | Yes | `shareController.createShare` | Create 1-to-1 recipient share link + send email |
| `GET /api/shares` (or `/api/share`) | Yes | `shareController.listShares` | List shares for authenticated user's files |
| `POST /api/share/:id/revoke` | Yes | `shareController.revokeShare` | Permanently revoke an active share link |
| `GET /api/analytics/summary` (or `/api/analytics`) | Yes | `analyticsController.getAnalyticsSummary` | Return dashboard KPIs, counts, and `security_events` |
| `GET /api/transfer/:token` | No | `transferController.getTransferInfo` | Check share status/expiry and get masked email hint |
| `POST /api/transfer/:token/request-otp` | No | `transferController.requestOtp` | Validate recipient email and dispatch 6-digit OTP |
| `POST /api/transfer/:token/verify-otp` | No | `transferController.verifyOtp` | Verify 6-digit OTP (5-min expiry, max 5 attempts) |
| `POST /api/transfer/:token/download` | No | `transferController.downloadMaskedFile` | Mark share `USED` and download masked PNG once |

---

## 8. Installation, Configuration & Running Locally

### Prerequisites
- **Node.js** (v18+ or v20+ LTS recommended)
- **npm**

### Step 1: Install Dependencies
```bash
# Install backend dependencies
cd backend
npm install

# Install frontend dependencies
cd ../frontend
npm install
```

### Step 2: Configure Environment Variables (Optional for Offline Mode)
The backend runs out-of-the-box in **Local Sandbox Mode** even without `.env` files. To connect Supabase and/or real Gmail/SMTP delivery, copy the example files:

- `backend/.env` (see `backend/.env.example`):
  ```env
  PORT=5000
  NODE_ENV=development
  FRONTEND_URL=http://localhost:5173

  # Optional Supabase (omit or leave placeholder to use LocalStoreFallback)
  SUPABASE_URL=https://your-project-id.supabase.co
  SUPABASE_ANON_KEY=your-supabase-anon-key
  SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
  SUPABASE_STORAGE_BUCKET=privacloud-storage

  # Optional Real SMTP (omit to use console mock + dev_otp mode)
  SMTP_SERVICE=gmail
  SMTP_USER=your-email@gmail.com
  SMTP_PASS=your-16-char-app-password
  SMTP_FROM="Privacloud AI Security" <your-email@gmail.com>
  ```
- `frontend/.env` (see `frontend/.env.example`):
  ```env
  VITE_SUPABASE_URL=https://your-project-id.supabase.co
  VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
  VITE_API_BASE_URL=http://localhost:5000/api
  ```

If using Supabase, run the SQL inside [`supabase/schema.sql`](supabase/schema.sql) in the Supabase SQL Editor and create the storage bucket (`privacloud-storage`).

### Step 3: Start Backend & Frontend
Run in two separate terminals:

```bash
# Terminal 1: Backend (http://localhost:5000)
cd backend
npm start
# or for watch mode: npm run dev
```

```bash
# Terminal 2: Frontend (http://localhost:5173)
cd frontend
npm run dev
```

Open `http://localhost:5173` in your browser. You can click **Fast Demo Login (Offline Ready)** or sign up with a new account.

### Generating Sample Test Documents
To regenerate the 3 synthetic test PNGs in `sample-data/`:
```bash
node sample-data/generate_sample_docs.js
```

---

## 9. Automated Tests & Verification Notes

The `backend/tests/` directory contains 6 test files runnable via Node's built-in test runner (`node --test`):

- **Currently passing suites:**
  - `node --test tests/extreme_master.test.js` — 26 tests covering auth validation, upload limits, 10 GB quota, cross-user checks, Aadhaar/PAN/Phone/Email regexes, risk priority TTLs, original buffer preservation, Sharp pixel masking (`RGB = 0,0,0`), recipient email/OTP rules, expiry/revocation/one-time reuse, and audit events. *(Note: running this test writes synthetic test records to `backend/.local_storage/db.json`.)*
  - `node --test tests/masking.test.js` — 2 tests verifying Sharp pixel masking and clean-image passthrough.
- **Older test files with outdated assertions/mocks in the repo:**
  - `tests/patterns.test.js`, `tests/ocr_integration.test.js`, `tests/pdf.test.js`, and `tests/share.test.js` target an earlier version of `calculateRisk` (expecting `'High'`/`'Medium'`/`'Low'` casing and `riskScore` returned directly from `calculateRisk`) and legacy `localStore.getScanByFileId` / `recordShareEvent` methods that were replaced in `LocalStoreFallback`.

*(Note on Windows PowerShell: if `npm test` is blocked by PowerShell execution policy for `npm.ps1`, run `node --test tests/extreme_master.test.js tests/masking.test.js` directly inside `backend/`.)*

---

## 10. Existing Codebase Observations & Unwired/Legacy Files

Based on full source inspection of the existing repository:

1. **Legacy / Unused Components Kept in Repo:**
   - **Backend:** `backend/src/services/pdfService.js` and `backend/src/services/shareService.js` are present in `src/services/`, but active API routes use `scannerService.js` + `maskingService.js` (images only, PDFs rejected) and `shareController.js` + `transferController.js`.
   - **Frontend:** `Navbar.jsx`, `MaskedPreviewModal.jsx`, `ShareModal.jsx`, and `Signup.jsx` exist in `frontend/src/` but are not rendered by the active `App.jsx` router (`App.jsx` uses `Sidebar` + `Header` inside `ProtectedLayout`, `PrivacyAnalysis` for dual previews, `SecureSharing` for link creation, and `Login.jsx` for both `/login` and `/signup`). `Analytics.jsx` is routed at `/analytics` (not linked in `Sidebar.jsx`) and calls `api.getAnalytics()`, which does not exist in `api.js` (the active endpoint method is `api.getAnalyticsSummary()`).
2. **Minor Field-Name Differences Between Some Frontend Views & Backend JSON:**
   - `scanController.js` saves `detected_info` with keys `{ aadhaar, pan, phone, email }`, while `Dashboard.jsx`, `MyFiles.jsx`, `UploadScan.jsx`, and `PrivacyAnalysis.jsx` read `d.aadhaar_count || d.count_aadhaar` (so per-file entity badges may show `0` when reading those alternate keys, whereas `analyticsController.js` reads `d.aadhaar`, `d.pan`, `d.phone`, `d.email`).
   - `Dashboard.jsx` reads `summary?.recent_events` and `summary?.shares?.active_count`, whereas `analyticsController.js` returns `summary.security_events` and `summary.shares.active`.
   - `SecureSharing.jsx` displays `share.file_name` and checks `status === 'ACTIVE'` for the Revoke button, whereas `shareController.js` returns `share.files.filename` and lifecycle statuses `CREATED`, `OTP_PENDING`, `VERIFIED`, `USED`, `EXPIRED`, `REVOKED`.
   - `TransferPage.jsx` checks `res.seconds_remaining`, `res.status`, and `res.filename`, whereas `transferController.js` nests those fields under `res.share` (`res.share.remaining_seconds`, `res.share.status`, `res.share.filename`).
3. **Production Deployment Configs:**
   - `backend/Dockerfile` packages the backend on `node:20-alpine` (installing `python3`, `make`, `g++` for `sharp`).
   - `render.yaml` configures Render deployment for `backend/` (`node src/server.js`).
   - `vercel.json` and `frontend/vercel.json` configure Vercel SPA rewrites for `frontend/dist`.
