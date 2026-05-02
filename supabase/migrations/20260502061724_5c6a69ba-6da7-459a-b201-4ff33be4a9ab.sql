
-- ============================================================
-- 1. RATE LIMITS (service-role only)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.rate_limits (
  id BIGSERIAL PRIMARY KEY,
  bucket_key TEXT NOT NULL,
  window_started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  count INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_rate_limits_bucket_window ON public.rate_limits (bucket_key, window_started_at DESC);
ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;
-- No policies: service role bypasses RLS; clients cannot read.

-- ============================================================
-- 2. EVENTS: capacity + waitlist support
-- ============================================================
ALTER TABLE public.events
  ADD COLUMN IF NOT EXISTS capacity INT,
  ADD COLUMN IF NOT EXISTS allow_waitlist BOOLEAN NOT NULL DEFAULT true;

-- ============================================================
-- 3. EVENT RSVPS
-- ============================================================
DO $$ BEGIN
  CREATE TYPE public.rsvp_status AS ENUM ('GOING','WAITLIST','CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.event_rsvps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL,
  user_id UUID NOT NULL,
  status public.rsvp_status NOT NULL DEFAULT 'GOING',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (event_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_event_rsvps_event ON public.event_rsvps(event_id);
ALTER TABLE public.event_rsvps ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Society members view rsvps" ON public.event_rsvps FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.events e
                 WHERE e.id = event_rsvps.event_id
                   AND (e.society_id = public.get_user_society(auth.uid())
                        OR public.has_role(auth.uid(),'SUPER_ADMIN'))));

CREATE POLICY "Members insert own rsvp" ON public.event_rsvps FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid()
              AND EXISTS (SELECT 1 FROM public.events e
                          WHERE e.id = event_rsvps.event_id
                            AND e.society_id = public.get_user_society(auth.uid())
                            AND e.status = 'APPROVED'));

CREATE POLICY "Members update own rsvp" ON public.event_rsvps FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY "Members delete own rsvp" ON public.event_rsvps FOR DELETE TO authenticated
  USING (user_id = auth.uid());

-- Trigger: auto-promote to WAITLIST when capacity is full at insert time.
CREATE OR REPLACE FUNCTION public.handle_rsvp_capacity()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE cap INT; going_count INT;
BEGIN
  SELECT capacity INTO cap FROM public.events WHERE id = NEW.event_id;
  IF cap IS NULL THEN RETURN NEW; END IF;
  IF NEW.status = 'GOING' THEN
    SELECT count(*) INTO going_count FROM public.event_rsvps
      WHERE event_id = NEW.event_id AND status = 'GOING' AND id <> NEW.id;
    IF going_count >= cap THEN NEW.status := 'WAITLIST'; END IF;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_rsvp_capacity ON public.event_rsvps;
CREATE TRIGGER trg_rsvp_capacity BEFORE INSERT OR UPDATE ON public.event_rsvps
  FOR EACH ROW EXECUTE FUNCTION public.handle_rsvp_capacity();

-- ============================================================
-- 4. EVENT FEEDBACK
-- ============================================================
CREATE TABLE IF NOT EXISTS public.event_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL,
  user_id UUID NOT NULL,
  rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (event_id, user_id)
);
ALTER TABLE public.event_feedback ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Society members view feedback" ON public.event_feedback FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.events e
                 WHERE e.id = event_feedback.event_id
                   AND (e.society_id = public.get_user_society(auth.uid())
                        OR public.has_role(auth.uid(),'SUPER_ADMIN'))));

CREATE POLICY "Members write own feedback" ON public.event_feedback FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid()
              AND EXISTS (SELECT 1 FROM public.events e
                          WHERE e.id = event_feedback.event_id
                            AND e.society_id = public.get_user_society(auth.uid())
                            AND e.status = 'APPROVED'));

CREATE POLICY "Members update own feedback" ON public.event_feedback FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY "Members delete own feedback" ON public.event_feedback FOR DELETE TO authenticated
  USING (user_id = auth.uid());

-- ============================================================
-- 5. SOCIETY ASSETS
-- ============================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('society-assets', 'society-assets', true)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.society_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL,
  uploaded_by UUID,
  name TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  mime_type TEXT,
  size_bytes BIGINT,
  kind TEXT NOT NULL DEFAULT 'OTHER',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_society_assets_society ON public.society_assets(society_id);
