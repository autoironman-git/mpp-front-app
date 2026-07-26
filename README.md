# MuseumPapa Front App

MuseumPapa helps library-card holders find free and discounted museum passes,
compare pickup and delivery options, check availability, and record booking
outcomes. This repository contains the authenticated customer-facing web
application.

## Technology

- Next.js 16 App Router and React 19
- TypeScript and Tailwind CSS 4
- Supabase Auth, PostgreSQL, PostgREST, and Row Level Security
- TanStack Query for client-side server-state caching
- PostHog for product analytics
- Sentry for client, edge, and server observability
- Vitest for pure business-logic and configuration tests

Node.js 20.9 or newer and pnpm are required.

## Architecture

```text
Browser
├── Next.js routes and React screens
├── TanStack Query hooks
│   ├── mpp schema: attractions, libraries, branches, passes, availability
│   └── app schema: customer profile, cards, favorites, bookings
├── Supabase Auth session and RLS
└── /api/libraries
    └── server-only service role for the pre-authentication card picker
```

The application does not contain a duplicate catalog. Attraction, library,
branch, pass, availability, customer, card, favorite, and booking records are
loaded from Supabase. `lib/data.ts` owns the query layer, while `lib/logic.ts`
contains deterministic transformations such as deal parsing, distance
calculation, pass grouping, and display mappings.

Deployment-specific public values are validated by `lib/public-config.ts`.
They must be supplied through environment variables and are never silently
replaced by source-code defaults.

## Data Ownership

| Data | Source | Notes |
|---|---|---|
| Attractions | `mpp.attraction` | Only enabled rows are displayed |
| Libraries | `mpp.library` | Public subset exposed during signup |
| Branches | `mpp.library_branch` | Joined to passes in the query layer |
| Passes | `mpp.pass` | Only enabled rows are displayed |
| Availability | `mpp.pass_availability` | Calendar end date is the latest current/future DB date |
| Customer profile | `app.customer` and Supabase Auth | ZIP drives distance sorting |
| Library cards | `app.customer_card` | Card number is optional |
| Favorites | `app.customer_favorite` | Protected by owner RLS |
| Booking history | `app.customer_booking` | Stores denormalized display fields |
| ZIP centroids | `lib/zip-centroids.json` | Static lookup dataset; not catalog content |

If a customer ZIP is missing or unknown, the configured default ZIP is used.
The current configuration uses Cambridge `02138`.

## Routes

| Route | Purpose |
|---|---|
| `/login` and `/signup` | Email/password and Google authentication |
| `/` | Search, filter, compare, and book available passes |
| `/a/[slug]` | Attraction details, monthly availability, and offers |
| `/account` | Profile, ZIP, cards, and account actions |
| `/account/history` | Booking history |
| `/auth/callback` | Supabase OAuth and email-confirmation callback |
| `/api/libraries` | Minimal pre-authentication library directory |

## Environment Configuration

Copy the example and replace placeholder credentials:

```bash
cp .env.example .env.local
```

Required application variables:

| Variable | Exposure | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public | Browser client key; access remains controlled by RLS |
| `SUPABASE_SERVICE_ROLE_KEY` | Server only | Reads the minimal library list before signup |
| `NEXT_PUBLIC_DEFAULT_ZIP` | Public | Five-digit fallback ZIP; currently `02138` |
| `NEXT_PUBLIC_SITE_URL` | Public | Canonical URL used by sharing |

PostHog and Sentry variables in `.env.example` are optional for local
development. `SUPABASE_DATABASE_URL` is only for reviewed administrative SQL
operations and must not be exposed to the browser or configured on Vercel.

Never commit `.env`, `.env.local`, service-role keys, database URLs, or Sentry
auth tokens.

## Local Development

```bash
pnpm install
pnpm dev
```

Open `http://localhost:3000`. Unauthenticated application routes redirect to
`/login`.

The SQL files under `db/` are reviewable migrations, not automatic startup
scripts. Apply them only against the intended Supabase project after review:

```bash
psql "$SUPABASE_DATABASE_URL" -f db/2026-07-26-front-app-tables.sql
psql "$SUPABASE_DATABASE_URL" -f db/2026-07-26-customer-card-decouple.sql
```

## Verification

```bash
pnpm exec vitest run
pnpm exec tsc --noEmit
pnpm lint
pnpm build
```

Vitest covers public configuration validation, availability-boundary fallback
behavior, date/URL transformations, deal parsing, distance calculations, and
hours formatting. A production build is still required because it validates
Next.js server/client boundaries and environment-variable wiring.

## Runtime Behavior and Failure Modes

- The calendar queries the latest current/future date in
  `mpp.pass_availability`; it does not assume a fixed crawl window.
- When there are no current/future availability rows, the calendar boundary
  safely collapses to today.
- An invalid or missing public ZIP/site URL configuration throws an explicit
  configuration error.
- Missing attraction coordinates render without distance and sort after known
  locations.
- Supabase query failures are surfaced through TanStack Query instead of being
  replaced with mock or embedded business data.

## Deployment

See `docs/2026-07-26-deployment.md` for Vercel, Supabase Auth, PostHog, Sentry,
and smoke-test instructions.

## Future Configuration Model

The maximum library-card count remains a code-level rule (`3`) until product
tiers are defined. A future settings design should support a global default
and tier-specific overrides such as `default`, `premium`, and `admin`.
Introducing a settings table before the tier model is approved would create a
premature schema contract, so it is intentionally deferred.
