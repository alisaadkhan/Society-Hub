
-- ============================================================
-- ENUMS
-- ============================================================
CREATE TYPE public.app_role AS ENUM (
  'SUPER_ADMIN','PRESIDENT','VP','SECRETARY','ACCOUNTANT',
  'EVENT_MANAGER','MEDIA_HEAD','MEMBER','INTERN'
);

CREATE TYPE public.society_status AS ENUM ('PENDING_APPROVAL','ACTIVE','SUSPENDED');
CREATE TYPE public.join_request_status AS ENUM ('PENDING','APPROVED','REJECTED');
CREATE TYPE public.budget_status AS ENUM ('DRAFT','EXECUTIVE_REVIEW','PENDING_ADMIN','APPROVED','REJECTED');
CREATE TYPE public.budget_comment_type AS ENUM ('SUGGESTION','REPLY');
CREATE TYPE public.transaction_type AS ENUM ('DEBIT','CREDIT');

-- ============================================================
-- UTIL: updated_at trigger
-- ============================================================
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ============================================================
-- UNIVERSITIES
-- ============================================================
CREATE TABLE public.universities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  domain TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.universities ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER trg_universities_updated BEFORE UPDATE ON public.universities
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================
-- SOCIETIES
-- ============================================================
CREATE TABLE public.societies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  university_id UUID NOT NULL REFERENCES public.universities(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  status public.society_status NOT NULL DEFAULT 'PENDING_APPROVAL',
  president_id UUID,
  vp_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.societies ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_societies_university ON public.societies(university_id);
CREATE TRIGGER trg_societies_updated BEFORE UPDATE ON public.societies
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================
-- PROFILES
-- ============================================================
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  name TEXT,
  society_id UUID REFERENCES public.societies(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_profiles_society ON public.profiles(society_id);
CREATE TRIGGER trg_profiles_updated BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================
-- USER ROLES
-- ============================================================
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  society_id UUID REFERENCES public.societies(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, role, society_id)
);
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_user_roles_user ON public.user_roles(user_id);

-- ============================================================
-- SECURITY DEFINER HELPERS
-- ============================================================
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  );
$$;

CREATE OR REPLACE FUNCTION public.get_user_society(_user_id UUID)
RETURNS UUID
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT society_id FROM public.profiles WHERE id = _user_id;
$$;

-- ============================================================
-- AUTO-CREATE PROFILE ON SIGNUP
-- ============================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, name)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data ->> 'name', split_part(NEW.email,'@',1))
  )
  ON CONFLICT (id) DO NOTHING;

  -- Default role: MEMBER (will be elevated by admin/president as needed)
  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'MEMBER')
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================
-- JOIN REQUESTS
-- ============================================================
CREATE TABLE public.join_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  society_id UUID NOT NULL REFERENCES public.societies(id) ON DELETE CASCADE,
  desired_role public.app_role NOT NULL DEFAULT 'MEMBER',
  status public.join_request_status NOT NULL DEFAULT 'PENDING',
  processed_by_id UUID REFERENCES auth.users(id),
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.join_requests ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_join_requests_society ON public.join_requests(society_id);
CREATE INDEX idx_join_requests_user ON public.join_requests(user_id);
CREATE TRIGGER trg_join_requests_updated BEFORE UPDATE ON public.join_requests
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================
-- BUDGETS
-- ============================================================
CREATE TABLE public.budgets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES public.societies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  total_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  status public.budget_status NOT NULL DEFAULT 'DRAFT',
  version INT NOT NULL DEFAULT 1,
  admin_remarks TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.budgets ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_budgets_society ON public.budgets(society_id);
