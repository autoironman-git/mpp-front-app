# MPP Front App — Design & Implementation Plan

Date: 2026-07-26
Status: Draft — awaiting review before any implementation.

## 1. Goal

Rebuild the MuseumPapa prototype (`/Users/loyjy/Projects/MPP/MuseumPapaApp/MuseumPapa.dc.html`) as a production, mobile-first Next.js app in this repo, deployed to Vercel, backed by the live Supabase database (`.env` already present), with Sentry error tracking and heavy PostHog user-activity logging.

Confirmed decisions:
- **Access model**: entire app behind Supabase auth (matches current RLS: only `authenticated` can read `mpp.*`).
- **Auth methods**: email + password, plus Google OAuth via Supabase. Apple login deferred (extra config + Apple developer account; easy to add later via Supabase provider toggle).
- **Favorites & booking history**: two new DB tables (SQL written for your review first — see §7).
- **Styling**: Tailwind CSS v4 with the design tokens from the prototype.

## 2. Tech stack

| Concern | Choice | Why |
|---|---|---|
| Framework | Next.js 15 (App Router, TypeScript) | Latest stable, Vercel-native |
| Styling | Tailwind CSS v4 | Design tokens as theme; no component library — the prototype's design system is fully custom and small |
| DB/auth | `@supabase/supabase-js` + `@supabase/ssr` | Cookie-based session, middleware route protection; client-side queries after login (app is a highly interactive single-view SPA, matching the prototype) |
| Server state | TanStack Query | Caching/dedup of Supabase reads (attractions, passes, availability), optimistic updates for likes |
| Errors | `@sentry/nextjs` | Client + server + source maps (env vars already in `.env`) |
| Analytics | `posthog-js` (+ `posthog-node` only if server events needed later) | Autocapture + explicit event taxonomy (§8) |
| Fonts | `next/font/google`: Fraunces + Plus Jakarta Sans | Same faces as prototype; no font file copying |
| Images | `next/image` with remote patterns | `hero_image_local` (R2 CDN) primary, `hero_image` fallback; no image file copying (§6) |

Local state (selected date, filters, sheets/modals) is plain React state — no Redux/Zustand needed.

## 3. Screens & routes

The prototype has 6 screens + overlays. Route mapping:

| Route | Prototype screen | Notes |
|---|---|---|
| `/login`, `/signup` | Auth (login / signup / verify modes) | Google button on both; signup collects first name, ZIP, library cards |
| `/` | Home | Sticky glass header + search, date strip ("Any day" / Today / 4 quick days / calendar sheet), sort (Nearest / A–Z), filter chips (Free Pass, Email Pass, Liked), promo banner, attraction card list with infinite scroll, sold-out divider |
| `/a/[slug]` | Attraction detail | Blur-up hero, expandable info (hours/prices/contact), month calendar with per-day status + cheapest price, ticket cards per buy-box, booking bottom sheet |
| `/account` | Account | Name, ZIP, links to cards & bookings, logout |
| `/account/history` | Booking history | List + delete confirm |
| (overlay) | Library card picker | Full-screen overlay usable from signup, account, and detail; max 3 cards; optional card number per library |
| (overlays) | Booking sheet, calendar sheet, pickup bubble, outcome modal (ask → share → feedback), toasts | Client components |

Middleware (`@supabase/ssr`) redirects unauthenticated users to `/login` and authenticated users away from `/login`/`/signup`.

Business logic ported from `app-lib.js` (~320 lines) into typed modules: haversine distance, ZIP→centroid, deal parser (`FREE` / `-50%` / `$N off`), buy-box grouping, status ranking, booking URL rewrite, clipboard + external open. This logic is proven — port it, don't redesign it.

## 4. Design system (Tailwind theme)

From the prototype: brand green `#0F6E56` (primary gradient `#178a6b→#0f6e56`), ink `#294d40`, muted ladder `#4c6357/#7e9488/#9aa79f`, warm canvas `#fdf2e7` with radial peach gradient, borders `#ece2d6`-family, glass `rgba(255,248,240,.72)` + `backdrop-blur`, status colors (available `#2f9163`, limited `#c2691a`, error `#b3261e`), method colors (email green, pickup amber `#E8A23D`, pickup&return orange `#DD6C3C`), like heart `#e0556b`. Fraunces for display, Plus Jakarta Sans for body; 16px inputs (iOS zoom guard); pill/20/12/10 radius scale; the 5 keyframe animations (pulse, spin, slideUp, fade, pop) with the prototype's easing. Max content width 440px, `100dvh` layouts.

## 5. Data mapping (design → DB)

Prototype ran on static JSON; production reads Supabase (`mpp` + `app` schemas — both API-exposed, verified). Reads use the user's session (RLS `authenticated` SELECT policies already in place).

