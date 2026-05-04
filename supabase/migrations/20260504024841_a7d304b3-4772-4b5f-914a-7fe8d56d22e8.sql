
-- 1. Event-media storage: scope writes to society folder (path: society_id/...)
DROP POLICY IF EXISTS "Event managers upload event-media" ON storage.objects;
DROP POLICY IF EXISTS "Event managers update event-media" ON storage.objects;
DROP POLICY IF EXISTS "Event managers delete event-media" ON storage.objects;

CREATE POLICY "Event managers upload event-media"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'event-media'
  AND (storage.foldername(name))[1] = public.get_user_society(auth.uid())::text
  AND (
    public.has_role(auth.uid(), 'EVENT_MANAGER'::app_role)
    OR public.has_role(auth.uid(), 'MEDIA_HEAD'::app_role)
    OR public.has_role(auth.uid(), 'PRESIDENT'::app_role)
    OR public.has_role(auth.uid(), 'VP'::app_role)
  )
);

CREATE POLICY "Event managers update event-media"
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'event-media'
  AND (storage.foldername(name))[1] = public.get_user_society(auth.uid())::text
  AND (
    public.has_role(auth.uid(), 'EVENT_MANAGER'::app_role)
    OR public.has_role(auth.uid(), 'MEDIA_HEAD'::app_role)
    OR public.has_role(auth.uid(), 'PRESIDENT'::app_role)
    OR public.has_role(auth.uid(), 'VP'::app_role)
  )
);

CREATE POLICY "Event managers delete event-media"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'event-media'
  AND (storage.foldername(name))[1] = public.get_user_society(auth.uid())::text
  AND (
    public.has_role(auth.uid(), 'EVENT_MANAGER'::app_role)
    OR public.has_role(auth.uid(), 'MEDIA_HEAD'::app_role)
    OR public.has_role(auth.uid(), 'PRESIDENT'::app_role)
    OR public.has_role(auth.uid(), 'VP'::app_role)
  )
);

-- 2. api_keys: explicit deny for client INSERT/UPDATE/DELETE
CREATE POLICY "Deny client insert api keys"
ON public.api_keys FOR INSERT TO authenticated
WITH CHECK (false);

CREATE POLICY "Deny client update api keys"
ON public.api_keys FOR UPDATE TO authenticated
USING (false) WITH CHECK (false);

CREATE POLICY "Deny client delete api keys"
ON public.api_keys FOR DELETE TO authenticated
USING (false);

-- 3. Realtime channel scoping: only allow subscribing when topic contains user's society id
--    or when using postgres_changes (which is governed by underlying table RLS).
DROP POLICY IF EXISTS "Authenticated users read realtime by society" ON realtime.messages;
CREATE POLICY "Authenticated users read realtime by society"
ON realtime.messages FOR SELECT TO authenticated
USING (
  extension = 'postgres_changes'
  OR topic LIKE '%' || COALESCE(public.get_user_society(auth.uid())::text, '___no_society___') || '%'
);

DROP POLICY IF EXISTS "Authenticated users send realtime by society" ON realtime.messages;
CREATE POLICY "Authenticated users send realtime by society"
ON realtime.messages FOR INSERT TO authenticated
WITH CHECK (
  topic LIKE '%' || COALESCE(public.get_user_society(auth.uid())::text, '___no_society___') || '%'
);

-- 4. Move social_accounts.access_token to a service-role-only table
CREATE TABLE IF NOT EXISTS public.social_account_secrets (
  social_account_id uuid PRIMARY KEY REFERENCES public.social_accounts(id) ON DELETE CASCADE,
  access_token text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.social_account_secrets ENABLE ROW LEVEL SECURITY;
-- No policies = no client access. Only service_role can read/write.

-- Migrate existing tokens
INSERT INTO public.social_account_secrets (social_account_id, access_token)
SELECT id, access_token FROM public.social_accounts
WHERE access_token IS NOT NULL
ON CONFLICT (social_account_id) DO NOTHING;

-- Remove plaintext token column from client-readable table
ALTER TABLE public.social_accounts DROP COLUMN IF EXISTS access_token;
