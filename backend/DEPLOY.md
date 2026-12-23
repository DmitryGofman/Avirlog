# Putting the AvirLog API online

The app works fully without this server, and version 1.0 ships without it. Put
it online when you want **accounts: backup and sync between devices**.

You need three accounts of your own, because they hold your users' data and
some of them cost money. Check the current prices when you sign up.

| What | Service | Note |
|---|---|---|
| Database | MongoDB Atlas | The free size is fine to start. Read what its backups cover before real users. |
| Server | Render | A paid instance, so it does not sleep. |
| Email | Resend | Needs a domain name you own, to send from. |

## 1. Database

1. Make a cluster at https://www.mongodb.com/atlas, in a region near Frankfurt.
2. **Database Access** → add a user with a long password.
3. **Network Access** → allow the outbound addresses that Render lists for the
   service (step 3). Until then `0.0.0.0/0` works, protected by the password only.
4. **Connect → Drivers** → copy the connection string.

## 2. Email

1. Add your domain at https://resend.com and make the DNS records it shows.
2. Make an API key that may only send.

## 3. Server

1. https://render.com → **New → Blueprint** → choose this repository.
2. Fill in what it asks for:
   - `MONGO_URL`: the connection string
   - `RESEND_API_KEY`: the key
   - `MAIL_FROM`: for example `AvirLog <hello@your-domain>`
3. Deploy, then open `https://<your-url>/ready`. It should say `{"status":"ok"}`:
   the server runs and reaches the database.

The server refuses to start while a setting is unsafe, and its log says which.

Point a free uptime monitor at `/ready`, so you hear about it when it is down.

## 4. Demo account for App Review

In Render, open the service's **Shell**:

```bash
DEMO_EMAIL=review@your-domain DEMO_PASSWORD='a-long-password' python demo_account.py
```

It makes a verified account with two weeks of logs. Run it again to reset it.

## 5. Turn accounts on in the app

1. In `frontend/eas.json`, under `build.production`:
   ```json
   "env": { "EXPO_PUBLIC_BACKEND_URL": "https://<your-url>" }
   ```
2. In `PRIVACY.md` and `frontend/app/privacy.tsx`, change "Version 1.0 has no
   accounts" and the start of the account section.
3. Follow "When accounts are on" in `SUBMIT_STEPS.md`, then make a new build.

## Good to know

- **Quick taps.** Every tap is stored. Day totals count taps within a minute once
  (`avirlog/settle.py`), the same as the app.
- **Limits** on sign-in attempts are stored in the database and use the visitor's
  address as the host's proxy reports it. Somewhere without such a proxy, remove
  `--proxy-headers` from the Dockerfile.
- **Tokens.** Access lasts 30 minutes; refresh tokens 60 days, single use.
  Changing `JWT_SECRET` signs everyone out.
- **Google sign-in** stays off. Turning it on would also require Sign in with Apple.
- **Research** is off: see `RESEARCH.md`.
- **Run it here:** `cp .env.example .env`, fill it in, then
  `pip install -r requirements-prod.txt && python server.py`.
- **Tests** need no database: `pip install -r requirements-dev.txt && pytest`.
