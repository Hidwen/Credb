NOTE: USE THIS TO UNDERSTAND THE SYSTEM ARCHITECTURE
 
 📋 CreDB — Creator Dashboard: Complete Project Summary
1. Project Overview
CreDB (Creator Dashboard) is a full-stack desktop/web application designed to help solo content creators manage their YouTube content publishing, analytics, and growth through an integrated AI assistant called Thiva.

Tech Stack
Layer	Technology
Frontend	React 19 + TypeScript + Vite + Tailwind CSS 4
Backend	Node.js + Express 5 + TypeScript
Database	SQLite via Prisma ORM
Desktop Shell	Electron
AI	NVIDIA NIM (OpenAI-compatible API)
Payments	Stripe
Auth	Google OAuth 2.0
Charts	Recharts
2. Architecture — Monorepo Structure
The project is organized as a npm workspaces monorepo with three packages:


Apply
creadb/
├── client/          # React frontend (Vite)
├── server/          # Express backend API
├── electron/        # Electron desktop wrapper
├── .continue/       # AI agent configuration
├── ENV_KEYS.md      # Environment variable documentation
└── package.json     # Root monorepo config
Key Scripts (Root)
npm run dev — Starts both server and client concurrently
npm run dev:electron — Full stack + Electron window
npm run db:push — Apply Prisma schema to SQLite
3. Backend (server/)
3.1 Core Infrastructure
File	Purpose
src/index.ts	Express app entry — sets up CORS, Helmet, cookie-parser, routes
src/config.ts	Zod-validated environment variables
src/db.ts	Prisma client singleton
src/mail.ts	Nodemailer email sending for C-PIN forgot
3.2 Authentication System
File	Purpose
src/auth/jwt.ts	JWT session creation/verification (30-day expiry)
src/auth/cpin.ts	C-PIN hashing (bcrypt), verification, random generation
src/middleware/auth.ts	requireAuth middleware + isPremium check
Auth Flow:

Google OAuth login → callback creates/updates user in DB
JWT cookie (creadb_session) set for 30 days
First login requires C-PIN creation (4-digit pin)
C-PIN required before every publish action
3.3 Routes
Auth (/api/auth)
Endpoint	Method	Description
/google	GET	Redirect to Google OAuth
/google/callback	GET	OAuth callback, sets session cookie
/me	GET	Return current user profile
/logout	POST	Clear session cookie
/cpin/setup	POST	Create initial C-PIN
/cpin/change	POST	Change C-PIN with current verification
/cpin/forgot	POST	Email new random C-PIN
/cpin/verify-publish	POST	Verify C-PIN, get 3-min publish token
YouTube (/api/youtube)
Endpoint	Method	Description
/authorize	GET	Get YouTube OAuth URL (link channel)
/oauth/callback	GET	YouTube OAuth callback, store tokens
/unlink	POST	Remove YouTube connection
/videos	GET	List user's YouTube videos
/videos/:id	DELETE	Delete a video from YouTube
/videos/:id/comments	GET	Fetch video comments
/videos/:id/comments/reply	POST	Post a comment on video
/videos/:id/comments/:commentId	DELETE	Delete a comment
/resumable/init	POST	Initialize YouTube resumable upload
/resumable/upload	POST	Stream video bytes to YouTube
/publish/confirm	POST	Confirm & poll processing status
/thumbnail/set	POST	Set video thumbnail (base64)
/upload-sessions	GET	List user's upload sessions
/upload-sessions/:id	DELETE	Cancel upload session
/upload-sessions/:id/reschedule	POST	Reschedule scheduled video
Analytics (/api/analytics)
Endpoint	Method	Description
/overview	GET	Channel analytics overview (7-day)
/report	GET	Channel report (growth analysis)
/sync	POST	Force analytics data sync
/video/:id	GET	Deep video analytics (retention, demographics, revenue)
/video/:id/report	POST	Generate AI video report
/channel/report	GET	Full channel AI report with action plan
Thiva AI (/api/thiva)
Endpoint	Method	Description
/chat	POST	Chat with Thiva AI assistant
Billing (/api/billing)
Endpoint	Method	Description
/checkout	POST	Create Stripe checkout session
/status	GET	Get subscription status & prices
/webhook	POST	Stripe webhook (checkout.session.completed)
3.4 YouTube Integration
The YouTube integration handles:

OAuth linking with scopes: read-only, upload, force-ssl, analytics read, monetary analytics
Resumable uploads — streams video data from client → server → YouTube API
Comment management — list, reply, delete comments
Video management — list, delete, schedule, set thumbnails
Analytics — view counts, revenue, retention, demographics
Upload Flow:

User fills publish form (title, description, type, audience, visibility, schedule)
C-PIN modal verifies identity → returns 3-min publishToken
/resumable/init — Creates YouTube upload session, returns upload URL
/resumable/upload — Binary stream pipes video bytes to YouTube
/publish/confirm — Polls for processing status (60s timeout)
3.5 AI Integration (Thiva)
Powered by NVIDIA NIM (OpenAI-compatible API):

Chat responses use compact analytics snapshots (no raw data sent)
Video reports cached in DB (3-day expiry with background refresh)
Channel reports generated from stored analytics snapshots
Graceful fallback: greetings handled locally, errors return user-friendly messages
3.6 Database Schema (Prisma/SQLite)

Apply
model User {
  id, googleId, email, name, picture, cpinHash
  youtubeRefreshToken, youtubeChannelId, youtubeChannelTitle, youtubeChannelThumb
  stripeCustomerId, subscriptionEndsAt
  createdAt, updatedAt
  
  // Relations
  uploadSessions    UploadSession[]
  thivaReportCaches ThivaReportCache[]
  analyticsSnapshots AnalyticsSnapshot[]
}

model UploadSession {
  id, uploadSessionId (unique), userId, type, title
  resumableSessionUri, videoId, uploadStatus, processingStatus
  createdAt, updatedAt
}

model ThivaReportCache {
  id, userId, videoId, reportType
  summary, growth, improvements (JSON)
  source, createdAt, updatedAt, refreshLockedAt
}

model AnalyticsSnapshot {
  id, userId, scope, scopeId
  payload (JSON), source, createdAt, updatedAt
}
4. Frontend (client/)
4.1 Architecture
Router: React Router v7 with nested routes
State: React Context for auth, custom UploadManager class
Styling: Tailwind CSS 4 with custom theme (dark palette)
Charts: Recharts (Area, Bar charts)
4.2 Routing Structure

Apply
/login                    → LoginPage
/privacy                  → PrivacyPage
/                         → RequireAuth wrapper
  /onboarding/cpin         → CpinOnboardingPage
  / (index)                → PublishPage (inside AppShell)
  /link                     → LinkPage
  /videos                   → VideosPage
  /videos/:id               → VideoDetailPage
  /analysis                 → AnalysisPage
  /report                   → ReportPage
  /subscription             → SubscriptionPage