ALTER TABLE public.society_assets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Society members read assets" ON public.society_assets FOR SELECT TO authenticated
  USING (society_id = public.get_user_society(auth.uid()) OR public.has_role(auth.uid(),'SUPER_ADMIN'));

CREATE POLICY "Society members upload assets" ON public.society_assets FOR INSERT TO authenticated
  WITH CHECK (society_id = public.get_user_society(auth.uid()) AND uploaded_by = auth.uid());

CREATE POLICY "Uploader or exec deletes asset" ON public.society_assets FOR DELETE TO authenticated
  USING (uploaded_by = auth.uid()
         OR (society_id = public.get_user_society(auth.uid())
             AND (public.has_role(auth.uid(),'PRESIDENT') OR public.has_role(auth.uid(),'VP')))
         OR public.has_role(auth.uid(),'SUPER_ADMIN'));

-- Storage policies for society-assets bucket: read public, write/delete by society members.
DO $$ BEGIN
  CREATE POLICY "society-assets read" ON storage.objects FOR SELECT
    USING (bucket_id = 'society-assets');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY "society-assets write" ON storage.objects FOR INSERT TO authenticated
    WITH CHECK (bucket_id = 'society-assets'
                AND (storage.foldername(name))[1] = public.get_user_society(auth.uid())::text);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY "society-assets delete" ON storage.objects FOR DELETE TO authenticated
    USING (bucket_id = 'society-assets'
           AND (storage.foldername(name))[1] = public.get_user_society(auth.uid())::text);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ============================================================
-- 6. THREADS & MESSAGES
-- ============================================================
CREATE TABLE IF NOT EXISTS public.threads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL,
  title TEXT NOT NULL,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.threads ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Society members read threads" ON public.threads FOR SELECT TO authenticated
  USING (society_id = public.get_user_society(auth.uid()) OR public.has_role(auth.uid(),'SUPER_ADMIN'));
CREATE POLICY "Society members create threads" ON public.threads FOR INSERT TO authenticated
  WITH CHECK (society_id = public.get_user_society(auth.uid()) AND created_by = auth.uid());
CREATE POLICY "Authors or exec delete threads" ON public.threads FOR DELETE TO authenticated
  USING (created_by = auth.uid()
         OR (society_id = public.get_user_society(auth.uid())
             AND (public.has_role(auth.uid(),'PRESIDENT') OR public.has_role(auth.uid(),'VP'))));

CREATE TABLE IF NOT EXISTS public.thread_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id UUID NOT NULL,
  author_id UUID NOT NULL,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_thread_messages_thread ON public.thread_messages(thread_id, created_at);
ALTER TABLE public.thread_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Society members read messages" ON public.thread_messages FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.threads t
                 WHERE t.id = thread_messages.thread_id
                   AND (t.society_id = public.get_user_society(auth.uid())
                        OR public.has_role(auth.uid(),'SUPER_ADMIN'))));

CREATE POLICY "Society members write messages" ON public.thread_messages FOR INSERT TO authenticated
  WITH CHECK (author_id = auth.uid()
              AND EXISTS (SELECT 1 FROM public.threads t
                          WHERE t.id = thread_messages.thread_id
                            AND t.society_id = public.get_user_society(auth.uid())));

CREATE POLICY "Authors update own messages" ON public.thread_messages FOR UPDATE TO authenticated
  USING (author_id = auth.uid()) WITH CHECK (author_id = auth.uid());

CREATE POLICY "Authors or exec delete messages" ON public.thread_messages FOR DELETE TO authenticated
  USING (author_id = auth.uid()
         OR EXISTS (SELECT 1 FROM public.threads t
                    WHERE t.id = thread_messages.thread_id
                      AND t.society_id = public.get_user_society(auth.uid())
                      AND (public.has_role(auth.uid(),'PRESIDENT') OR public.has_role(auth.uid(),'VP'))));

-- ============================================================
-- 7. API KEYS
-- ============================================================
CREATE TABLE IF NOT EXISTS public.api_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL,
  name TEXT NOT NULL,
  key_prefix TEXT NOT NULL UNIQUE,
  key_hash TEXT NOT NULL,
  scopes TEXT[] NOT NULL DEFAULT ARRAY['read:events']::TEXT[],
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at TIMESTAMPTZ,
  last_used_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_api_keys_society ON public.api_keys(society_id);
