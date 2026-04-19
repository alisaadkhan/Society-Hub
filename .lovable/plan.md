
## Phase 2 — Events, Attendance & Tasks

Builds on the existing foundation. Adds the Event Manager and Intern roles' core workflows.

### Database additions
- `events` (id, society_id, name, description, date, location, budget_allocated, attendance_count, status: DRAFT | PROPOSED | APPROVED | COMPLETED | CANCELLED, qr_token uuid, created_by)
- `event_attendance` (id, event_id, user_id, scanned_at) — unique (event_id, user_id)
- `tasks` (id, society_id, event_id nullable, title, description, assignee_id, status: TODO | IN_PROGRESS | DONE, priority, due_date, created_by)
- RLS:
  - Society members see society's events/tasks; only their own attendance
  - Event Manager + Executive: full CRUD on events/tasks within society
  - Interns: SELECT only their own assigned tasks; UPDATE only `status` on their own tasks
  - President/VP: approve PROPOSED events
- Storage bucket `event-media` (public read, Event Manager + Media Head write) for event posters

### Edge functions
- `mark-attendance` — validates `qr_token` + event status, inserts attendance row, increments `attendance_count` atomically, idempotent per user
- `propose-event` — validates state, transitions DRAFT → PROPOSED

### Pages

**Event Manager** `/society/events`
- Events list with status chips, "+ New Event" dialog
- Event detail page `/society/events/:id`:
  - Edit details, allocate budget (PKR), set date/location
  - "Propose to Executive" button (DRAFT → PROPOSED)
  - QR code panel (renders `qrcode.react` from `qr_token`) — printable
  - Attendance roster table (live count, scanned time per member)
  - Linked tasks section

**Executive approval**
- Add "Pending Events" tab to Executive Dashboard — approve/reject PROPOSED events

**Kanban Task Board** `/society/tasks`
- Three columns (TODO / IN_PROGRESS / DONE), drag-and-drop with `@dnd-kit/core`
- Filter by event, assignee
- "+ New Task" dialog — assign to society members (excluding President/VP from assignee list optional)
- Visible to Event Manager, President, VP, Secretary

**Intern dashboard** `/intern/tasks`
- Read-only list of tasks where `assignee_id = me`
- Single action: mark DONE (status update only — no edit, no financial nav links in sidebar)
- Sidebar restricted: only "My Tasks" + profile

**QR Scanner** `/scan` (mobile-first)
- Uses `html5-qrcode` library, requests camera permission
- On scan → POST to `mark-attendance` edge function with token
- Big success/error feedback, continuous scan mode toggle
- Accessible to Event Manager (to scan others) and any society member (self check-in)

### Routing & shell
- Sidebar gains: Events, Tasks (role-gated)
- Intern role gets a separate slim shell — no finance/admin links
- New `ProtectedRoute` allowances for `EVENT_MANAGER`, `INTERN`

### Seed additions
- 1 sample APPROVED event "Robotics Workshop 2025" with PKR 50,000 allocated, future date, generated qr_token
- 3 sample tasks across all 3 columns assigned to the seeded member

### Out of scope (Phase 3+)
- Media Head workflows, geo-IP heatmap visualization, email/push notifications, BYO-API-key AI module, public event registration for non-members