4.3 Key Pages
LoginPage
Google OAuth button
Automatic redirect if already authenticated
C-PIN onboarding redirect for new users
CpinOnboardingPage
First-time C-PIN creation (4 digits, confirm)
Explains C-PIN security purpose
AppShell (Layout)
Desktop: Left sidebar navigation (6 items)
Mobile: Bottom tab bar (5 main items)
Header: User profile, premium badge, sign out
Responsive: md:flex-row on desktop, flex-col on mobile
Background analytics sync on mount (premium + linked)
PublishPage
Drag & drop video file upload
Video metadata form: Type (Long/Short), Title, Description, Audience, Visibility
Custom date/time scheduler dropdown
Thumbnail image upload
C-PIN modal trigger
Upload progress tracking (speed, ETA, progress bar)
Scheduled video management (reschedule, cancel)
Validation: Shorts max 180s, max 2 active uploads, max 7 scheduled
LinkPage
YouTube channel linking via OAuth
Profile display (channel thumbnail, name)
Unlink button
Success/error query param handling
VideosPage
Grid of published YouTube videos
Active upload progress cards
Scheduled video cards
Click to navigate to VideoDetailPage
VideoDetailPage
Embedded YouTube video player
Comments management: list, search, sort (top/new), reply, delete
Premium panel: links to Analysis & Report pages
Delete video button with confirmation
AnalysisPage (Premium Only)
Video selection library from YouTube
Revenue card: Est. revenue, RPM, CPM
Views card: Total views, CTR, likes
Retention card: Avg retention %, avg duration
Upload date card
Audience Retention Curve: Area chart with hook/core/outro annotations
Peak Performance Day: Peak velocity vs current velocity
Geographic Reach: Horizontal bar chart
Age Groups: Vertical bar chart
Weekly View Trend: Daily bar chart
ReportPage (Premium Only)
AI-generated channel report from Thiva
Executive summary
Recent & older video performance
Analytics explanation
Action plan (content recommendations)
7-day and 30-day plans
3-day cache with timestamp
SubscriptionPage
Monthly ($11) and Yearly ($120) tiers
Stripe Checkout integration
Current subscription status display
Manual renewal model (auto-expire at exact time)
4.4 Components
CpinModal
4-digit PIN input with numeric keyboard
Verify button → returns publishToken
"Forgot C-PIN" → triggers email reset
Error/success messages
ThivaDock
Floating button (bottom-right) with "Thiva" label
Full-screen chat modal overlay
Starter prompts (3 suggestions)
Message history with user/assistant styling
Premium gate: redirects to subscription if not premium
Handles errors: 402 → premium required, 503 → not configured
4.5 Auth Context (auth.tsx)
AuthProvider wrapping entire app
useAuth() hook providing: me, loading, refresh, logout
On mount: fetches /api/auth/me to restore session (30-day cookie)
RequireAuth wrapper: redirects to login if unauthenticated, C-PIN onboarding if needed
4.6 Upload Manager (uploadManager.ts)
Singleton class managing upload sessions
Methods: startUpload, cancelSession, rescheduleSession
Subscriber pattern for reactive UI updates
Validates: max 2 concurrent uploads, max 7 scheduled videos
Uses XHR with progress tracking (speed, ETA)
5. Desktop Shell (electron/)
Electron main process (main.cjs)
Window: 1320×860, min 960×640
Loads Vite dev server URL (default: localhost:5173)
External link handling for OAuth redirects
Environment: CREADB_CLIENT_URL override
6. Security & Configuration
Environmental Variables (.env)
Variable	Purpose
DATABASE_URL	SQLite file path
JWT_SECRET	Session signing key
GOOGLE_CLIENT_ID/SECRET	Google OAuth for login
YOUTUBE_CLIENT_ID/SECRET	YouTube OAuth for channel linking
STRIPE_SECRET_KEY	Stripe payments
STRIPE_WEBHOOK_SECRET	Webhook signature verification
NVIDIA_API_KEY	Thiva AI backend
SMTP_*	Email for C-PIN forgot
DEV_PREMIUM_EMAIL	Dev override for premium access
Security Features
C-PIN required for publish (4-digit, bcrypt hashed)
Publish token (JWT, 3-min expiry)
Session token (JWT, 30-day expiry)
Google OAuth for identity
YouTube OAuth for channel access (separate consent)
No password storage
GDPR compliance page
Helmet security headers
7. AI Agent Configurations (.continue/)
The project includes Continue.dev AI agent configurations with models:

GLM 5.1 (via NVIDIA)
Claude 4 Sonnet (Anthropic)
GPT-5 (OpenAI)
Qwen2.5-Coder (Ollama)
8. Key Business Logic Highlights
Subscription Model
Free tier: Link YouTube, publish videos, view videos, manage comments
Premium tier ($11/month or $120/year): AI (Thiva), analytics, reports
Manual renewal: Stripe checkout → webhook → extend subscription end date
Exact expiry enforcement (server-side clock)
C-PIN Security
Mandatory setup after first login
4-digit PIN, bcrypt hashed
Required before every publish
Forgot flow: generates new PIN, emails via SMTP
Prevents unauthorized publishing even if device is unlocked
Analytics Pipeline
YouTube Analytics API (v2) for daily views, revenue, retention
YouTube Data API fallback (v3) for video-level stats
Stored as compact JSON snapshots in SQLite
Thiva uses snapshots for AI analysis (no raw data exposure)
Reports cached with 3-day TTL, background refresh
9. Current State & Known Issues
The project appears to be in active development:

Upload sessions stored in-memory (Phase 2.md notes DB persistence needed)
TypeScript compilation errors exist (tsc_server_errors.txt)
Mock analytics removed but some fallback patterns remain
Analytics API scopes require user to re-link YouTube for full functionality
10. Summary
CreDB is a sophisticated creator dashboard that successfully integrates:

✅ Google + YouTube OAuth authentication
✅ C-PIN security system
✅ YouTube video publishing (with scheduling)
✅ Comment management
✅ Deep video analytics (retention, demographics, revenue)
✅ AI-powered insights (Thiva via NVIDIA)
✅ Subscription billing (Stripe)
✅ Desktop app (Electron)
✅ Mobile-responsive UI
✅ Full dark theme design system
The architecture is well-structured with clear separation of concerns, making it extensible for future features like Instagram/TikTok integration, stream management, and business email management as mentioned in your requirements.



