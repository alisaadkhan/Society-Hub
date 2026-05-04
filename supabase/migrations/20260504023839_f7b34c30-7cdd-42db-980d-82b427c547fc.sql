-- Drop overly permissive duplicate read policy on society-assets bucket
DROP POLICY IF EXISTS "society-assets read auth" ON storage.objects;

-- Restrict increment_attendance to service_role only (called by mark-attendance edge fn)
REVOKE EXECUTE ON FUNCTION public.increment_attendance(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.increment_attendance(uuid) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.increment_attendance(uuid) TO service_role;