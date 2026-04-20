-- Enable required extensions for scheduled publishing
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Enum for content post lifecycle
DO $$ BEGIN
  CREATE TYPE public.content_post_status AS ENUM ('DRAFT','SCHEDULED','PUBLISHING','PUBLISHED','FAILED','CANCELLED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE public.publish_target AS ENUM ('INSTAGRAM');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- Per-society social account credentials (Instagram Business via Meta Graph)
CREATE TABLE IF NOT EXISTS public.social_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES public.societies(id) ON DELETE CASCADE,
  platform public.publish_target NOT NULL DEFAULT 'INSTAGRAM',
  ig_business_account_id TEXT,
  fb_page_id TEXT,
  access_token TEXT,
  token_expires_at TIMESTAMPTZ,
  account_username TEXT,
  connected_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (society_id, platform)
);

ALTER TABLE public.social_accounts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Media+exec read social accounts" ON public.social_accounts
  FOR SELECT TO authenticated
  USING (
    society_id = public.get_user_society(auth.uid())
    AND (
      public.has_role(auth.uid(),'MEDIA_HEAD') OR
      public.has_role(auth.uid(),'PRESIDENT') OR
      public.has_role(auth.uid(),'VP')
    )
  );

CREATE POLICY "Media+exec manage social accounts" ON public.social_accounts
  FOR ALL TO authenticated
  USING (
    society_id = public.get_user_society(auth.uid())
    AND (
      public.has_role(auth.uid(),'MEDIA_HEAD') OR
      public.has_role(auth.uid(),'PRESIDENT') OR
      public.has_role(auth.uid(),'VP')
    )
  )
  WITH CHECK (
    society_id = public.get_user_society(auth.uid())
    AND (
      public.has_role(auth.uid(),'MEDIA_HEAD') OR
      public.has_role(auth.uid(),'PRESIDENT') OR
      public.has_role(auth.uid(),'VP')
    )
  );

CREATE POLICY "Super admin manages social accounts" ON public.social_accounts
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'SUPER_ADMIN'))
  WITH CHECK (public.has_role(auth.uid(),'SUPER_ADMIN'));

CREATE TRIGGER trg_social_accounts_updated
  BEFORE UPDATE ON public.social_accounts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Content posts (calendar entries)
CREATE TABLE IF NOT EXISTS public.content_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id UUID NOT NULL REFERENCES public.societies(id) ON DELETE CASCADE,
  event_id UUID REFERENCES public.events(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  caption TEXT NOT NULL DEFAULT '',
  image_url TEXT,
  target public.publish_target NOT NULL DEFAULT 'INSTAGRAM',
  scheduled_for TIMESTAMPTZ NOT NULL,
  status public.content_post_status NOT NULL DEFAULT 'DRAFT',
  external_post_id TEXT,
  last_error TEXT,
  published_at TIMESTAMPTZ,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_content_posts_society ON public.content_posts(society_id);
CREATE INDEX IF NOT EXISTS idx_content_posts_due ON public.content_posts(status, scheduled_for);

ALTER TABLE public.content_posts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Society members view content posts" ON public.content_posts
  FOR SELECT TO authenticated
  USING (
    society_id = public.get_user_society(auth.uid())
    OR public.has_role(auth.uid(),'SUPER_ADMIN')
  );

CREATE POLICY "Media+exec create content posts" ON public.content_posts
  FOR INSERT TO authenticated
  WITH CHECK (
    society_id = public.get_user_society(auth.uid())
    AND (
      public.has_role(auth.uid(),'MEDIA_HEAD') OR
      public.has_role(auth.uid(),'PRESIDENT') OR
      public.has_role(auth.uid(),'VP')
    )
  );

CREATE POLICY "Media+exec update content posts" ON public.content_posts
  FOR UPDATE TO authenticated
  USING (
    society_id = public.get_user_society(auth.uid())
    AND (
      public.has_role(auth.uid(),'MEDIA_HEAD') OR
      public.has_role(auth.uid(),'PRESIDENT') OR
      public.has_role(auth.uid(),'VP')
    )
  )
  WITH CHECK (society_id = public.get_user_society(auth.uid()));

CREATE POLICY "Media+exec delete content posts" ON public.content_posts
  FOR DELETE TO authenticated
  USING (
    society_id = public.get_user_society(auth.uid())
    AND (
      public.has_role(auth.uid(),'MEDIA_HEAD') OR
      public.has_role(auth.uid(),'PRESIDENT') OR
      public.has_role(auth.uid(),'VP')
    )
  );

CREATE POLICY "Super admin manages content posts" ON public.content_posts
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'SUPER_ADMIN'))
  WITH CHECK (public.has_role(auth.uid(),'SUPER_ADMIN'));

CREATE TRIGGER trg_content_posts_updated
  BEFORE UPDATE ON public.content_posts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Publish attempts log
CREATE TABLE IF NOT EXISTS public.publish_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  content_post_id UUID NOT NULL REFERENCES public.content_posts(id) ON DELETE CASCADE,
  society_id UUID NOT NULL,
  attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  success BOOLEAN NOT NULL,
  http_status INT,
  response JSONB,
  error TEXT
);

ALTER TABLE public.publish_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Media+exec view publish logs" ON public.publish_logs
  FOR SELECT TO authenticated
  USING (
    society_id = public.get_user_society(auth.uid())
    AND (
      public.has_role(auth.uid(),'MEDIA_HEAD') OR
      public.has_role(auth.uid(),'PRESIDENT') OR
      public.has_role(auth.uid(),'VP')
    )
  );

CREATE POLICY "Super admin reads publish logs" ON public.publish_logs
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'SUPER_ADMIN'));

-- Heatmap aggregation view from audit_logs
CREATE OR REPLACE VIEW public.attendance_geo AS
SELECT
  COALESCE(NULLIF(location_country,''), 'Unknown') AS country,
  COUNT(*)::int AS hits,
  MAX(created_at) AS last_seen
FROM public.audit_logs
WHERE action IN ('LOGIN','ATTENDANCE_SCAN')
GROUP BY 1;

GRANT SELECT ON public.attendance_geo TO authenticated;