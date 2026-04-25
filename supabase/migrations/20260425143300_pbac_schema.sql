-- 1. System Config (Emergency Read-Only Mode)
CREATE TABLE IF NOT EXISTS public.system_config (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Default system state
INSERT INTO public.system_config (key, value) VALUES ('status', '{"mode": "NORMAL"}') ON CONFLICT DO NOTHING;

-- 2. PBAC Tables
CREATE TABLE IF NOT EXISTS public.permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT UNIQUE NOT NULL,
  description TEXT
);

CREATE TABLE IF NOT EXISTS public.role_permissions (
  role public.app_role NOT NULL,
  permission_id UUID REFERENCES public.permissions(id) ON DELETE CASCADE,
  PRIMARY KEY (role, permission_id)
);

-- 3. Seed Permissions
INSERT INTO public.permissions (name, description) VALUES
  ('manage_users', 'Can manage society profiles and join requests'),
  ('manage_roles', 'Can assign or remove roles within the society'),
  ('manage_budgets', 'Can create, review, and approve budgets and transactions'),
  ('manage_events', 'Can create and update events'),
  ('manage_media', 'Can manage social accounts and content posts'),
  ('manage_tasks', 'Can create and assign tasks'),
  ('view_logs', 'Can view society audit and security logs')
ON CONFLICT (name) DO NOTHING;

-- Helper to seed role permissions
DO $$
DECLARE
  p_users UUID := (SELECT id FROM public.permissions WHERE name = 'manage_users');
  p_roles UUID := (SELECT id FROM public.permissions WHERE name = 'manage_roles');
  p_budgets UUID := (SELECT id FROM public.permissions WHERE name = 'manage_budgets');
  p_events UUID := (SELECT id FROM public.permissions WHERE name = 'manage_events');
  p_media UUID := (SELECT id FROM public.permissions WHERE name = 'manage_media');
  p_tasks UUID := (SELECT id FROM public.permissions WHERE name = 'manage_tasks');
  p_logs UUID := (SELECT id FROM public.permissions WHERE name = 'view_logs');
BEGIN
  -- Clear existing mapping just in case
  DELETE FROM public.role_permissions;

  -- SUPER_ADMIN & TEACHER get everything
  INSERT INTO public.role_permissions (role, permission_id) VALUES 
    ('SUPER_ADMIN', p_users), ('SUPER_ADMIN', p_roles), ('SUPER_ADMIN', p_budgets), ('SUPER_ADMIN', p_events), ('SUPER_ADMIN', p_media), ('SUPER_ADMIN', p_tasks), ('SUPER_ADMIN', p_logs),
    ('TEACHER', p_users), ('TEACHER', p_roles), ('TEACHER', p_budgets), ('TEACHER', p_events), ('TEACHER', p_media), ('TEACHER', p_tasks), ('TEACHER', p_logs);

  -- PRESIDENT & VP
  INSERT INTO public.role_permissions (role, permission_id) VALUES 
    ('PRESIDENT', p_users), ('PRESIDENT', p_roles), ('PRESIDENT', p_budgets), ('PRESIDENT', p_events), ('PRESIDENT', p_media), ('PRESIDENT', p_tasks),
    ('VP', p_users), ('VP', p_roles), ('VP', p_budgets), ('VP', p_events), ('VP', p_media), ('VP', p_tasks);

  -- ACCOUNTANT
  INSERT INTO public.role_permissions (role, permission_id) VALUES ('ACCOUNTANT', p_budgets);

  -- EVENT_MANAGER
  INSERT INTO public.role_permissions (role, permission_id) VALUES ('EVENT_MANAGER', p_events), ('EVENT_MANAGER', p_tasks);

  -- SECRETARY
  INSERT INTO public.role_permissions (role, permission_id) VALUES ('SECRETARY', p_tasks);

  -- MEDIA_HEAD
  INSERT INTO public.role_permissions (role, permission_id) VALUES ('MEDIA_HEAD', p_media);