CREATE TRIGGER trg_budgets_updated BEFORE UPDATE ON public.budgets
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================
-- BUDGET LINE ITEMS
-- ============================================================
CREATE TABLE public.budget_line_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  budget_id UUID NOT NULL REFERENCES public.budgets(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  category TEXT,
  amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  resolved BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.budget_line_items ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_line_items_budget ON public.budget_line_items(budget_id);
CREATE TRIGGER trg_line_items_updated BEFORE UPDATE ON public.budget_line_items
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================
-- BUDGET COMMENTS
-- ============================================================
CREATE TABLE public.budget_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  budget_id UUID NOT NULL REFERENCES public.budgets(id) ON DELETE CASCADE,
  line_item_id UUID REFERENCES public.budget_line_items(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  comment TEXT NOT NULL,
  type public.budget_comment_type NOT NULL DEFAULT 'SUGGESTION',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.budget_comments ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_comments_budget ON public.budget_comments(budget_id);

-- ============================================================
-- TRANSACTIONS
-- ============================================================
CREATE TABLE public.transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES public.societies(id) ON DELETE CASCADE,
  amount NUMERIC(14,2) NOT NULL,
  type public.transaction_type NOT NULL,
  description TEXT NOT NULL,
  receipt_url TEXT,
  fiscal_year TEXT NOT NULL,
  created_by UUID REFERENCES auth.users(id),
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_transactions_society ON public.transactions(society_id);
CREATE TRIGGER trg_transactions_updated BEFORE UPDATE ON public.transactions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================
-- AUDIT LOGS
-- ============================================================
CREATE TABLE public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  user_email TEXT,
  action TEXT NOT NULL,
  ip_address TEXT,
  location_city TEXT,
  location_country TEXT,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_audit_user ON public.audit_logs(user_id);
CREATE INDEX idx_audit_created ON public.audit_logs(created_at DESC);

-- ============================================================
-- RLS POLICIES
-- ============================================================

-- universities: everyone authenticated can read; only super admin writes
CREATE POLICY "Universities readable by authenticated"
  ON public.universities FOR SELECT TO authenticated USING (true);
CREATE POLICY "Super admin manages universities"
  ON public.universities FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'SUPER_ADMIN'))
  WITH CHECK (public.has_role(auth.uid(),'SUPER_ADMIN'));

-- societies: everyone authenticated can read (needed to apply); admin manages
CREATE POLICY "Societies readable by authenticated"
  ON public.societies FOR SELECT TO authenticated USING (true);
CREATE POLICY "Super admin manages societies"
  ON public.societies FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'SUPER_ADMIN'))
  WITH CHECK (public.has_role(auth.uid(),'SUPER_ADMIN'));
CREATE POLICY "President or VP can update own society"
  ON public.societies FOR UPDATE TO authenticated
  USING (id = public.get_user_society(auth.uid())
         AND (public.has_role(auth.uid(),'PRESIDENT') OR public.has_role(auth.uid(),'VP')))
  WITH CHECK (id = public.get_user_society(auth.uid()));

-- profiles: own profile + super admin sees all + same-society members readable
CREATE POLICY "Users view own profile"
  ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid()
         OR public.has_role(auth.uid(),'SUPER_ADMIN')
         OR (society_id IS NOT NULL AND society_id = public.get_user_society(auth.uid())));
CREATE POLICY "Users update own profile"
  ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid()) WITH CHECK (id = auth.uid());
CREATE POLICY "Super admin manages profiles"
  ON public.profiles FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'SUPER_ADMIN'))
  WITH CHECK (public.has_role(auth.uid(),'SUPER_ADMIN'));
CREATE POLICY "President or VP update society members"
  ON public.profiles FOR UPDATE TO authenticated
  USING (society_id = public.get_user_society(auth.uid())
         AND (public.has_role(auth.uid(),'PRESIDENT') OR public.has_role(auth.uid(),'VP')))
  WITH CHECK (society_id = public.get_user_society(auth.uid()));

-- user_roles: user can see own; super admin manages all; president/vp manage roles in own society (server enforces no PRESIDENT/VP escalation)
CREATE POLICY "Users see own roles"
  ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = auth.uid()
         OR public.has_role(auth.uid(),'SUPER_ADMIN')
         OR (society_id IS NOT NULL AND society_id = public.get_user_society(auth.uid())
             AND (public.has_role(auth.uid(),'PRESIDENT') OR public.has_role(auth.uid(),'VP'))));
CREATE POLICY "Super admin manages roles"
  ON public.user_roles FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'SUPER_ADMIN'))
  WITH CHECK (public.has_role(auth.uid(),'SUPER_ADMIN'));
CREATE POLICY "President or VP assign society roles"
  ON public.user_roles FOR INSERT TO authenticated
  WITH CHECK (society_id = public.get_user_society(auth.uid())
             AND role NOT IN ('SUPER_ADMIN','PRESIDENT','VP')
             AND (public.has_role(auth.uid(),'PRESIDENT') OR public.has_role(auth.uid(),'VP')));
CREATE POLICY "President or VP delete society roles"
  ON public.user_roles FOR DELETE TO authenticated
  USING (society_id = public.get_user_society(auth.uid())
         AND role NOT IN ('SUPER_ADMIN','PRESIDENT','VP')
         AND (public.has_role(auth.uid(),'PRESIDENT') OR public.has_role(auth.uid(),'VP')));

