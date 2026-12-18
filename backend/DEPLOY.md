# Deploying the AvirLog API

The app works fully offline without this backend. Deploy it only when you want
**account sign-in + cloud sync** and the research data export. Sign-in is email/password.

## 1. Database — MongoDB Atlas (free)

1. Create an account at https://www.mongodb.com/atlas and create a free **M0**
   cluster.
2. **Database Access** → add a database user (username + password).
3. **Network Access** → allow access from anywhere (`0.0.0.0/0`) for simplicity,
   or restrict to your host's IPs.
4. **Connect → Drivers** → copy the connection string. It looks like:
   `mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority`

## 2. API — Render (free tier)

1. Create an account at https://render.com and connect your GitHub.
2. **New → Blueprint**, pick this repo. Render reads `render.yaml` and builds
   `backend/Dockerfile`.
3. When prompted, set **`MONGO_URL`** to your Atlas string (the other env vars are
   filled in by the blueprint; `JWT_SECRET` is auto-generated).
4. Deploy. You'll get a URL like `https://avirlog-api.onrender.com`.
5. Verify: open `https://<your-url>/health` → `{"status":"ok"}`.

> Free Render web services sleep after ~15 min idle, so the first request after
> idle is slow (cold start). Upgrade to a paid instance for always-on.

Any container host works the same way (Railway, Fly.io, a VPS) — they just build
the Dockerfile and need the same env vars (see `.env.example`).

## 3. Email, rate limits and security

- **Email.** `MAIL_BACKEND=log` (the default) only writes verification and
  password-reset codes to the server log. That is fine for testing but means
  anyone with log access can read codes. For real users set `MAIL_BACKEND=smtp`
  plus `SMTP_HOST`, `SMTP_PORT` (587 STARTTLS or 465 SSL), `SMTP_USER`,
  `SMTP_PASSWORD` and `MAIL_FROM` (any SMTP provider works).
- **CORS.** The default `CORS_ORIGINS=*` is only for development. In production
  set it to the exact origins that call the API (for example your web app's URL).
  The native app is not affected by CORS.
- **Rate limits** are stored in Mongo and work across restarts and instances.
  The container runs uvicorn with `--proxy-headers` so limits use the client IP
  from the platform's proxy; if you run it somewhere without a trusted proxy in
  front, remove that flag, or clients could spoof their IP.
- **Tokens.** Access tokens last 30 minutes; refresh tokens 60 days and are
  single use. Changing `JWT_SECRET` signs everyone out.

## 4. Research export

The app lets users opt in to anonymized research. Set these before using it:

- `RESEARCH_PEPPER`: secret for participant ids (Render generates one). Do not
  change it later or every participant id changes.
- `RESEARCH_API_KEYS`: comma-separated keys for researchers (generate with
  `openssl rand -hex 32`). Give each researcher their own so access can be
  traced and revoked. Both are required; the research endpoints return 503
  until they are set.

Only users whose consent is on at the moment of the call are included, and only
these columns: participant_id, nostril_state, blend, left_open, right_open,
mood_score, energy_score, focus_score, local_date, local_hour,
tz_offset_minutes, created_at. Revoking consent removes that user's rows from
every later export.

```bash
# Column descriptions, consent version and inclusion rule
curl -H "X-Research-Key: $KEY" https://<your-url>/api/research/dictionary

# CSV (or format=json), optionally limited by local date
curl -H "X-Research-Key: $KEY" -o avirlog.csv \
  "https://<your-url>/api/research/export?format=csv&since=2026-01-01&until=2026-12-31"
```

Every export is recorded in the `research_access_log` collection (key
fingerprint, time, parameters, row count, IP). `row_count` is empty if a
download was cut off. Consent changes are kept in `consent_events`.

## 5. Point the app at it

1. Set the backend URL for the build. In `frontend/eas.json`, add to the
   `preview`/`production` profiles:
   ```json
   "env": { "EXPO_PUBLIC_BACKEND_URL": "https://<your-url>" }
   ```
   (or `eas env:create EXPO_PUBLIC_BACKEND_URL`).
   Accounts turn on automatically when this variable is set (`ACCOUNTS_ENABLED`
   in `frontend/src/lib/config.ts` reads it); leave it unset for a local-only build.
2. Rebuild the app (`eas build ...`). Sign-in appears in Settings and the app
   talks to the backend when signed in; guests still work offline.

## 6. Before real users (checklist)

- [ ] Real MongoDB (Atlas or equivalent), with backups.
- [ ] Always-on instance (not a sleeping free tier).
- [ ] `MAIL_BACKEND=smtp` and SMTP settings, so codes are emailed.
- [ ] `CORS_ORIGINS` set to exact origins, not `*`.
- [ ] `JWT_SECRET`, `RESEARCH_PEPPER` and `RESEARCH_API_KEYS` set to real secrets.
- [ ] Privacy policy URL live and matching `PRIVACY.md`.
- [ ] Owner decisions made: hosting region, retention periods, research ethics
      approval, sharing of research data (see `RELEASE_CHECKLIST.md` section 0).

## Notes
- Google sign-in stays disabled (`EMERGENT_GOOGLE_ENABLED=false`) — it depends on
  an Emergent sandbox and isn't production-ready. If you later add real Google
  login, Apple will also require "Sign in with Apple."
- Local run: `cp .env.example .env`, fill it in, then
  `pip install -r requirements-prod.txt && python server.py`.
- Tests (no database or network needed): `pip install -r requirements-dev.txt && pytest`.