END $$;

-- 4. PBAC Core Function
CREATE OR REPLACE FUNCTION public.has_permission(_user_id UUID, _society_id UUID, _permission TEXT)
RETURNS BOOLEAN
LANGUAGE SQL STABLE SECURITY DEFINER AS $$
  SELECT EXISTS (
    SELECT 1 
    FROM public.user_roles ur
    JOIN public.role_permissions rp ON ur.role = rp.role
    JOIN public.permissions p ON rp.permission_id = p.id
    WHERE ur.user_id = _user_id 
      AND (ur.society_id = _society_id OR ur.role = 'SUPER_ADMIN')
      AND p.name = _permission
  );
$$;

-- Global emergency mode check
CREATE OR REPLACE FUNCTION public.is_read_only()
RETURNS BOOLEAN
LANGUAGE SQL STABLE SECURITY DEFINER AS $$
  SELECT COALESCE((value->>'mode') = 'READ_ONLY', false) FROM public.system_config WHERE key = 'status';
$$;

-- 5. Rewrite RLS Policies using PBAC
-- We'll replace the hardcoded RBAC policies on core tables.
-- (This drops old policies and adds new ones)

-- Profiles
DROP POLICY IF EXISTS "President or VP update society members" ON public.profiles;
DROP POLICY IF EXISTS "Teacher updates society members" ON public.profiles;
CREATE POLICY "PBAC manage society members" ON public.profiles FOR UPDATE TO authenticated
USING (public.has_permission(auth.uid(), society_id, 'manage_users') AND NOT public.is_read_only())
WITH CHECK (public.has_permission(auth.uid(), society_id, 'manage_users'));

-- User Roles
DROP POLICY IF EXISTS "President or VP assign society roles" ON public.user_roles;
DROP POLICY IF EXISTS "Teacher assigns society roles" ON public.user_roles;
CREATE POLICY "PBAC assign society roles" ON public.user_roles FOR INSERT TO authenticated
WITH CHECK (public.has_permission(auth.uid(), society_id, 'manage_roles') AND role NOT IN ('SUPER_ADMIN','TEACHER') AND NOT public.is_read_only());

DROP POLICY IF EXISTS "President or VP delete society roles" ON public.user_roles;
DROP POLICY IF EXISTS "Teacher deletes society roles" ON public.user_roles;
CREATE POLICY "PBAC delete society roles" ON public.user_roles FOR DELETE TO authenticated
USING (public.has_permission(auth.uid(), society_id, 'manage_roles') AND role NOT IN ('SUPER_ADMIN','TEACHER') AND NOT public.is_read_only());

-- Join Requests
DROP POLICY IF EXISTS "President or VP process join requests" ON public.join_requests;
DROP POLICY IF EXISTS "Teacher process join requests" ON public.join_requests;
CREATE POLICY "PBAC process join requests" ON public.join_requests FOR UPDATE TO authenticated
USING (public.has_permission(auth.uid(), society_id, 'manage_users') AND NOT public.is_read_only())
WITH CHECK (public.has_permission(auth.uid(), society_id, 'manage_users'));

-- Budgets
DROP POLICY IF EXISTS "Society finance roles update budgets" ON public.budgets;
DROP POLICY IF EXISTS "Teacher manages budgets" ON public.budgets;
CREATE POLICY "PBAC manage budgets" ON public.budgets FOR UPDATE TO authenticated
USING (public.has_permission(auth.uid(), society_id, 'manage_budgets') AND NOT public.is_read_only())
WITH CHECK (public.has_permission(auth.uid(), society_id, 'manage_budgets'));

-- Events
DROP POLICY IF EXISTS "Event managers and execs create events" ON public.events;
CREATE POLICY "PBAC create events" ON public.events FOR INSERT TO authenticated
WITH CHECK (public.has_permission(auth.uid(), society_id, 'manage_events') AND NOT public.is_read_only());

