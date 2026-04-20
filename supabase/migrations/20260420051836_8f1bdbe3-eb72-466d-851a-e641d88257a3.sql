ALTER VIEW public.attendance_geo SET (security_invoker = true);
REVOKE ALL ON public.attendance_geo FROM authenticated, anon, public;
GRANT SELECT ON public.attendance_geo TO authenticated;