| Design data | DB source | Notes |
|---|---|---|
| attractions.json (93) | `mpp.attraction` (93 enabled) | Same fields: slug, name, description, address jsonb, lat/lon, prices jsonb, hours jsonb, reservation jsonb, hero_image, hero_image_local |
| libraries.json (59) | `mpp.library` (59) | town, slug, name; geo/address/hours live on branches in DB |
| branches.json (44) | `mpp.library_branch` (97) | DB has a branch row for every library (`is_primary`); lat/lon, address, hours here |
| passes.json (1025) | `mpp.pass` (1199 enabled) | **Keyed by `library_branch_id` (not library_id)** — join branch→library; `pass_form`, `coupon` jsonb (summary, capacity, audience_policies), `source_url` |
| availability maps | `mpp.pass_availability` | (pass_id, date, status); statuses match: available/limited/booked/unavailable/closed. Use this table, not the `*_legacy` ones |
| wallet.email/name/zip | `auth.users` + `app.customer` (id FK→auth.users, email, zip, address) | Created on signup |
| wallet.cards[] + barcodes | `app.customer_card` (customer_id, library_id, card_number, relation) | Card picker writes here |
| wallet.liked[] | **missing — new table** `app.customer_favorite` (§7) | |
| wallet.history[] | **missing — new table** `app.customer_booking` (§7) | |
| zip-centroids.json (703) | **not in DB** — bundle JSON as static app asset | ~30 KB, pure lookup data; fine to ship in the bundle |

