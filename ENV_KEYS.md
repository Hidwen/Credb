# Where to add API keys and secrets (CreDB)

All backend secrets live in **`server/.env`**. Copy from `server/.env.example` and fill in values.

| Variable | Purpose |
|----------|---------|
| `DATABASE_URL` | SQLite file for users, C-PIN hash, YouTube tokens, premium expiry. Default: `file:./dev.db` (database file is created next to `server/prisma/schema.prisma` when you run `npm run db:push`). |
| `PORT` | API port (default `3001`). |
| `CLIENT_ORIGIN` | URL of the Vite app (default `http://localhost:5173`). Used for OAuth redirects and payment return URLs. |
| `SERVER_ORIGIN` | Public URL of the API server, e.g. `https://server-production-9bd3.up.railway.app`. Used to build Google OAuth callback URLs. |
| `VITE_API_ORIGIN` | Frontend build-time API origin, e.g. `https://server-production-9bd3.up.railway.app`. Set this in Vercel for production builds. |
| `JWT_SECRET` | Signs login sessions (30 days) and short-lived tokens (YouTube OAuth `state`, publish after C-PIN). Use a long random string in production. |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | **CreDB account** login only (Google OAuth). In [Google Cloud Console](https://console.cloud.google.com/) create OAuth 2.0 Client (Web). Authorized redirect URI: `http://localhost:3001/api/auth/google/callback` (adjust host/port if you deploy). |
| `YOUTUBE_CLIENT_ID` / `YOUTUBE_CLIENT_SECRET` | **YouTube channel** linking (can be the same GCP project; often a second OAuth client). Redirect URI: `http://localhost:3001/api/youtube/oauth/callback`. Enable **YouTube Data API v3** and **YouTube Analytics API**. On the OAuth consent screen add scopes: `yt-analytics.readonly`, `yt-analytics-monetary.readonly` (plus YouTube scopes). **Re-link** the channel after adding scopes. |
| `PAYMENTO_API_KEY` | Paymento merchant API key used to create crypto checkout requests and payment tokens. |
| `PAYMENTO_SECRET_KEY` | Paymento secret key used to verify callback signatures. |
| `PAYMENTO_REQUEST_URL` | Optional override for the payment request endpoint. Leave default unless Paymento tells you to change it. |
| `PAYMENTO_VERIFY_URL` | Optional override for the payment verification endpoint. |
| `NVIDIA_API_KEY` | First Thiva API key. Powers chat through NVIDIA's hosted OpenAI-compatible API. |
| `NVIDIA_API_KEY_2` / `NVIDIA_API_KEY_3` / `NVIDIA_API_KEY_4` / `NVIDIA_API_KEY_5` | Optional backup NVIDIA keys for automatic failover when one key is rate-limited or exhausted. |
| `NVIDIA_MODEL` | Optional. Defaults to `openai/gpt-oss-120b`. Set this only if you want to switch Thiva to another NVIDIA-hosted model. |
| `PRICE_TRIAL_USD` / `PRICE_WEEKLY_USD` / `PRICE_MONTHLY_USD` / `PRICE_YEARLY_USD` | Display and checkout amounts for the four subscription plans. Defaults: `1`, `5.99`, `19.99`, `199`. |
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

## Paymento notes

- Set the Paymento IPN URL to `POST /api/billing/paymento/ipn`.
- Premium time is extended from the order metadata (`trial` = 2 days, `weekly` = 7 days, `monthly` = 30 days, `yearly` = 365 days) stacked after any current active period.

## Security notes

- Never put `JWT_SECRET`, Paymento keys, NVIDIA keys, or OAuth client secrets in the Electron or Vite frontend.
- Store `youtubeRefreshToken` encrypted at rest before production (currently stored as plain text in SQLite for the scaffold).
