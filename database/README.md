# Database schema

`schema.sql` contains the full `public` schema dump (tables, types, functions, triggers, views, RLS policies) generated via `pg_dump --schema-only -n public` against the live Lovable Cloud database.

## Highlights added in Turn 4 / Turn 5

- `rate_limits` — fixed-window counters used by edge functions for ad-hoc throttling. Service-role only.
- `event_rsvps` (+ `rsvp_status` enum, `handle_rsvp_capacity` trigger) — RSVP with auto-waitlist when `events.capacity` is reached.
- `event_feedback` — per-member rating + comment after an event is APPROVED.
- `society_assets` (+ `society-assets` storage bucket) — file storage scoped to society members.
- `threads` + `thread_messages` — society-scoped discussions; realtime enabled.
- `api_keys` — hashed API keys (SHA-256, prefix shown), scopes, revoked/last-used tracking.
- `user_roles.expires_at` — time-bound role grants; `has_role()` ignores expired rows; sweep via `expire-roles` edge function.
- Views: `reputation_scores` (security_invoker, scoped to caller's society) and `society_benchmarks` (anonymized cross-society aggregates).

## Edge functions touching the schema

- `approve-budget`, `decide-event`, `assign-role` — Zod-validated bodies, ad-hoc rate limiting, central `notify` + `audit` helpers in `supabase/functions/_shared/auth.ts`.
- `manage-api-keys` — issue/revoke API keys (President / VP).
- `public-api` — read-only external API authenticated via `X-API-Key` header.
- `expire-roles` — sweeps expired role grants; runnable by super admin or via `x-cron-secret`.

## Regenerate

```bash
PGPASSWORD=$PGPASSWORD pg_dump --schema-only --no-owner --no-privileges \
  -n public "$SUPABASE_DB_URL" > database/schema.sql
```