ALTER TABLE public.api_keys ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Exec read api keys" ON public.api_keys FOR SELECT TO authenticated
  USING (society_id = public.get_user_society(auth.uid())
         AND (public.has_role(auth.uid(),'PRESIDENT') OR public.has_role(auth.uid(),'VP'))
         OR public.has_role(auth.uid(),'SUPER_ADMIN'));
-- Insert/update/delete only via service-role edge function.

-- ============================================================
-- 8. ROLE EXPIRY
-- ============================================================
ALTER TABLE public.user_roles ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;

-- Make has_role respect expires_at.
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
      AND (expires_at IS NULL OR expires_at > now())
  );
$$;

-- ============================================================
-- 9. SOCIETY BENCHMARKS VIEW (anonymized)
-- ============================================================
CREATE OR REPLACE VIEW public.society_benchmarks
WITH (security_invoker = true) AS
SELECT
  s.id AS society_id,
  s.university_id,
  CASE WHEN s.id = public.get_user_society(auth.uid())
       OR public.has_role(auth.uid(),'SUPER_ADMIN')
       THEN s.name ELSE 'Society #' || substr(md5(s.id::text), 1, 6) END AS display_name,
  (s.id = public.get_user_society(auth.uid())) AS is_self,
  COALESCE((SELECT count(*) FROM public.events e
            WHERE e.society_id = s.id AND e.status = 'APPROVED'), 0) AS events_approved,
  COALESCE((SELECT count(*) FROM public.event_attendance ea
            JOIN public.events e ON e.id = ea.event_id
            WHERE e.society_id = s.id), 0) AS total_attendance,
  COALESCE((SELECT count(*) FROM public.profiles p WHERE p.society_id = s.id), 0) AS member_count,
  COALESCE((SELECT sum(b.total_amount) FROM public.budgets b
            WHERE b.society_id = s.id AND b.status = 'APPROVED'), 0) AS approved_budget
FROM public.societies s;

-- Restrict view to authenticated users via privilege grants (RLS is on underlying tables).
GRANT SELECT ON public.society_benchmarks TO authenticated;

-- ============================================================
-- 10. REPUTATION SCORES — restrict to same-society members
-- ============================================================
DROP VIEW IF EXISTS public.reputation_scores;
CREATE OR REPLACE VIEW public.reputation_scores
WITH (security_invoker = true) AS
SELECT
  p.id AS user_id,
  p.name,
  p.society_id,
  COALESCE(att.cnt, 0) AS attendance_count,
  COALESCE(tk.cnt, 0)  AS tasks_done,
  COALESCE(ev.cnt, 0)  AS events_organized,
  COALESCE(bg.cnt, 0)  AS budgets_approved,
  (COALESCE(att.cnt,0) * 5
   + COALESCE(tk.cnt,0) * 10
   + COALESCE(ev.cnt,0) * 25
   + COALESCE(bg.cnt,0) * 15) AS score
FROM public.profiles p
LEFT JOIN (SELECT user_id, count(*) cnt FROM public.event_attendance GROUP BY user_id) att ON att.user_id = p.id
LEFT JOIN (SELECT assignee_id AS user_id, count(*) cnt FROM public.tasks WHERE status='DONE' GROUP BY assignee_id) tk ON tk.user_id = p.id
LEFT JOIN (SELECT created_by AS user_id, count(*) cnt FROM public.events WHERE status='APPROVED' GROUP BY created_by) ev ON ev.user_id = p.id
LEFT JOIN (SELECT created_by AS user_id, count(*) cnt FROM public.budgets WHERE status='APPROVED' GROUP BY created_by) bg ON bg.user_id = p.id
WHERE p.society_id IS NOT NULL
  AND (p.society_id = public.get_user_society(auth.uid())
       OR public.has_role(auth.uid(),'SUPER_ADMIN'));

GRANT SELECT ON public.reputation_scores TO authenticated;

-- ============================================================
-- 11. REALTIME for new tables
-- ============================================================
ALTER PUBLICATION supabase_realtime ADD TABLE public.event_rsvps;
ALTER PUBLICATION supabase_realtime ADD TABLE public.thread_messages;
