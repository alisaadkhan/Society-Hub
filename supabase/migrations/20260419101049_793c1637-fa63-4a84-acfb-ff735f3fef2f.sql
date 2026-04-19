-- Enums
CREATE TYPE public.event_status AS ENUM ('DRAFT','PROPOSED','APPROVED','COMPLETED','CANCELLED');
CREATE TYPE public.task_status AS ENUM ('TODO','IN_PROGRESS','DONE');
CREATE TYPE public.task_priority AS ENUM ('LOW','MEDIUM','HIGH');

-- Events
CREATE TABLE public.events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id uuid NOT NULL REFERENCES public.societies(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  event_date timestamptz NOT NULL,
  location text,
  budget_allocated numeric NOT NULL DEFAULT 0,
  attendance_count integer NOT NULL DEFAULT 0,
  status public.event_status NOT NULL DEFAULT 'DRAFT',
  qr_token uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
  poster_url text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_events_society ON public.events(society_id);
CREATE INDEX idx_events_status ON public.events(status);

ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Society members view events" ON public.events FOR SELECT TO authenticated
USING (society_id = public.get_user_society(auth.uid()) OR public.has_role(auth.uid(),'SUPER_ADMIN'));

CREATE POLICY "Event managers and execs create events" ON public.events FOR INSERT TO authenticated
WITH CHECK (
  society_id = public.get_user_society(auth.uid())
  AND (public.has_role(auth.uid(),'EVENT_MANAGER') OR public.has_role(auth.uid(),'PRESIDENT') OR public.has_role(auth.uid(),'VP'))
);

CREATE POLICY "Event managers and execs update events" ON public.events FOR UPDATE TO authenticated
USING (
  society_id = public.get_user_society(auth.uid())
  AND (public.has_role(auth.uid(),'EVENT_MANAGER') OR public.has_role(auth.uid(),'PRESIDENT') OR public.has_role(auth.uid(),'VP'))
)
WITH CHECK (society_id = public.get_user_society(auth.uid()));

CREATE POLICY "Execs delete events" ON public.events FOR DELETE TO authenticated
USING (
  society_id = public.get_user_society(auth.uid())
  AND (public.has_role(auth.uid(),'PRESIDENT') OR public.has_role(auth.uid(),'VP'))
);

CREATE POLICY "Super admin manages events" ON public.events FOR ALL TO authenticated
USING (public.has_role(auth.uid(),'SUPER_ADMIN'))
WITH CHECK (public.has_role(auth.uid(),'SUPER_ADMIN'));

CREATE TRIGGER trg_events_updated BEFORE UPDATE ON public.events
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Attendance
CREATE TABLE public.event_attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  scanned_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(event_id, user_id)
);
CREATE INDEX idx_attendance_event ON public.event_attendance(event_id);

ALTER TABLE public.event_attendance ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Society members view event attendance" ON public.event_attendance FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.events e
    WHERE e.id = event_attendance.event_id
      AND (e.society_id = public.get_user_society(auth.uid()) OR public.has_role(auth.uid(),'SUPER_ADMIN'))
  )
);

CREATE POLICY "Members self check-in" ON public.event_attendance FOR INSERT TO authenticated
WITH CHECK (
  user_id = auth.uid()
  AND EXISTS (
    SELECT 1 FROM public.events e
    WHERE e.id = event_attendance.event_id
      AND e.society_id = public.get_user_society(auth.uid())
      AND e.status = 'APPROVED'
  )
);

-- Tasks
CREATE TABLE public.tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id uuid NOT NULL REFERENCES public.societies(id) ON DELETE CASCADE,
  event_id uuid REFERENCES public.events(id) ON DELETE SET NULL,
  title text NOT NULL,
  description text,
  assignee_id uuid,
  status public.task_status NOT NULL DEFAULT 'TODO',
  priority public.task_priority NOT NULL DEFAULT 'MEDIUM',
  due_date timestamptz,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_tasks_society ON public.tasks(society_id);
