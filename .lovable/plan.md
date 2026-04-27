## Goal

Add three reporting / management capabilities, one per role tier:

1. **Super Admin** — create societies (multiple), and view a global cross-society report.
2. **President / VP** — see a full society report: members with roles, activities (events attended, tasks done, budgets created, posts published).
3. **Admin global report** — every society's full record in one place.

No new tables are required; everything is derivable from existing data (`societies`, `profiles`, `user_roles`, `events`, `event_attendance`, `tasks`, `budgets`, `transactions`, `content_posts`).

---

## 1. Super Admin: Create Societies

On `/admin/societies` add a "New Society" button that opens a dialog:
- Name, description, university (Select from `universities`), assign President (Select from existing profiles by email search), optional VP.
- On submit:
  - `INSERT` into `societies` with `status = 'ACTIVE'` (admin-created skips approval).
  - Update assigned president's `profiles.society_id` and insert `user_roles { role: 'PRESIDENT', society_id }` (same for VP if chosen).
  - Audit log entry `SOCIETY_CREATED_BY_ADMIN`.
- Multiple societies allowed (no limit imposed yet — placeholder comment for future quota).

## 2. President / VP: Society Report

New page `/society/report` (nav item "Society Report", icon `FileText`, allow `PRESIDENT`, `VP`).

Sections:
- **Header**: society name, university, status, member count, total events held, total budget approved.
- **Team Roster table**: every profile in the society with all their roles (badges), join date, avatar.
- **Per-Member Activity** (expandable row or per-card):
  - Roles held
  - Events attended (count + last 5 with dates) from `event_attendance` joined with `events`
  - Tasks completed (`tasks` where `assignee_id = uid` and `status = 'DONE'`)
  - Budgets authored (`budgets.created_by`)
  - Content posts published (`content_posts.created_by`)
- **Society Activities timeline**: most recent events, budgets, posts merged & sorted by date.
- **Export**: "Download PDF" button using existing `jspdf` + `jspdf-autotable` (same pattern as `FiscalReports.tsx`).

## 3. Admin: Global Societies Report

New page `/admin/report` (nav item "Global Report", icon `FileSpreadsheet`, allow `SUPER_ADMIN`).

Sections:
- KPI strip: total societies, active vs suspended, total members, total events YTD, total budget value YTD.
- **Per-Society table** with: name, university, president, members, events held, budgets approved, posts published, status. Click row → expandable detail showing same per-society activity summary used in §2 (read-only).
- Export to PDF and XLSX (reuse `xlsx` + `jspdf` already in project).

## Navigation Updates

`src/components/AppShell.tsx` NAV array additions:
- `{ to: "/admin/report", label: "Global Report", icon: FileSpreadsheet, allow: ["SUPER_ADMIN"] }`
- `{ to: "/society/report", label: "Society Report", icon: FileText, allow: ["PRESIDENT","VP"] }`

`src/App.tsx` route registrations under the existing shell.

## Technical Notes

- All queries filter by `society_id` and rely on existing RLS — no policy changes needed; Super Admin policies already grant cross-society SELECT.
- Member activity counts are computed client-side from a handful of parallel `select count` and `select ... limit 5` queries per society (small data — single university scope).
- New society creation requires elevated writes the user already has via `Super admin manages societies`, `Super admin manages profiles`, `Super admin manages roles` policies — no migration needed.
- The "assign existing user as president" picker queries `profiles` directly (Super Admin can read all).
- Reports are read-only — no destructive actions in the new pages.

## Files to Create

- `src/pages/admin/CreateSocietyDialog.tsx` — dialog component used in `SocietyRegistry`.
- `src/pages/admin/GlobalReport.tsx`
- `src/pages/society/SocietyReport.tsx`

## Files to Edit

- `src/pages/admin/SocietyRegistry.tsx` — add "New Society" button + dialog.
- `src/components/AppShell.tsx` — two new nav entries.
- `src/App.tsx` — two new routes.

## Out of Scope (for this iteration)

- Society quota / limit per university (placeholder only).
- Editing society once created (already covered partially by suspend/reactivate).
- Drill-down on individual member activity beyond counts + last-5 lists.
