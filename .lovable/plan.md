
## Multi-Tenant University Society Management System — Phase 1

A dark, modern dashboard SaaS for universities to manage societies, with full role-based access, budget workflow, and finance tooling. Phase 1 covers Foundation + Budget + Finance. Events/QR/Kanban/audit-heatmap come in later phases.

### Stack
- React + TypeScript + Vite + Tailwind + shadcn/ui (dark theme, slate surfaces with a vibrant indigo/violet accent and gold/green/grey role badges).
- Lovable Cloud (Supabase) for Postgres, Auth (email/password), Edge Functions, Storage, RLS.
- `xlsx` library for ledger export, `jspdf` for the read-only annual report.
- Geo-IP via `ip-api.com` called from an edge function on login.

### Database (RLS-enforced multi-tenant isolation by `society_id` / `university_id`)
- `universities`, `societies` (status: PENDING_APPROVAL | ACTIVE | SUSPENDED)
- `profiles` (id ↔ auth.users, name, email, society_id)
- `user_roles` (separate table — enum: SUPER_ADMIN, PRESIDENT, VP, SECRETARY, ACCOUNTANT, EVENT_MANAGER, MEDIA_HEAD, MEMBER, INTERN) with `has_role()` SECURITY DEFINER function
- `join_requests` (PENDING | APPROVED | REJECTED)
- `budgets` (DRAFT | EXECUTIVE_REVIEW | PENDING_ADMIN | APPROVED | REJECTED, version)
- `budget_line_items`, `budget_comments` (SUGGESTION | REPLY, optional line_item_id)
- `transactions` (DEBIT | CREDIT, fiscal_year, receipt_url)
- `audit_logs` (action, ip, city, country, metadata)
- Stubs reserved for `events`, `tasks` (later phases)

### Edge Functions
- `log-login` — captures IP, calls ip-api.com, writes `audit_logs`
- `submit-budget-to-admin` — validates state, transitions to PENDING_ADMIN
- `export-ledger-xlsx` — returns XLSX buffer for accountant
- `generate-annual-report` — produces read-only PDF, notifies admin

### Pages & Flows

**Auth & shell**
- `/auth` — sign in / sign up (email + password)
- Post-login router → redirects by primary role
- Persistent dark sidebar with role-aware nav, role badge in header (gold President, green Accountant, grey Member, etc.), `<PKRAmount>` component everywhere money is shown

**Onboarding**
- New user with no society → "Join a Society" screen → pick society + desired role → creates `JoinRequest`

**Super Admin** `/admin/*`
- Dashboard with KPI tiles (societies, pending approvals, active budgets)
- Society Registry — approve/reject pending societies, suspend, override President/VP
- Pending Budgets — review `PENDING_ADMIN` budgets, approve/reject with remarks
- Security Logs — table of logins with email, time, IP, city, country (filter/search)

**President / VP** `/society/executive`
- Executive dashboard
- **Budget Negotiation Split-Screen** — left: editable line items in PKR; right: comment thread; "Suggest Change" on a row creates a SUGGESTION comment and flips status to `EXECUTIVE_REVIEW`; "Submit to Admin" button moves it to `PENDING_ADMIN`
- Manage Roles — promote members to Secretary / Accountant / Event Manager / Media Head / Intern (President/VP promotions blocked, server-enforced)
- Approval Queue — approve/reject join requests

**Accountant** `/society/finance`
- Budget Builder — create budget with dynamic line items (PKR formatted inputs), submit to Executive
- Negotiation View — see President's comments per line item, edit amounts, mark "Resolved" (REPLY comment)
- Transaction Ledger — full CRUD, receipt upload to storage
- "Export Ledger to XLSX" button
- "Generate Annual Report (PKR)" button → read-only PDF + admin notification

**Member** `/member`
- Simple dashboard: their society, their role badge, society announcements placeholder

### Security
- Roles in dedicated `user_roles` table (never on profile)
- All RLS policies use `has_role(auth.uid(), 'role')` security-definer function
- Server-side enforcement that PRESIDENT/VP cannot be assigned via the role-assignment endpoint (admin-only)
- Zod validation in every edge function

### Seed Data
- University: **National University of Sciences and Technology**
- Society: **Robotics Club** (ACTIVE)
- Users (all with known demo passwords shown after build):
  - admin@nust.edu.pk — SUPER_ADMIN
  - president@nust.edu.pk — PRESIDENT
  - accountant@nust.edu.pk — ACCOUNTANT
  - member@nust.edu.pk — MEMBER
- Sample budget "Spring Semester 2025" in `EXECUTIVE_REVIEW` with 4 line items and 2 existing President comments, so the negotiation workspace is immediately demoable
- A handful of sample transactions for the ledger

### Out of scope (Phase 2+)
Events module, QR attendance scanner, Kanban task board for interns, media head workflows, geo-IP heatmap visualization, email notifications.
