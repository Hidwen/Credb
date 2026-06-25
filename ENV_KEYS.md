# Where to add API keys and secrets (CreDB)

All backend secrets live in **`server/.env`**. Copy from `server/.env.example` and fill in values.

| Variable | Purpose |
|----------|---------|
| `DATABASE_URL` | SQLite file for users, C-PIN hash, YouTube tokens, premium expiry. Default: `file:./dev.db` (database file is created next to `server/prisma/schema.prisma` when you run `npm run db:push`). |
| `PORT` | API port (default `3001`). |
| `CLIENT_ORIGIN` | URL of the Vite app (default `http://localhost:5173`). Used for OAuth redirects and Stripe return URLs. |
| `JWT_SECRET` | Signs login sessions (30 days) and short-lived tokens (YouTube OAuth `state`, publish after C-PIN). Use a long random string in production. |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | **CreDB account** login only (Google OAuth). In [Google Cloud Console](https://console.cloud.google.com/) create OAuth 2.0 Client (Web). Authorized redirect URI: `http://localhost:3001/api/auth/google/callback` (adjust host/port if you deploy). |
| `YOUTUBE_CLIENT_ID` / `YOUTUBE_CLIENT_SECRET` | **YouTube channel** linking (can be the same GCP project; often a second OAuth client). Redirect URI: `http://localhost:3001/api/youtube/oauth/callback`. Enable **YouTube Data API v3** and **YouTube Analytics API**. On the OAuth consent screen add scopes: `yt-analytics.readonly`, `yt-analytics-monetary.readonly` (plus YouTube scopes). **Re-link** the channel after adding scopes. |
| `STRIPE_SECRET_KEY` | Stripe secret key (Dashboard → Developers → API keys). |
| `STRIPE_WEBHOOK_SECRET` | Signing secret for the webhook endpoint `POST /api/billing/webhook`. Point Stripe CLI or Dashboard webhooks to your public URL + `/api/billing/webhook`. |
| `STRIPE_PRICE_MONTHLY` / `STRIPE_PRICE_YEARLY` | Optional. If set, Checkout uses these **one-time** Price IDs. If empty, Checkout uses inline `price_data` ($11 / $120). Any Dashboard prices you create must be **one-time**, not recurring, to match the app’s manual-renewal model. |
| `NVIDIA_API_KEY` | Powers **Thiva** (premium chat) through NVIDIA's hosted OpenAI-compatible API. Without it, Thiva returns a short offline hint. |
| `NVIDIA_MODEL` | Optional. Defaults to `openai/gpt-oss-120b`. Set this only if you want to switch Thiva to another NVIDIA-hosted model. |
| `DEV_PREMIUM_EMAIL` | **Local dev only.** Google account email that gets premium without paying (Thiva, analytics). Leave unset in production. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` | Used to email a **new C-PIN** when the user taps “Forgot C-PIN”. If omitted, the server logs the message instead (see server console). |

## Frontend / Electron

- The React app talks to the API via the Vite dev proxy: requests to `/api/*` go to `http://localhost:3001`. No browser env file is required for local dev.
- **Browser:** `npm run dev` then open `http://localhost:5173`.
- **Windows shell:** `npm run dev:electron` starts API + Vite + Electron; the window loads `http://localhost:5173` (override with `CREADB_CLIENT_URL` if needed).

## Production packaging (later)

Ship `client/dist` with Electron `loadFile` / `loadURL` to your HTTPS origin. Keep all secrets in `server/.env` on the machine that runs the API.

## OAuth redirect summary

1. Google (login): `http://<API_HOST>:<PORT>/api/auth/google/callback`
2. YouTube (link channel): `http://<API_HOST>:<PORT>/api/youtube/oauth/callback`

## Stripe webhook events

Configure at least:

- `checkout.session.completed`

Premium time is extended from the session `metadata.userId` and `metadata.tier` (`monthly` = 30 days, `yearly` = 365 days) stacked after any current active period.

## Security notes

- Never put `JWT_SECRET`, Stripe keys, or OAuth client secrets in the Electron or Vite frontend.
- Store `youtubeRefreshToken` encrypted at rest before production (currently stored as plain text in SQLite for the scaffold).
