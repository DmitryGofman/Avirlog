# AvirLog — App Store Release Checklist & Blind-Spot Pass

_Prepared for the v1.0.0 iOS submission. Work through "Blockers" top-to-bottom on
the MacBook; everything in "Blind spots" is something that has surprised
first-time submitters before._

---

## 0. Owner must fill in before release

These are not decided in the code or the docs. The privacy policy says only
what is true today and leaves them out; decide each one before a build that
has a backend goes to real users.

- [ ] Legal entity and contact email (the policy currently uses
      `support@avirlog.app`; confirm it is an inbox you monitor).
- [ ] Server hosting region for the accounts backend.
- [ ] Data retention periods (server data, research access log, consent
      records).
- [ ] Research ethics approval and the institution that holds it.
- [ ] Whether research data may be shared outside the project.

If you ship only the local-only build (section 3a), none of these block the
release, but the contact email still does.

---

## 1. Already verified in this repo (done, no action)

- ✅ Bundle ID `com.avirlog.app`, version `1.0.0`, remote build-number
  auto-increment (`eas.json` → `appVersionSource: "remote"`, `autoIncrement`).
- ✅ App icon is 1024×1024 and **fully opaque** (App Store rejects icons with
  transparency — checked pixel-by-pixel, safe).
- ✅ Adaptive icon + splash configured; dark/light mode supported.
- ✅ The default build is **local-only**: `ACCOUNTS_ENABLED` is true only when
  `EXPO_PUBLIC_BACKEND_URL` is set at build time. Without it there is no
  sign-in UI and no network calls. A build *with* the URL is the "accounts
  build" (section 3b) and has extra requirements.
- ✅ Export compliance answered in the binary
  (`ITSAppUsesNonExemptEncryption: false` in `app.json`) — builds won't stall
  in TestFlight's "Missing Compliance" state.
- ✅ iPhone-only (`supportsTablet: false`) — this removes the *mandatory* iPad
  screenshot set and the untested-iPad review surface. The app still runs on
  iPad in compatibility mode. Flip back to `true` in a later release if you
  test iPad layouts.
- ✅ Reminder notifications are **local** (no push entitlement, no APNs setup
  needed). Left / Right / Both action buttons implemented, including
  cold-launch handling and de-duplication.
- ✅ Privacy policy exists in-app (`/privacy`) and as `PRIVACY.md`, and
  covers both shapes: no account by default, optional account, optional
  research contribution. No advertising, no analytics, no third-party
  tracking SDKs.
- ✅ Mood logging is off by default (toggle in Settings).

---

## 2. Blockers — must do before/at submission (MacBook day)

1. **Apple Developer Program enrollment** — $99/yr. If you are not already
   enrolled: enrollment approval can take **24–48 hours** (occasionally longer
   with identity verification). This is the #1 thing that silently kills a
   "ship tomorrow" plan. Check https://developer.apple.com/account first.
2. **EAS setup** (no Xcode required if you build in the cloud):
   ```bash
   npm i -g eas-cli
   cd frontend
   eas login                      # your Expo account
   eas init                       # writes extra.eas.projectId into app.json — commit it
   eas build --platform ios --profile production
   eas submit --platform ios      # uploads to App Store Connect
   ```
   EAS can create the App Store Connect app record and signing credentials
   for you interactively — say yes when prompted.
