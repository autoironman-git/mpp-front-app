# Deploying mpp-front-app to Vercel

Status: config is ready; the deploy itself is triggered by you.

## 1. Push the repo

The project is not a git repository yet. From the project root:

```bash
git init && git add -A && git commit -m "feat: initial MuseumPapa front app"
# create a GitHub repo, then:
git remote add origin <repo-url> && git push -u origin main
```

`.gitignore` excludes local `.env*` files while explicitly allowing the
secret-free `.env.example`.

## 2. Create the Vercel project

Import the GitHub repo in Vercel (framework auto-detected: Next.js,
package manager: pnpm). No `vercel.json` is needed — defaults are correct.

In Project Settings → General, enable **"Automatically expose System
Environment Variables"** so `NEXT_PUBLIC_VERCEL_ENV` is provided by Vercel
(production / preview) — it drives the PostHog `app_env` super property and
the Sentry `environment` tag. Do NOT set it manually.

## 3. Environment variables (Project Settings → Environment Variables)

Copy the values from local `.env`:

| Variable | Environments | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | all | |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | all | safe to expose |
| `SUPABASE_SERVICE_ROLE_KEY` | all | server-only (used by `/api/libraries`); never `NEXT_PUBLIC_` |
| `NEXT_PUBLIC_DEFAULT_ZIP` | all | `02138` — Cambridge fallback used when a customer ZIP cannot be resolved |
| `NEXT_PUBLIC_SITE_URL` | production / preview | canonical URL used by sharing; set to the corresponding deployment URL |
| `NEXT_PUBLIC_POSTHOG_KEY` | all | |
| `NEXT_PUBLIC_POSTHOG_HOST` | all | `https://us.i.posthog.com` |
| `NEXT_PUBLIC_SENTRY_DSN` | all | |
| `SENTRY_ORG` | all | `mpp-aim` — build-time source-map upload |
| `SENTRY_PROJECT` | all | `mpp-front-app` |
| `SENTRY_AUTH_TOKEN` | all | build-time only; keep secret |

Not needed on Vercel: `SUPABASE_DATABASE_URL` (local migrations only),
`CARD_PIN_KEY` (unused by this app).

## 4. Supabase dashboard

Authentication → URL Configuration:
- **Site URL**: `https://<your-domain>`
- **Redirect URLs**: add `https://<your-domain>/auth/callback` (and the
  `https://*-<team>.vercel.app/auth/callback` preview wildcard if you want
  auth on preview deploys).

Authentication → Providers → **Google**: enable and paste the Google OAuth
Client ID/Secret (Google Cloud Console → OAuth consent + credentials, with
`https://qkdruiuepnboifursyeh.supabase.co/auth/v1/callback` as the authorized
redirect URI). Until this is done the "Continue with Google" button will
return an error from Supabase; email/password works regardless.

## 5. Post-deploy smoke test

1. `/login` renders; unauthenticated `/` redirects to `/login`.
2. Sign up with a real email → verification email arrives → link signs you in.
3. Home list loads with images (from `pub-*.r2.dev` via `/_next/image`).
4. Book a pass end-to-end → row appears in Booking history.
5. PostHog live events show `app_env: production` and requests go to
   `/ingest/*` (not `*.posthog.com` — ad-blocker-proof proxy).
6. Trigger a test error and confirm it lands in Sentry with sources mapped.

## Notes

- Availability data is a rolling crawl window. Calendars query
  `mpp.pass_availability` and clamp to its latest current/future date; an empty
  or stale window safely clamps to today.
- The mobile viewport is the design target (440 px max content width); the
  app is usable but intentionally narrow on desktop.
