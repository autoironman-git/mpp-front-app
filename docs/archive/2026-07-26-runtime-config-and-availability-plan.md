# Runtime Configuration and Availability Plan

**Goal:** Remove mutable runtime values from application code, derive the
calendar boundary from database availability, and document the project's
architecture and operating requirements.

**Architecture:** Public, deployment-specific values are read through one
validated configuration module. Museum, library, pass, and availability data
remain sourced from Supabase. The availability query returns the database's
latest available date, while pure date-boundary logic keeps empty and stale
database states deterministic and testable.

**Tech stack:** Next.js 16 App Router, React 19, TypeScript, Supabase, TanStack
Query, and Vitest.

## Global Constraints

- Use Cambridge ZIP `02138` as the configured default location.
- Configure the public site URL outside application source.
- Keep the three-card limit in code until user-tier requirements are defined.
- Do not create a settings table before the future tier model is approved.
- Keep UI copy, styling values, and stable enum mappings in code.
- Do not modify or expose existing secret values.

## Phase 1: Public Runtime Configuration

- [x] Add failing tests for required public ZIP and site URL configuration.
- [x] Add a focused public configuration module with validation.
- [x] Derive the default location through the existing ZIP centroid mapping.
- [x] Use the configured site URL for sharing.
- [x] Add the public configuration keys to `.env.example`.

## Phase 2: Database-Driven Availability Boundary

- [x] Add failing tests for active, empty, and stale availability ranges.
- [x] Add a pure availability-boundary resolver.
- [x] Query the latest date from `mpp.pass_availability`.
- [x] Replace the fixed 71-day boundary in both calendars.
- [x] Keep the current day as the safe empty/stale-data boundary.

## Phase 3: Documentation and Verification

- [x] Document architecture, data flow, database ownership, environment
      variables, setup, verification, deployment, and troubleshooting.
- [x] Update the original project plan with the implemented decisions and the
      deferred tier-aware settings direction.
- [x] Run Vitest, TypeScript, ESLint, and a production build.
- [x] Report actual results and distinguish pre-existing failures.