3. **App Store Connect record**: name **"AvirLog"** must be globally unique
   in the store. Have 2–3 fallback names ready (e.g. "AvirLog — Breath
   Journal") in case it's taken.
4. **Screenshots** — required for the 6.9″ size class (1320×2868 px,
   e.g. iPhone 16 Pro Max simulator; 6.7″/1290×2796 also accepted). 3–5 shots:
   Log screen, Today, Insights, Learn, Settings/reminder. Take them in the
   simulator (`npx expo run:ios` or a TestFlight build + device).
5. **Support URL and Privacy Policy URL** are required fields. You can use:
   - Privacy: `https://dmitrygofman.github.io/Avirlog/privacy` (web deploy)
   - Support: the repo URL or the same site. Verify both load publicly
     **before** filling in the form.
6. **Contact email in `PRIVACY.md` is a placeholder** (`support@avirlog.app`).
   Replace it with an inbox you actually monitor, or set up forwarding for
   that address. Reviewers and users may write to it.
7. **Apple Watch app.** It is part of the same App Store record as the
   iPhone app (one bundle, one listing). It needs its own screenshots (watch
   size class) in App Store Connect. Test Left / Both / Right from the wrist
   on a real watch paired to your TestFlight build; the log must appear in the
   phone app.
8. **TestFlight pass on your physical iPhone before submitting.** Notifications
   behave differently on a real device than in the simulator. Test, at minimum:
   - Enable reminders → lock the phone → wait for one to arrive.
   - **Long-press the notification** → tap Left → open app → entry exists.
   - Force-quit the app, tap a notification action → cold launch logs it once.

## 3. App Store Connect form answers (so you're not guessing in the UI)

Pick the release shape first. They are separate builds with different answers.

### 3a. Local-only build (no `EXPO_PUBLIC_BACKEND_URL`)

| Field | Answer |
|---|---|
| Category | Health & Fitness (secondary: Lifestyle) |
| Privacy "nutrition label" | **"Data Not Collected"** — correct: all data stays on the phone, nothing is sent anywhere, no analytics. |
| App Tracking Transparency | Not needed (no tracking). |
| Age rating questionnaire | All "None"; result should be 4+. |
| Sign-in info for review | Check **"Sign-in not required"** — there is no sign-in. |
| Export compliance | Already answered in the binary. |

Nothing else changes: no demo account, no account-deletion requirement, no
backend.

Reviewer note:

> AvirLog is a local-only breath-awareness journal inspired by the Swara Yoga
> tradition. No account is required; all data stays on-device. Optional
> reminders are local notifications — long-press a reminder to reveal the
> Left / Right / Both quick-log buttons. The Apple Watch app logs Left / Both /
> Right and passes the entry to the phone. Educational content only; the app
> makes no medical or diagnostic claims.

### 3b. Accounts build (`EXPO_PUBLIC_BACKEND_URL` set)

**Privacy "nutrition label": do not choose "Data Not Collected".** Declare:

| Apple category | Data type | Linked to identity | Purpose |
|---|---|---|---|
| Contact Info | Email Address | Yes | App Functionality |
| Health & Fitness | Health (breath logs, mood/energy/focus scores) — or "Other Data" if you decide they are not health data | Yes | App Functionality |
| User Content | Other User Content (notes, tags) | Yes | App Functionality |
| Identifiers | User ID | Yes | App Functionality |

- **Research.** The same log fields (nostril side, blend, openness, scores,
  date, hour, timezone offset, time) are also placed in a research dataset
  under a pseudonymous participant ID, only for people who opted in. Apple asks
  for purposes per data type, so add **Other Purposes** to the health/log data
  row and check that your App Privacy answers match what the research consent
  screen says. Whether sharing outside the project is allowed is an open owner
  decision (section 0); if any third party receives research data, declare it.
- **Tracking:** "No, data is not used for tracking." No advertising, no
  third-party analytics.
- Notes are included in the server copy but never in the research dataset.

Also in App Store Connect:

| Field | Answer |
|---|---|
| Sign-in info for review | Provide a **demo account** (email + password) that is already verified and has some logs. Keep it working during review. |
| Account deletion | Exists in the app (Settings → delete account); deletes logs, settings, sessions and consent records. Mention where to find it in the review note. Guideline 5.1.1(v) is met. |
| Sign-in optional | The app works fully without an account, so 5.1.1(v) / 4.0 are met. Say so in the review note. |
| Sign in with Apple | Not required (4.8): only email + password is offered, no third-party login. If Google sign-in is ever enabled, this changes. |
| Privacy Policy URL | Must be live and show the current policy. |

Operational prerequisites (all must be done before submitting; see
`backend/DEPLOY.md`):

- [ ] Backend deployed on a host that stays up (not a sleeping free tier).
- [ ] Real MongoDB (Atlas or equivalent), not a test database.
- [ ] SMTP configured (`MAIL_BACKEND=smtp`) so verification and reset codes
      are emailed, not just logged.
- [ ] `CORS_ORIGINS` restricted (not `*`).
- [ ] `RESEARCH_PEPPER` and `RESEARCH_API_KEYS` set; pepper never changed
      afterwards.
- [ ] `JWT_SECRET` set to a real secret.
- [ ] Privacy policy URL live and matches `PRIVACY.md`.
- [ ] `EXPO_PUBLIC_BACKEND_URL` set in the EAS production profile.
- [ ] Owner decisions in section 0 made.

Reviewer note (accounts build):

> AvirLog is a breath-awareness journal inspired by the Swara Yoga tradition. An
> account is optional; without one, all data stays on the phone. Demo account:
> EMAIL / PASSWORD. To delete an account: Settings → Delete account. Research
> contribution is off by default and can be turned off in Settings. Optional
> reminders are local notifications — long-press a reminder to reveal the
> Left / Right / Both quick-log buttons. The Apple Watch app logs Left / Both /
> Right and passes the entry to the phone. Educational content only; no medical
> or diagnostic claims.

## 4. Blind spots — the unknown unknowns

Things that commonly reject or delay apps like this one:

1. **Health claims wording (Guideline 5.1.1 / 1.4.1).** Your store
   *description* is reviewed too. Avoid: "improves", "heals", "treats",
   "balances your nervous system", "reduces anxiety". Safe framing:
   "observe", "log", "notice patterns", "inspired by the Swara Yoga tradition",
   plus the disclaimer you already have. The Learn screen's traditional
   framing is fine *because* it's labelled educational — keep the store copy
   equally careful.
2. **Guideline 4.2 (minimum functionality).** Simple logging apps sometimes
   get flagged as "not app-like enough". Your mitigations already exist —
   Insights, Notes on the breath, reminders with quick actions, mood journaling.
   Mention this breadth in the description; screenshots should show more than
   just three buttons.
3. **iOS hides notification action buttons.** Left/Right/Both only appear
   after a **long-press (or pull-down) on the notification banner**. Users
   (and the reviewer) will think the feature is broken otherwise. Mitigated in
   the reviewer note above; consider a one-time hint in the app after enabling
   reminders (post-v1 is fine).
4. **Repeating local notifications are best-effort.** iOS may coalesce/delay
   them (Focus modes, Low Power Mode, notification summaries). A "every 30
   min" reminder will *mostly* fire, not always. Don't promise exact timing
   in store copy.
5. **First review takes ~24–48 h**, and a rejection + resubmission adds the
   same again. If tomorrow is submission day, expect live-on-store toward the
   end of the week. Reply to rejections in Resolution Center — most 4.x/5.x
   flags for an app like this are resolved with a text answer, not a binary.
6. **App name / subtitle keyword stuffing** (Guideline 2.3.7) — subtitle like
   "breath, nostril, swara, yoga, log" will be rejected. Write a sentence, not
   keywords (keywords go in the hidden keyword field).
7. **`EXPO_PUBLIC_BACKEND_URL` decides the release shape.** Unset = local-only
   build ("Data Not Collected"). Set = accounts build (section 3b). Check the
   EAS profile you are building matches the privacy label you submit; a
   mismatch is a rejection.
8. **Expo Go ≠ production.** Anything you validated in Expo Go must be
   re-validated in the actual build (notification categories especially —
   they work differently in Expo Go).
9. **Screenshots must match the shipped app** (Guideline 2.3.3). No mockups
   with features that aren't in the build you submit (e.g. don't show sign-in or the
   Everyone summary in screenshots of a local-only build).
