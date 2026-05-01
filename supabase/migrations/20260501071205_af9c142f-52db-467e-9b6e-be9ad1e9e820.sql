DROP VIEW IF EXISTS public.reputation_scores;

CREATE VIEW public.reputation_scores
WITH (security_invoker = true) AS
SELECT
  p.id AS user_id,
  p.name,
  p.society_id,
  COALESCE(att.cnt, 0) * 2
    + COALESCE(tdone.cnt, 0) * 5
    + COALESCE(ev.cnt, 0) * 10
    + COALESCE(bud.cnt, 0) * 8 AS score,
  COALESCE(att.cnt, 0)  AS attendance_count,
  COALESCE(tdone.cnt, 0) AS tasks_done,
  COALESCE(ev.cnt, 0)   AS events_organized,
  COALESCE(bud.cnt, 0)  AS budgets_approved
FROM public.profiles p
LEFT JOIN (
  SELECT user_id, count(*)::int AS cnt FROM public.event_attendance GROUP BY user_id
) att ON att.user_id = p.id
LEFT JOIN (
  SELECT assignee_id AS user_id, count(*)::int AS cnt FROM public.tasks WHERE status='DONE' GROUP BY assignee_id
) tdone ON tdone.user_id = p.id
LEFT JOIN (
  SELECT created_by AS user_id, count(*)::int AS cnt FROM public.events WHERE status='APPROVED' GROUP BY created_by
) ev ON ev.user_id = p.id
LEFT JOIN (
  SELECT created_by AS user_id, count(*)::int AS cnt FROM public.budgets WHERE status='APPROVED' GROUP BY created_by
) bud ON bud.user_id = p.id;

GRANT SELECT ON public.reputation_scores TO authenticated;