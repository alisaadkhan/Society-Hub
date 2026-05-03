
-- 1. society_assets: virus scan tracking
ALTER TABLE public.society_assets
  ADD COLUMN IF NOT EXISTS scan_status text NOT NULL DEFAULT 'PENDING'
    CHECK (scan_status IN ('PENDING','CLEAN','INFECTED','SKIPPED')),
  ADD COLUMN IF NOT EXISTS scan_checked_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_society_assets_scan_status ON public.society_assets(scan_status);

-- 2. notifications: scheduling, idempotency, retries
ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS idempotency_key text,
  ADD COLUMN IF NOT EXISTS scheduled_for timestamptz,
  ADD COLUMN IF NOT EXISTS delivery_attempts int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_attempt_error text,
  ADD COLUMN IF NOT EXISTS delivered_at timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS uniq_notifications_idem
  ON public.notifications(user_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_notifications_scheduled
  ON public.notifications(scheduled_for) WHERE delivered_at IS NULL;

-- Only show delivered (or non-scheduled) notifications to users
DROP POLICY IF EXISTS "Users read own notifications" ON public.notifications;
CREATE POLICY "Users read own notifications" ON public.notifications
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    AND (scheduled_for IS NULL OR scheduled_for <= now())
    AND (delivered_at IS NOT NULL OR scheduled_for IS NULL)
  );

-- 3. Lock down rate_limits — service role only
ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "no client access" ON public.rate_limits;
CREATE POLICY "no client access" ON public.rate_limits
  FOR ALL TO authenticated
  USING (false) WITH CHECK (false);

-- 4. Make society-assets bucket private
UPDATE storage.buckets SET public = false WHERE id = 'society-assets';

-- Storage RLS: society members can read; uploader writes to their society folder
DROP POLICY IF EXISTS "society-assets read" ON storage.objects;
CREATE POLICY "society-assets read" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'society-assets'
    AND (storage.foldername(name))[1] = public.get_user_society(auth.uid())::text
  );

DROP POLICY IF EXISTS "society-assets upload" ON storage.objects;
CREATE POLICY "society-assets upload" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'society-assets'
    AND (storage.foldername(name))[1] = public.get_user_society(auth.uid())::text
  );

DROP POLICY IF EXISTS "society-assets delete" ON storage.objects;
CREATE POLICY "society-assets delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'society-assets'
    AND (storage.foldername(name))[1] = public.get_user_society(auth.uid())::text
    AND (
      owner = auth.uid()
      OR public.has_role(auth.uid(),'PRESIDENT')
      OR public.has_role(auth.uid(),'VP')
      OR public.has_role(auth.uid(),'SUPER_ADMIN')
    )
  );