10. **Apple can ask "what does Avirlog mean / what is Swara Yoga"** via a
    metadata rejection if the description is too sparse. One plain-English
    paragraph explaining the concept up front avoids this.

## 5. Widget status (honest assessment)

**Notification quick-log ("widget in the notification bar") — READY.**
The repeating reminder carries three action buttons: **Left**, **Right**, and
the smaller middle **Both** — tapping logs without opening the app
(`src/lib/notifications.ts`, `src/hooks/use-breath-notifications.ts`).
Remember: on iOS the buttons appear on long-press/pull-down of the banner.

**Home-screen / Lock-screen widget and controls — IN THE REPO.** A WidgetKit
target lives in `frontend/targets/widget`. It is native code that Expo Go and
the simulator-only checks do not cover: verify it on a TestFlight build on a
real iPhone (add the widget, tap Left / Both / Right, check the entry in the
app) before submitting, and include it in screenshots only if it ships.

**Apple Watch app — being added.** It logs Left / Both / Right and passes the
log to the phone; it stores nothing itself. It ships in the same App Store
record as the iPhone app and needs its own screenshots. Do not submit until it
has been tested on a real watch.

## 6. Nice-to-have before submission (not blocking)

- Replace the boilerplate `frontend/README.md` (Expo template text).
- App Store description draft + keyword field (100 chars) — write these
  offline before opening the form; the form times out.
- Set up an App Store Connect API key for `eas submit` so future submissions
  are non-interactive.
- Decide on a marketing URL (optional field; GitHub Pages site works).
