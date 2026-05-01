// President/VP approve or reject a proposed event.
import { requireUser, userHasRole, getUserSocietyId, notify, audit, corsHeaders, json } from "../_shared/auth.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const ctx = await requireUser(req);
  if (ctx instanceof Response) return ctx;
  const { userId, email, admin } = ctx;

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
  const { event_id, decision } = body ?? {};
  if (!event_id || !["APPROVED", "CANCELLED"].includes(decision)) {
    return json({ error: "event_id and decision (APPROVED|CANCELLED) required" }, 400);
  }

  const isExec = await userHasRole(admin, userId, ["PRESIDENT", "VP", "SUPER_ADMIN"]);
  if (!isExec) return json({ error: "Forbidden: executive role required" }, 403);

  const { data: ev } = await admin.from("events")
    .select("id,name,society_id,status,created_by").eq("id", event_id).maybeSingle();
  if (!ev) return json({ error: "Event not found" }, 404);

  const sid = await getUserSocietyId(admin, userId);
  const isSuper = await userHasRole(admin, userId, ["SUPER_ADMIN"]);
  if (!isSuper && ev.society_id !== sid) return json({ error: "Cross-society forbidden" }, 403);
  if (ev.status !== "PROPOSED") return json({ error: `Cannot decide: status is ${ev.status}` }, 409);

  const { error: uErr } = await admin.from("events").update({ status: decision }).eq("id", event_id);
  if (uErr) return json({ error: uErr.message }, 500);

  if (ev.created_by) {
    await notify(admin, {
      user_ids: [ev.created_by],
      society_id: ev.society_id,
      title: `Event ${decision === "APPROVED" ? "approved" : "rejected"}: ${ev.name}`,
      category: decision === "APPROVED" ? "SUCCESS" : "WARNING",
      link: `/society/events/${ev.id}`,
      deep_link_path: `/society/events/${ev.id}`,
      kind: "EVENT",
    });
  }

  await audit(admin, "EVENT_DECISION", userId, email, { event_id, decision, society_id: ev.society_id }, "EVENT");
  return json({ ok: true });
});
