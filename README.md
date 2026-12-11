# AdiCinemas — AI-Powered Full-Stack Streaming Platform

AdiCinemas is a full-stack Netflix-style streaming platform built with **Next.js 16**, **Express 5**, **MongoDB (Mongoose)**, and **Groq AI**. It supports multiple user profiles (including age-restricted Kids profiles), personalized AI recommendations, HTTP range-based video streaming with cross-device progress sync, multi-device session security, subscription billing with test-mode checkout and GST invoices, multi-season TV series playback, and a role-protected admin console.

---

## Key Features

### 1. Personalized AI Recommendation Engine
- Analyzes each profile's watch history, watchlist, genre preferences, preferred language, cast affinity, maturity level, and explicit feedback (**More Like This**, **Already Watched**, **Not Interested**).
- Combines **Groq LLM** ranking with deterministic scoring (genre similarity, cast, language, platform popularity, and feedback weights).
- Filters Kids profiles strictly to `G` and `PG` titles.
- Includes 5-minute TTL response caching with profile cache invalidation, pagination (`Load more`), duplicate prevention, and loading/error states.

### 2. HTTP Range Streaming & Playback Synchronization
- Streams local `.mp4`/`.webm`/`.mkv` files using HTTP `206 Partial Content` byte-range requests (`Accept-Ranges: bytes` and `416` guard).
- Tracks per-profile progress separately for movies and TV episodes (`timestamp`, `duration`, `completionPercentage`, `isCompleted`, `lastPlayedAt`).
- Automatically saves playback progress on intervals, pause, seek, close, and `beforeunload` (`keepalive`), with offline `localStorage` fallback, expired-token pause handling, and configurable completion threshold (`COMPLETION_THRESHOLD_PERCENT`, default `90%`).
- Syncs **Continue Watching** rows across devices.

### 3. Authentication, Device Sessions & Transactional Emails
- JWT authentication tied to active MongoDB `Session` records tracking device type, browser, OS, IP address, approximate geolocation, login time, last activity, expiry, and logout time.
- **Manage Devices & Sessions** (`/settings/sessions`) lets users identify their current session, inspect recent login activity, toggle security alerts, change passwords, and remotely revoke individual sessions or sign out of all devices.
- VPN-safe suspicious login detection (flags new device fingerprints and login bursts after failed attempts, with login throttling after repeated failures).
- Nodemailer SMTP email templates with exponential-backoff retries (Welcome email with duplicate-send guard, New-Device Alert, Password Changed, Payment Receipt, Subscription Activated/Canceled).

### 4. Subscription & Billing System
- Supports **Basic** (₹199/mo, 720p, 1 screen), **Standard** (₹499/mo, 1080p, 2 screens), and **Premium** (₹649/mo, 4K, 4 screens) plans.
- Dedicated checkout flow (`/billing/checkout`) supporting **UPI**, **Card**, **NetBanking**, and **Wallets**, 18% GST calculation, Razorpay Test Mode (`rzp_test_...`) or built-in HMAC-SHA256 verified **Test Simulator Mode** (zero real money charged).
- Billing dashboard (`/billing`) with plan upgrades/downgrades, cancel at period end / immediately, resume auto-renewal, retry failed payments, webhook idempotency & payment reconciliation, and printable GST receipts.
- Playback entitlement middleware enforces concurrent device limits and active subscriptions (`ENFORCE_SUBSCRIPTION`).

### 5. TV Series, Seasons & Episodes
- Separate MongoDB models for **Series**, **Season**, and **Episode** with per-profile episode progress tracking.
- Dedicated series pages (`/series/[id]`) and detail modals with season selection, episode lists, resume detection, **Skip Intro**, and **Auto-Play Next Episode** countdown.
- Search, watchlist, homepage rows, and AI recommendations work seamlessly across both movies and TV series.

### 6. Admin Console & Analytics
- Role-based access control (`protect` + `adminOnly` enforced on all backend admin, movie write, and series write routes).
- **Analytics Dashboard:** MongoDB aggregation pipelines for KPIs, top movies/series/episodes, daily viewing & revenue trends, subscription distribution, recent logins, date-range presets, and CSV exports.
- **Catalog & Upload Manager:** Create/edit/publish/delete movies and TV series/seasons/episodes (`/admin` and `/admin/series`), XHR video upload progress with file/size validation, poster/thumbnail uploaders, search, sort, pagination, and bulk actions.
- **Users, Sessions, Billing & Audit Logs:** Inspect/revoke user sessions, update roles, edit subscription plans, filter payment history, and view admin audit trails.

---

## Project Structure

```text
netflix-ai-platform/
├── backend/
│   ├── server.js                  # Express app entry point
│   ├── .env.example               # Backend environment variable template
│   └── src/
│       ├── config/                # MongoDB connection
│       ├── controllers/           # Auth, Movies, Series, Video, Progress, Billing, Sessions, Admin
│       ├── middleware/            # JWT/Session auth, Admin RBAC, Subscription entitlement, Uploads
│       ├── models/                # Mongoose schemas
│       ├── routes/                # Express API routers
│       ├── services/              # AI Recommendations, Billing/Razorpay, Nodemailer Emails
│       └── utils/                 # UA & GeoIP device context helper
└── frontend/
    ├── .env.example               # Frontend environment variable template
    └── src/
        ├── app/                   # Next.js App Router pages (/, /login, /billing, /billing/checkout, /series/[id], /settings/sessions, /admin, /admin/series)
        ├── components/            # Navbar, MediaCard, MediaRow, VideoPlayer, Modals, Admin tabs
        └── lib/                   # Title-matched artwork helpers
```

---

## Local Setup

### Prerequisites
- Node.js 20+
- MongoDB Atlas (or local MongoDB instance)

### 1. Backend Setup
```bash
cd backend
npm install
cp .env.example .env
# Fill in MONGODB_URI and JWT_SECRET in backend/.env
node download-real-videos.js   # Optional: downloads sample MP4 videos into backend/videos/
npm run dev
```
The API starts on `http://localhost:5000` (health check: `GET /api/health`).

### 2. Frontend Setup
```bash
cd frontend
npm install
cp .env.example .env
# Ensure NEXT_PUBLIC_API_URL=http://localhost:5000
npm run dev
```
Open `http://localhost:3000` in your browser.

> **Sample Data:** After registering/logging in, click **Load Sample Movies & Series** on the home screen (or `POST /api/movies/seed-catalog`) to populate starter movies, TV series, seasons, and episodes.

---

## Production Deployment Checklist

1. **Database:** Create a MongoDB Atlas cluster and copy its connection string into `MONGODB_URI`.
2. **Backend (Render / Railway / Fly.io):**
   - Root directory: `backend`
   - Build command: `npm install`
   - Start command: `npm start`
   - Set environment variables from `backend/.env.example`, setting `FRONTEND_URL` to your deployed Vercel/Netlify frontend URL (no trailing slash).
3. **Frontend (Vercel / Netlify):**
   - Root directory: `frontend`
   - Set `NEXT_PUBLIC_API_URL` to your deployed backend URL (e.g. `https://your-backend.onrender.com`).
4. **Verify Live URL:** Open your deployed link in an Incognito browser window on both desktop and mobile viewports to confirm login, catalog browsing, video playback, and checkout work end-to-end.
