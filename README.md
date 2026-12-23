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
- **Research:** the code exists but is switched off; see `backend/RESEARCH.md`.
- No advertising, no third-party analytics. Mood logging is off by default.

## Docs

- `SUBMIT_STEPS.md`: getting it into the App Store
- `PRIVACY.md`, `SUPPORT.md`: the public pages
- `frontend/store.config.json`: the App Store texts
- `backend/DEPLOY.md`: putting the server online