-- join_requests
CREATE POLICY "Users view own join requests"
  ON public.join_requests FOR SELECT TO authenticated
  USING (user_id = auth.uid()
         OR public.has_role(auth.uid(),'SUPER_ADMIN')
         OR (society_id = public.get_user_society(auth.uid())
             AND (public.has_role(auth.uid(),'PRESIDENT') OR public.has_role(auth.uid(),'VP'))));
CREATE POLICY "Users create own join request"
  ON public.join_requests FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());
CREATE POLICY "President or VP process join requests"
  ON public.join_requests FOR UPDATE TO authenticated
  USING (society_id = public.get_user_society(auth.uid())
         AND (public.has_role(auth.uid(),'PRESIDENT') OR public.has_role(auth.uid(),'VP')))
  WITH CHECK (society_id = public.get_user_society(auth.uid()));
CREATE POLICY "Super admin manages join requests"
  ON public.join_requests FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'SUPER_ADMIN'))
  WITH CHECK (public.has_role(auth.uid(),'SUPER_ADMIN'));

-- budgets
CREATE POLICY "Society members view budgets"
  ON public.budgets FOR SELECT TO authenticated
  USING (society_id = public.get_user_society(auth.uid())
         OR public.has_role(auth.uid(),'SUPER_ADMIN'));
CREATE POLICY "Accountant creates budgets"
  ON public.budgets FOR INSERT TO authenticated
  WITH CHECK (society_id = public.get_user_society(auth.uid())
             AND public.has_role(auth.uid(),'ACCOUNTANT'));
CREATE POLICY "Society finance roles update budgets"
  ON public.budgets FOR UPDATE TO authenticated
  USING (society_id = public.get_user_society(auth.uid())
         AND (public.has_role(auth.uid(),'ACCOUNTANT')
              OR public.has_role(auth.uid(),'PRESIDENT')
              OR public.has_role(auth.uid(),'VP')))
  WITH CHECK (society_id = public.get_user_society(auth.uid()));
CREATE POLICY "Super admin manages budgets"
  ON public.budgets FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'SUPER_ADMIN'))
  WITH CHECK (public.has_role(auth.uid(),'SUPER_ADMIN'));

-- budget_line_items: scope via parent budget's society
CREATE POLICY "Society members view line items"
  ON public.budget_line_items FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.budgets b
    WHERE b.id = budget_id
      AND (b.society_id = public.get_user_society(auth.uid())
           OR public.has_role(auth.uid(),'SUPER_ADMIN'))
  ));
CREATE POLICY "Accountant manages line items"
  ON public.budget_line_items FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.budgets b
    WHERE b.id = budget_id
      AND b.society_id = public.get_user_society(auth.uid())
      AND public.has_role(auth.uid(),'ACCOUNTANT')
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.budgets b
    WHERE b.id = budget_id
      AND b.society_id = public.get_user_society(auth.uid())
      AND public.has_role(auth.uid(),'ACCOUNTANT')
  ));

-- budget_comments
CREATE POLICY "Society members view budget comments"
  ON public.budget_comments FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.budgets b
    WHERE b.id = budget_id
      AND (b.society_id = public.get_user_society(auth.uid())
           OR public.has_role(auth.uid(),'SUPER_ADMIN'))
  ));
CREATE POLICY "Society finance roles add comments"
  ON public.budget_comments FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid()
             AND EXISTS (
               SELECT 1 FROM public.budgets b
               WHERE b.id = budget_id
                 AND b.society_id = public.get_user_society(auth.uid())
                 AND (public.has_role(auth.uid(),'ACCOUNTANT')
                      OR public.has_role(auth.uid(),'PRESIDENT')
                      OR public.has_role(auth.uid(),'VP'))
             ));

-- transactions
CREATE POLICY "Society members view transactions"
  ON public.transactions FOR SELECT TO authenticated
  USING (society_id = public.get_user_society(auth.uid())
         OR public.has_role(auth.uid(),'SUPER_ADMIN'));
CREATE POLICY "Accountant manages transactions"
  ON public.transactions FOR ALL TO authenticated
  USING (society_id = public.get_user_society(auth.uid())
         AND public.has_role(auth.uid(),'ACCOUNTANT'))
  WITH CHECK (society_id = public.get_user_society(auth.uid())
             AND public.has_role(auth.uid(),'ACCOUNTANT'));

-- audit_logs: super admin only read; inserts come from edge function (service role bypasses RLS)
CREATE POLICY "Super admin reads audit logs"
  ON public.audit_logs FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'SUPER_ADMIN'));
