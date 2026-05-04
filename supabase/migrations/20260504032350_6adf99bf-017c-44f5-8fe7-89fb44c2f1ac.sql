
-- 1. Defense-in-depth: explicit deny policies on social_account_secrets for non-service roles
CREATE POLICY "Deny anon access to secrets" ON public.social_account_secrets
  AS RESTRICTIVE FOR ALL TO anon USING (false) WITH CHECK (false);
CREATE POLICY "Deny authenticated access to secrets" ON public.social_account_secrets
  AS RESTRICTIVE FOR ALL TO authenticated USING (false) WITH CHECK (false);

-- 2. Tighten realtime channel policies: require society scoping for ALL extensions including postgres_changes
DROP POLICY IF EXISTS "Authenticated users read realtime by society" ON realtime.messages;
CREATE POLICY "Authenticated users read realtime by society"
ON realtime.messages FOR SELECT TO authenticated
USING (
  topic LIKE '%' || COALESCE(public.get_user_society(auth.uid())::text, '___no_society___') || '%'
);

-- 3. Society-scoped role check overload (additive; existing has_role kept for backwards compat)
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role, _society_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id
      AND role = _role
      AND (society_id IS NULL OR society_id = _society_id)
      AND (expires_at IS NULL OR expires_at > now())
  );
$$;