CREATE INDEX idx_tasks_assignee ON public.tasks(assignee_id);
CREATE INDEX idx_tasks_event ON public.tasks(event_id);

ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;

-- Interns: only their own tasks
CREATE POLICY "Society members view tasks" ON public.tasks FOR SELECT TO authenticated
USING (
  (society_id = public.get_user_society(auth.uid())
    AND NOT public.has_role(auth.uid(),'INTERN'))
  OR (public.has_role(auth.uid(),'INTERN') AND assignee_id = auth.uid())
  OR public.has_role(auth.uid(),'SUPER_ADMIN')
);

CREATE POLICY "Execs and event managers create tasks" ON public.tasks FOR INSERT TO authenticated
WITH CHECK (
  society_id = public.get_user_society(auth.uid())
  AND (public.has_role(auth.uid(),'PRESIDENT') OR public.has_role(auth.uid(),'VP')
       OR public.has_role(auth.uid(),'SECRETARY') OR public.has_role(auth.uid(),'EVENT_MANAGER'))
);

CREATE POLICY "Execs update any task; interns update own status only" ON public.tasks FOR UPDATE TO authenticated
USING (
  society_id = public.get_user_society(auth.uid())
  AND (
    public.has_role(auth.uid(),'PRESIDENT') OR public.has_role(auth.uid(),'VP')
    OR public.has_role(auth.uid(),'SECRETARY') OR public.has_role(auth.uid(),'EVENT_MANAGER')
    OR (public.has_role(auth.uid(),'INTERN') AND assignee_id = auth.uid())
  )
)
WITH CHECK (society_id = public.get_user_society(auth.uid()));

CREATE POLICY "Execs delete tasks" ON public.tasks FOR DELETE TO authenticated
USING (
  society_id = public.get_user_society(auth.uid())
  AND (public.has_role(auth.uid(),'PRESIDENT') OR public.has_role(auth.uid(),'VP') OR public.has_role(auth.uid(),'EVENT_MANAGER'))
);

CREATE POLICY "Super admin manages tasks" ON public.tasks FOR ALL TO authenticated
USING (public.has_role(auth.uid(),'SUPER_ADMIN'))
WITH CHECK (public.has_role(auth.uid(),'SUPER_ADMIN'));

CREATE TRIGGER trg_tasks_updated BEFORE UPDATE ON public.tasks
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Atomic attendance increment helper (used by edge function via service role; safe to expose)
CREATE OR REPLACE FUNCTION public.increment_attendance(_event_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.events SET attendance_count = attendance_count + 1, updated_at = now()
  WHERE id = _event_id;
$$;

-- Storage bucket for event posters
INSERT INTO storage.buckets (id, name, public) VALUES ('event-media','event-media', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Public read event-media" ON storage.objects FOR SELECT
USING (bucket_id = 'event-media');

CREATE POLICY "Event managers upload event-media" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'event-media'
  AND (public.has_role(auth.uid(),'EVENT_MANAGER') OR public.has_role(auth.uid(),'MEDIA_HEAD')
       OR public.has_role(auth.uid(),'PRESIDENT') OR public.has_role(auth.uid(),'VP'))
);

CREATE POLICY "Event managers update event-media" ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'event-media'
  AND (public.has_role(auth.uid(),'EVENT_MANAGER') OR public.has_role(auth.uid(),'MEDIA_HEAD')
       OR public.has_role(auth.uid(),'PRESIDENT') OR public.has_role(auth.uid(),'VP'))
);

CREATE POLICY "Event managers delete event-media" ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'event-media'
  AND (public.has_role(auth.uid(),'EVENT_MANAGER') OR public.has_role(auth.uid(),'MEDIA_HEAD')
       OR public.has_role(auth.uid(),'PRESIDENT') OR public.has_role(auth.uid(),'VP'))
);