DROP POLICY IF EXISTS "Event managers and execs update events" ON public.events;
CREATE POLICY "PBAC update events" ON public.events FOR UPDATE TO authenticated
USING (public.has_permission(auth.uid(), society_id, 'manage_events') AND NOT public.is_read_only())
WITH CHECK (public.has_permission(auth.uid(), society_id, 'manage_events'));

-- Tasks
DROP POLICY IF EXISTS "Execs and event managers create tasks" ON public.tasks;
CREATE POLICY "PBAC create tasks" ON public.tasks FOR INSERT TO authenticated
WITH CHECK (public.has_permission(auth.uid(), society_id, 'manage_tasks') AND NOT public.is_read_only());

-- Media
DROP POLICY IF EXISTS "Media+exec create content posts" ON public.content_posts;
CREATE POLICY "PBAC create media posts" ON public.content_posts FOR INSERT TO authenticated
WITH CHECK (public.has_permission(auth.uid(), society_id, 'manage_media') AND NOT public.is_read_only());


-- 6. Anomaly Detection (Impossible Travel & Risk Score)
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS risk_score TEXT DEFAULT 'LOW';

-- Distance function (Haversine formula in miles * 1.609 for km)
CREATE OR REPLACE FUNCTION public.calculate_distance(lat1 FLOAT, lon1 FLOAT, lat2 FLOAT, lon2 FLOAT)
RETURNS FLOAT LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE
  R FLOAT := 6371; -- Earth radius in km
  dLat FLOAT;
  dLon FLOAT;
  a FLOAT;
  c FLOAT;
BEGIN
  IF lat1 IS NULL OR lon1 IS NULL OR lat2 IS NULL OR lon2 IS NULL THEN RETURN 0; END IF;
  dLat := radians(lat2 - lat1);
  dLon := radians(lon2 - lon1);
  a := sin(dLat/2) * sin(dLat/2) + cos(radians(lat1)) * cos(radians(lat2)) * sin(dLon/2) * sin(dLon/2);
  c := 2 * atan2(sqrt(a), sqrt(1-a));
  RETURN R * c;
END;
$$;

-- Trigger to check impossible travel on audit_logs
CREATE OR REPLACE FUNCTION public.check_impossible_travel()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  prev_log RECORD;
  dist FLOAT;
  hours_diff FLOAT;
  speed FLOAT;
BEGIN
  IF NEW.action != 'LOGIN' OR NEW.latitude IS NULL OR NEW.longitude IS NULL THEN
    RETURN NEW;
  END IF;

  -- Find the most recent login with coordinates
  SELECT latitude, longitude, created_at INTO prev_log
  FROM public.audit_logs
  WHERE user_id = NEW.user_id AND action = 'LOGIN' AND id != NEW.id AND latitude IS NOT NULL
  ORDER BY created_at DESC LIMIT 1;

  IF FOUND THEN
    dist := public.calculate_distance(prev_log.latitude, prev_log.longitude, NEW.latitude, NEW.longitude);
    hours_diff := EXTRACT(EPOCH FROM (NEW.created_at - prev_log.created_at)) / 3600.0;
    
    IF hours_diff > 0 THEN
      speed := dist / hours_diff;
      -- Flag if speed is > 1000 km/h and distance > 200 km (avoids slight GPS drift issues)
      IF speed > 1000 AND dist > 200 THEN
        -- Increase risk score
        UPDATE public.profiles SET risk_score = 'HIGH' WHERE id = NEW.user_id;
        
        -- Also add a specific anomaly log
        INSERT INTO public.audit_logs (user_id, user_email, action, metadata)
        VALUES (NEW.user_id, NEW.user_email, 'ANOMALY_DETECTED', 
          jsonb_build_object('type', 'impossible_travel', 'speed_kmh', speed, 'dist_km', dist));
      END IF;
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_impossible_travel ON public.audit_logs;
CREATE TRIGGER trg_impossible_travel
AFTER INSERT ON public.audit_logs
FOR EACH ROW EXECUTE FUNCTION public.check_impossible_travel();
