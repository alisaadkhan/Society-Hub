-- 1. (Moved to previous migration)

-- 2. Update profiles for multi-tenant context
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS active_society_id UUID REFERENCES public.societies(id) ON DELETE SET NULL;

-- Update get_user_society to prefer active_society_id
CREATE OR REPLACE FUNCTION public.get_user_society(_user_id UUID)
RETURNS UUID
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(active_society_id, society_id) FROM public.profiles WHERE id = _user_id;
$$;

-- 3. Login Attempts Table (for rate limiting)
CREATE TABLE IF NOT EXISTS public.login_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ip_address TEXT,
  user_email TEXT,
  attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  success BOOLEAN NOT NULL DEFAULT false
);

CREATE INDEX IF NOT EXISTS idx_login_attempts_ip ON public.login_attempts(ip_address, attempt_at);
CREATE INDEX IF NOT EXISTS idx_login_attempts_email ON public.login_attempts(user_email, attempt_at);

-- 4. Audit Log Table Update
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS table_name TEXT;
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS record_id UUID;

-- 5. Audit Trigger Function
CREATE OR REPLACE FUNCTION public.log_crud_action()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    INSERT INTO public.audit_logs (user_id, action, table_name, record_id, metadata, created_at)
    VALUES (auth.uid(), TG_OP, TG_TABLE_NAME, OLD.id, jsonb_build_object('old', row_to_json(OLD)), now());
  ELSE
    INSERT INTO public.audit_logs (user_id, action, table_name, record_id, metadata, created_at)
    VALUES (auth.uid(), TG_OP, TG_TABLE_NAME, NEW.id, jsonb_build_object('new', row_to_json(NEW)), now());
  END IF;
  RETURN NULL;
END;
$$;

DO $$ BEGIN
  CREATE TRIGGER trg_audit_societies AFTER INSERT OR UPDATE OR DELETE ON public.societies FOR EACH ROW EXECUTE FUNCTION public.log_crud_action();
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TRIGGER trg_audit_budgets AFTER INSERT OR UPDATE OR DELETE ON public.budgets FOR EACH ROW EXECUTE FUNCTION public.log_crud_action();
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TRIGGER trg_audit_events AFTER INSERT OR UPDATE OR DELETE ON public.events FOR EACH ROW EXECUTE FUNCTION public.log_crud_action();
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- 6. TEACHER Role RLS Policies
CREATE POLICY "Teacher can update own society"
  ON public.societies FOR UPDATE TO authenticated
  USING (id = public.get_user_society(auth.uid()) AND public.has_role(auth.uid(),'TEACHER'))
  WITH CHECK (id = public.get_user_society(auth.uid()));

CREATE POLICY "Teacher updates society members"
  ON public.profiles FOR UPDATE TO authenticated
  USING (society_id = public.get_user_society(auth.uid()) AND public.has_role(auth.uid(),'TEACHER'))
  WITH CHECK (society_id = public.get_user_society(auth.uid()));

CREATE POLICY "Teacher assigns society roles"
  ON public.user_roles FOR INSERT TO authenticated
  WITH CHECK (society_id = public.get_user_society(auth.uid()) AND role NOT IN ('SUPER_ADMIN','TEACHER') AND public.has_role(auth.uid(),'TEACHER'));

CREATE POLICY "Teacher deletes society roles"
  ON public.user_roles FOR DELETE TO authenticated
  USING (society_id = public.get_user_society(auth.uid()) AND role NOT IN ('SUPER_ADMIN','TEACHER') AND public.has_role(auth.uid(),'TEACHER'));

CREATE POLICY "Teacher process join requests"
  ON public.join_requests FOR UPDATE TO authenticated
  USING (society_id = public.get_user_society(auth.uid()) AND public.has_role(auth.uid(),'TEACHER'))
  WITH CHECK (society_id = public.get_user_society(auth.uid()));

CREATE POLICY "Teacher manages budgets"
  ON public.budgets FOR ALL TO authenticated
  USING (society_id = public.get_user_society(auth.uid()) AND public.has_role(auth.uid(),'TEACHER'))
  WITH CHECK (society_id = public.get_user_society(auth.uid()));

CREATE POLICY "Teacher manages line items"
  ON public.budget_line_items FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.budgets b WHERE b.id = budget_id AND b.society_id = public.get_user_society(auth.uid()) AND public.has_role(auth.uid(),'TEACHER')))
  WITH CHECK (EXISTS (SELECT 1 FROM public.budgets b WHERE b.id = budget_id AND b.society_id = public.get_user_society(auth.uid()) AND public.has_role(auth.uid(),'TEACHER')));

CREATE POLICY "Teacher reads society audit logs"
  ON public.audit_logs FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'TEACHER')
    AND user_id IN (SELECT user_id FROM public.user_roles WHERE society_id = public.get_user_society(auth.uid()))
  );
