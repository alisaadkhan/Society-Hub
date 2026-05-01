-- 1) Notifications table
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  society_id uuid,
  title text NOT NULL,
  body text,
  category text NOT NULL DEFAULT 'INFO',
  link text,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON public.notifications(user_id, created_at DESC);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own notifications" ON public.notifications
  FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE POLICY "Users mark own notifications read" ON public.notifications
  FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY "Super admin views all notifications" ON public.notifications
  FOR SELECT TO authenticated USING (has_role(auth.uid(), 'SUPER_ADMIN'));

-- 2) Reputation view
CREATE OR REPLACE VIEW public.reputation_scores AS
SELECT
  p.id AS user_id,
  p.name,
  p.society_id,
  COALESCE(att.cnt, 0) * 2
    + COALESCE(tdone.cnt, 0) * 5
    + COALESCE(ev.cnt, 0) * 10
    + COALESCE(bud.cnt, 0) * 8 AS score,
  COALESCE(att.cnt, 0)  AS attendance_count,
  COALESCE(tdone.cnt, 0) AS tasks_done,
  COALESCE(ev.cnt, 0)   AS events_organized,
  COALESCE(bud.cnt, 0)  AS budgets_approved
FROM public.profiles p
LEFT JOIN (
  SELECT user_id, count(*)::int AS cnt FROM public.event_attendance GROUP BY user_id
) att ON att.user_id = p.id
LEFT JOIN (
  SELECT assignee_id AS user_id, count(*)::int AS cnt FROM public.tasks WHERE status='DONE' GROUP BY assignee_id
) tdone ON tdone.user_id = p.id
LEFT JOIN (
  SELECT created_by AS user_id, count(*)::int AS cnt FROM public.events WHERE status='APPROVED' GROUP BY created_by
) ev ON ev.user_id = p.id
LEFT JOIN (
  SELECT created_by AS user_id, count(*)::int AS cnt FROM public.budgets WHERE status='APPROVED' GROUP BY created_by
) bud ON bud.user_id = p.id;

GRANT SELECT ON public.reputation_scores TO authenticated;

-- 3) Tighten approval RLS: only service role can change approval-sensitive statuses.
-- Replace permissive UPDATE policies that allowed presidents/VPs to flip statuses directly.

-- Budgets: keep society finance roles able to edit DRAFT/PENDING_* but block direct APPROVED/REJECTED via trigger.
CREATE OR REPLACE FUNCTION public.guard_budget_status()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF NEW.status IN ('APPROVED','REJECTED') AND OLD.status <> NEW.status THEN
    -- Only service_role (edge function) may set final approval
    IF current_setting('request.jwt.claims', true)::jsonb->>'role' <> 'service_role' THEN
      RAISE EXCEPTION 'Budget approval must go through approval workflow';
    END IF;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_guard_budget_status ON public.budgets;
CREATE TRIGGER trg_guard_budget_status BEFORE UPDATE ON public.budgets
  FOR EACH ROW EXECUTE FUNCTION public.guard_budget_status();

CREATE OR REPLACE FUNCTION public.guard_event_status()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF NEW.status IN ('APPROVED','CANCELLED','REJECTED') AND OLD.status <> NEW.status THEN
    IF current_setting('request.jwt.claims', true)::jsonb->>'role' <> 'service_role' THEN
      RAISE EXCEPTION 'Event status changes must go through approval workflow';
    END IF;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_guard_event_status ON public.events;
CREATE TRIGGER trg_guard_event_status BEFORE UPDATE ON public.events
  FOR EACH ROW EXECUTE FUNCTION public.guard_event_status();

-- 4) Realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.budgets;
ALTER PUBLICATION supabase_realtime ADD TABLE public.events;
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
ALTER PUBLICATION supabase_realtime ADD TABLE public.tasks;

ALTER TABLE public.budgets REPLICA IDENTITY FULL;
ALTER TABLE public.events REPLICA IDENTITY FULL;
ALTER TABLE public.notifications REPLICA IDENTITY FULL;
ALTER TABLE public.tasks REPLICA IDENTITY FULL;