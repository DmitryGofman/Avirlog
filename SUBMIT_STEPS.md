# Getting AvirLog into the App Store

Version 1.0 ships **without accounts**: everything stays on the phone. That is
the simplest shape to approve, and nothing has to be online except two web pages.

## Already done

- The app, widget, Live Activity, controls and watch app are built and sent to
  TestFlight by `.github/workflows/testflight.yml`.
- Name, texts, keywords, categories, links, age rating answers and screenshots
  are in `frontend/store.config.json` and `frontend/store/`. Send them to App
  Store Connect from `frontend/` with:

  ```bash
  npx eas-cli@28.5.0 metadata:push --profile production
  ```

  Changed something in App Store Connect by hand? Put it in the file too, or the
  next push writes over it.
  eas-cli 28.5.0 stops at the age rating, the last step, because Apple now also
  asks about social media. The rating is already set (social media: No), so that
  message can be ignored; everything before it is saved.
- Privacy policy and help page are published from `PRIVACY.md` and `SUPPORT.md`.
- New screenshots come from `.github/workflows/store-shots.yml`.

## What only you can do

In https://appstoreconnect.apple.com:

1. **Business** → agreements signed; and the **EU trader status** (Digital
   Services Act). Without it the app is not sold in the EU. A trader's address,
   phone and email are shown on the EU store page.
2. **App Information → Regulated medical device**: No.
3. **App Privacy** → Data collection: **No, we do not collect data**. Then Publish.
4. **Pricing and Availability** → Free, and the countries you want.
5. **Version 1.0.0 → App Review Information**: your name, phone and email.
   "Sign-in required" stays off. Paste `frontend/store/review-notes.txt` in Notes.
6. **Version 1.0.0 → Build** → choose the newest build.
7. Look the page over → **Add for Review** → **Submit for Review**.

## Try this on your own iPhone first

- [ ] Log from the app, the widget, the Lock Screen and Control Center.
- [ ] Turn on a reminder, lock the phone, press and hold it, tap Left. It logs once.
- [ ] The same with the app force-quit.
- [ ] Hold the bottom bar and slide.
- [ ] Settings → You and your data → Help and contact opens the help page.
- [ ] The watch, if you have one: Left, Both, Right. The logs appear on the phone.

## If Apple writes back

Most replies need an answer, not a new build.

- **"Not enough features" (4.2)**: point to Insights, the calendar, widgets,
  controls, Live Activity, the watch app and Notes on the breath.
- **"Is this medical?" (1.4.1)**: it is a journal. It measures nothing, makes no
  diagnosis, and the studies are cited with links.
- **"Could not find the reminder buttons" (2.1)**: press and hold the reminder.

Words to avoid in any text for the store: heals, treats, cures, improves,
reduces anxiety. Safe ones: notice, log, observe.

## When accounts are on (a later version)

First put the server online: `backend/DEPLOY.md`. Then, besides the steps above:

- **App Privacy** changes: Email Address, User ID, Health (or Fitness) and Other
  User Content are collected, linked to the person, for App Functionality, not
  for tracking.
- **Sign-in information**: the demo account made by `backend/demo_account.py`.
- **Review notes**: signing in is optional; an account is deleted in Settings →
  You and your data → Delete account.
- `NSPrivacyCollectedDataTypes` in `frontend/app.json` lists the same data.
- Research stays off until an ethics board approves it: `backend/RESEARCH.md`.