Query shape: one initial load per session (attractions + libraries + branches + user's cards/favorites), then availability fetched per attraction-set + date window on demand, cached by TanStack Query. Volumes are small (93 attractions, ~1.2k passes).

## 6. Images

- Primary: `attraction.hero_image_local` — R2 public CDN URLs (`https://pub-….r2.dev/mpp/attraction_images/<slug>.jpg`). All 93 enabled attractions have one.
- Fallback: `attraction.hero_image` (original remote URL) if `hero_image_local` is null or errors at runtime (client `onError` swap); final fallback: branded placeholder div.
- `next/image` everywhere with `remotePatterns` for `pub-*.r2.dev` (hero_image domains are arbitrary → those render `unoptimized`).
- Size adaptation per usage: list card thumbnail (`104px` column, `sizes="104px"`), detail hero (full-width 30vh, blur-up via CSS blur while loading), OG/share images later if needed. Vercel image optimization resizes/serves WebP/AVIF automatically.
- No image files copied into the repo.

## 7. DB changes (SQL for your approval — NOT applied until you approve)

A file `db/2026-07-26-front-app-tables.sql` will contain, for review:

1. `app.customer_favorite` (customer_id FK→app.customer ON DELETE CASCADE, attraction_id FK→mpp.attraction, created_at; PK (customer_id, attraction_id)) + RLS: owner ALL (`customer_id = auth.uid()`).
2. `app.customer_booking` (id uuid PK, customer_id FK, attraction_id FK, pass_id FK→mpp.pass, visit_date date, booked_at timestamptz, offer_summary text, pass_form text, library_name text, branch_name text) + RLS owner ALL. (Denormalized display fields so history survives pass/library changes — matches prototype's history record shape.)
3. GRANTs on both tables to `authenticated`.

Also to verify at implementation time (read-only check, no change without approval): `authenticated` has table-level GRANTs on `mpp.attraction/library/library_branch/pass/pass_availability` (policies exist; admin portal suggests grants exist too).

## 8. Logging & analytics (as much as possible — per requirement)

**Sentry** (`@sentry/nextjs` wizard config, DSN from `.env`): client + server + edge configs, source-map upload in CI (SENTRY_AUTH_TOKEN), user context set on login (id only, no email in events), breadcrumbs on, `tracesSampleRate` low (0.1), replay on errors only.

**PostHog** (`posthog-js`): initialized in a client provider, `identify(user_id)` on login + `reset()` on logout, super props `app_env` (from `NEXT_PUBLIC_VERCEL_ENV`), autocapture + pageview/pageleave on, session recording enabled. Explicit event taxonomy:

- Auth: `signup_started`, `signup_completed`, `login_succeeded`, `login_failed`, `google_login_clicked`, `logout`
- Browse: `search_performed` (query length, result count), `sort_changed`, `filter_toggled` (which chip), `date_selected` (quick-day vs calendar vs any-day), `attraction_card_viewed` (impression via IntersectionObserver), `attraction_opened`, `attraction_liked`/`unliked`, `list_scrolled_page` (infinite-scroll depth)
- Detail: `detail_calendar_month_changed`, `detail_info_expanded`, `pickup_bubble_opened`, `share_clicked`
- Booking funnel (the money path): `booking_sheet_opened`, `booking_branch_changed`, `booking_card_selected`, `booking_redirected` (pass_form, attraction, library), `booking_outcome_yes`/`booking_outcome_no`, `booking_feedback_submitted`, `booking_deleted`
- Cards: `card_picker_opened` (context), `card_added`/`removed`, `card_number_filled`, `card_limit_hit`
- Promo: `promo_shown`/`promo_clicked`/`promo_dismissed`

## 9. Gaps & follow-ups (design ↔ DB mismatches)

| Gap | Impact | Plan |
|---|---|---|
| No favorites/history tables | Liked chip + history screen | New tables (§7), pending your SQL approval |
| `zip-centroids.json` not in DB | ZIP→location for distance sort | Bundle JSON in app (accepted); unresolved customer ZIPs use configured Cambridge ZIP `02138` |
| 9 attractions have null lat/lon | No distance shown | Render without distance, sort them last; fix data later in admin portal |
| Availability window is rolling | Calendar bounds | Query the latest current/future date from `mpp.pass_availability`; empty or stale data clamps to today |
| `attraction.categories` existed in prototype JSON but not in DB | None — the UI never used categories | No action |
| Prototype's demo auth / localStorage wallet | Replaced by real Supabase auth + tables | By design |
| Google OAuth provider | Login button | Needs enabling in Supabase dashboard (Google client ID/secret) — I'll flag when we get there; you configure |
| `mpp.card.user_id` FK → `admin.admin_user`, and `app.customer_card.card_id` was NOT NULL | Customers couldn't store their own library card | Per review: decouple the two card systems — `db/2026-07-26-customer-card-decouple.sql` drops `customer_card.card_id` (and the dead `card_customer_read` policy on `mpp.card`), makes `library_id` NOT NULL, adds a plain `customer_id` index. Multiple cards per library per customer stay allowed (shared-account households) |

## 9a. Feature spec: offer selection & "Free available" (updated 2026-07-26)

**Which offer a Home card shows** (ported from the prototype's `listPick`):
method priority first, then distance — NOT price. Email passes win over
physical; among email boxes, free first then biggest savings. With no email
box, the nearest physical pickup wins regardless of deal. So a nearer half-price
pickup can display over a farther free one — deliberate "pickup convenience
first" tradeoff. (Switching to price-priority is a one-line sort change if ever
wanted.)

**"Free available" hint on Home cards** (tiered, per review):
1. Displayed offer already free → no hint.
2. One of the user's own cards can book a free pass here → `Free available ›`
   (standard ink color — actionable).
3. Only libraries the user does NOT hold offer free → muted gray
   `Free with another card ›` (informational, not misleading).

**Detail page**: below the ticket list, a "Free with another library card"
section lists every not-held library offering a FREE pass for the attraction,
with the note that their card is required. Example driving the feature:
Harvard Museums of Science and Culture — 26 libraries at −50%, BPL free.

**Capacity text mapping** ("Up to 4 people" / "2 cars" on tickets):
comes from `mpp.pass.coupon.capacity` → `{n: int, kind: people|vehicle|ticket|unspecified}`.
Render rule (prototype `capacityText`): no `n` → show nothing;
kind people/absent → "Up to N people"; vehicle → "N car(s)".

## 9b. Data gaps: missing pass capacity (queried 2026-07-26)

Of 1,199 enabled passes, **210 have `coupon.capacity.n = null`** (ticket shows
no capacity line) and 4 have `kind = "unspecified"`. To fix in source data /
admin portal. Worst attractions by missing-capacity pass count:

| attraction | passes missing capacity |
|---|---|
| ma-state-parks | 78 |
| trustees-of-reservations | 40 |
| jfk-library | 14 |
| historic-new-england | 10 |
| boston-harbor-island-ferry | 8 |
| garden-in-the-woods-native-plant-trust | 8 |
| the-childrens-piazza | 7 |
| isabella-stewart-gardner-museum | 6 |
| peabody-essex-museum | 5 |
| paddle-boston | 4 |

Reproduce list: `select a.slug, count(*) from mpp.pass p join mpp.attraction a
on a.id=p.attraction_id where p.enabled and (p.coupon->'capacity' is null or
p.coupon->'capacity'->>'n' is null) group by 1 order by 2 desc;`

## 10. Phases (each ends with your review; per your >5-file rule)

1. **Scaffold** — `create-next-app` (TS, App Router, Tailwind v4), fonts, theme tokens, `.env` wiring, Sentry + PostHog providers, Supabase clients + middleware. Verify: app boots, auth redirect works.
2. **Auth screens** — login / signup / verify, Google button, `app.customer` row creation, card picker in signup flow (needs §7 SQL approved for nothing yet — cards use existing `customer_card`). Verify: real signup/login round-trip.
3. **Home** — data loading, search/sort/filters/date strip, attraction cards, infinite scroll, promo banner, calendar sheet. Verify: list matches prototype behavior against live data.
4. **Detail + booking** — hero, info panel, detail calendar, buy-boxes, booking sheet, outcome modal, history write. Requires §7 SQL applied.
5. **Account + history + polish** — account screen, history list/delete, favorites wiring, toasts, animations, mobile QA (iOS Safari), Lighthouse pass.
6. **Deploy** — Vercel project, env vars per environment, Sentry source maps, production smoke test. (I'll prepare config; deployment trigger is yours.)

## 11. Verification

- Each phase: `next build` + manual mobile-viewport walkthrough of the phase's screens against the prototype.
- Playwright is **not** planned for v1 (YAGNI) — the prototype logic ports with its behavior intact; add tests if regressions appear.
- One unit-test file for the ported pure logic (deal parser, buy-box grouping, status ranking) — the only non-trivial algorithms.

## 12. Runtime configuration update (2026-07-26)

- `NEXT_PUBLIC_DEFAULT_ZIP` replaces the fixed fallback coordinates. The
  configured ZIP is resolved through `zip-centroids.json` and fails explicitly
  when it is absent from that dataset.
- `NEXT_PUBLIC_SITE_URL` replaces the source-coded production sharing URL.
- Calendar end dates are derived from the latest current/future
  `mpp.pass_availability.date`; the previous fixed 71-day limit was removed.
- The three-card maximum remains a code-level rule. A future settings model
  should add global defaults and tier-specific overrides only after the
  `default` / `premium` / `admin` product model is approved.
- Configuration and availability boundary behavior now have dedicated Vitest
  coverage. See `README.md` and `docs/2026-07-26-deployment.md` for operating
  instructions.

## 13. Implemented behaviors & fixes (updated 2026-07-26)

### 13.1 Home promo banner show/dismiss mechanism

Logic lives in `lib/home-promo.ts` (unit-tested in `lib/home-promo.test.ts`),
rendered by `components/home/HomeScreen.tsx`.

- Two variants, picked by `getHomePromo({cardCount, dataReady, dismissed})`:
  - `addcard` — shown when the user has **0 library cards**; CTA routes to
    `/account` to add cards.
  - `share` — shown when the user has ≥1 card; CTA triggers the app share flow.
- The banner renders only when data is loaded (`dataReady`), card count is
  known, and it has not been dismissed.
- **Dismissal is per-day**: clicking ✕ writes localStorage key
  `mp_home_promo_v2_dismissed_<YYYY-MM-DD>` (see `homePromoDismissalKey`), so
  the promo reappears the next day. Bump the `v2` key prefix to force-reshow
  after a promo redesign.
- PostHog events: `promo_clicked` (with variant) and `promo_dismissed`.

### 13.2 Google OAuth flow

- Client: `components/auth/AuthScreen.tsx` → `supabase.auth.signInWithOAuth`
  with `provider: "google"` and `redirectTo: <origin>/auth/callback`.
- Server: `app/auth/callback/route.ts` handles both OAuth and
  email-confirmation redirects — exchanges `?code=` via
  `exchangeCodeForSession`, then redirects to `/` (or `/login?error=auth` on
  failure).
- First-login profile: signup collects name/ZIP/cards before a session exists,
  parked in localStorage (`lib/pending-profile.ts`, key `mpp_pending_profile`)
  and applied on the first authenticated view by
  `components/ProfileBootstrap.tsx`. Google first-time logins skip signup, so
  their `app.customer` row is created by the same bootstrap path with empty
  profile fields.
- Supabase dashboard: Google provider enabled with Google Cloud OAuth client
  ID/secret; authorized redirect URI is
  `https://<project-ref>.supabase.co/auth/v1/callback`.
- **Consent-screen branding (open item)**: Google shows
  "Sign in to <project-ref>.supabase.co" because the OAuth redirect URI is the
  Supabase domain. Two-step remedy:
  1. Google Cloud Console → OAuth consent screen → set App name "MuseumPapa"
     (+ logo; may trigger Google app verification).
  2. To replace the domain itself: Supabase custom domain add-on (Pro, ~$10/mo)
     e.g. `auth.museumpapa.com`, then update the Google OAuth client redirect
     URI and authorized domains accordingly.

### 13.3 Logout cache fix

`logout()` in `components/account/AccountScreen.tsx` now calls
`queryClient.clear()` after `supabase.auth.signOut()`. Root cause: the
TanStack Query cache lives in the root provider (`app/providers.tsx`) and
survives client-side navigation; query keys (`my-profile`, `my-cards`,
`my-bookings`, `my-favorites`) are not scoped by user id, so logging in as a
different user without a full page refresh served the previous user's cached
data. Clearing the cache on logout removes the stale data; PostHog `reset()`
and Sentry user unset happen in the same function.
