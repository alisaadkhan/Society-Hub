-- Enable scheduling + HTTP extensions (idempotent)
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Helper: read a setting safely
DO $$
DECLARE
  v_url text := 'https://pwbkzgdzyludcikasizj.supabase.co';
  v_anon text := 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB3Ymt6Z2R6eWx1ZGNpa2FzaXpqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzY0OTUwNDgsImV4cCI6MjA5MjA3MTA0OH0.nBVJseCCEHJ7AEiim87gaHpfj_Y_s2895grc4VWeN9g';
BEGIN
  -- Unschedule prior versions if present
  PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname IN ('dispatch-notifications-every-minute','expire-roles-hourly');

  PERFORM cron.schedule(
    'dispatch-notifications-every-minute',
    '* * * * *',
    format($cron$
      select net.http_post(
        url := %L,
        headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer %s'),
        body := '{}'::jsonb
      );
    $cron$, v_url || '/functions/v1/dispatch-notifications', v_anon)
  );

  PERFORM cron.schedule(
    'expire-roles-hourly',
    '0 * * * *',
    format($cron$
      select net.http_post(
        url := %L,
        headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer %s'),
        body := '{}'::jsonb
      );
    $cron$, v_url || '/functions/v1/expire-roles', v_anon)
  );
END $$;