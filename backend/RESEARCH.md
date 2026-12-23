# Research data (switched off)

The code for an opt-in research dataset is here, but it is **off** in the app and
on the server. Apple requires approval from an independent ethics review board
before an app does health research on people, and proof of it on request
(App Review Guideline 5.1.3). Do not switch it on before that.

The guideline also asks the consent screen to state the nature, purpose and
duration of the research, its procedures, risks and benefits, how data is
handled and shared, a contact person, and how to withdraw. The current screen
(last page of `frontend/app/onboarding.tsx`) does not cover all of that yet.

To switch it on afterwards:

1. Server: `RESEARCH_ENABLED=true`, `RESEARCH_PEPPER` (never change it later, or
   every participant id changes) and `RESEARCH_API_KEYS` (one per researcher,
   `openssl rand -hex 32`).
2. App: `EXPO_PUBLIC_RESEARCH=1` beside `EXPO_PUBLIC_BACKEND_URL`.
3. Bump `CONSENT_VERSION` in `avirlog/config.py`, put the section below back into
   `PRIVACY.md`, and update the App Privacy answers in App Store Connect.

## Export

Only users whose consent is on at the moment of the call are included.

```bash
curl -H "X-Research-Key: $KEY" https://<your-url>/api/research/dictionary
```

```bash
curl -H "X-Research-Key: $KEY" -o avirlog.csv \
  "https://<your-url>/api/research/export?format=csv&since=2026-01-01&until=2026-12-31"
```

Every export is recorded in `research_access_log`; consent changes in `consent_events`.

## Privacy policy text for when it is on

### Optional research contribution

Off by default. It only applies if you have an account, and you can turn it
off at any time in **Settings**.

When it is on, these fields of your logs may be included in a research
dataset: nostril side, blend, how open each side was, mood, energy and focus
scores, local date, hour of day, timezone offset, and the time the entry was
recorded. They are listed under a pseudonymous participant ID.

Never included: your email, your name, your account ID, your free-text notes,
or your tags.

If you turn it off, your entries are left out of every later export. Copies
that a researcher has already downloaded cannot be recalled.

The in-app "Everyone" summary shows aggregate shares only once a minimum
number of participants (5 by default) has joined. Your consent is recorded
with a version and a time.

