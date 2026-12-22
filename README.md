# AvirLog

A breath-awareness journal inspired by the Swara Yoga tradition: log which nostril
is active, see patterns over the day. Expo app in `frontend/`, FastAPI backend
in `backend/`.

## How data is handled

- **Default: no account.** Logs, notes and settings are stored on the phone only,
  and the app is fully usable that way. A build without `EXPO_PUBLIC_BACKEND_URL`
  has no sign-in and sends nothing anywhere.
- **Optional account** (builds with a backend URL): email and password. Logs and
  settings are stored on the server for backup and sync. Accounts can be deleted
  in the app.
- **Optional research contribution:** off by default, needs an account, can be
  turned off any time. Only selected log fields are included, under a
  pseudonymous ID. See `PRIVACY.md`.
- No advertising, no third-party analytics. Mood logging is off by default.

## Docs

- `PRIVACY.md` — privacy policy (also in the app at `/privacy`)
- `STORE_LISTING.md` — App Store copy
- `RELEASE_CHECKLIST.md`, `SUBMIT_STEPS.md` — release steps for the local-only
  and accounts builds
- `backend/DEPLOY.md` — deploying the API
