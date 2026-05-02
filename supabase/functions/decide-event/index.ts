// President/VP approve or reject a proposed event.
import { z } from "https://esm.sh/zod@3.23.8";
import { requireUser, userHasRole, getUserSocietyId, notify, audit, corsHeaders, json, parseBody, rateLimit, tooManyRequests } from "../_shared/auth.ts";

const Body = z.object({
  event_id: z.string().uuid(),
  decision: z.enum(["APPROVED", "CANCELLED"]),
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const ctx = await requireUser(req);
  if (ctx instanceof Response) return ctx;
  const { userId, email, admin } = ctx;

  if (!(await rateLimit(admin, `decide-event:${userId}`, 30, 60))) return tooManyRequests();

  const body = await parseBody(req, Body);
  if (body instanceof Response) return body;

  if (!(await userHasRole(admin, userId, ["PRESIDENT", "VP", "SUPER_ADMIN"]))) {
    return json({ error: "Forbidden: executive role required" }, 403);
  }

  const { data: ev } = await admin.from("events")
    .select("id,name,society_id,status,created_by").eq("id", body.event_id).maybeSingle();
  if (!ev) return json({ error: "Event not found" }, 404);

  const sid = await getUserSocietyId(admin, userId);
  const isSuper = await userHasRole(admin, userId, ["SUPER_ADMIN"]);
  if (!isSuper && ev.society_id !== sid) return json({ error: "Cross-society forbidden" }, 403);
  if (ev.status !== "PROPOSED") return json({ error: `Cannot decide: status is ${ev.status}` }, 409);

  const { error: uErr } = await admin.from("events").update({ status: body.decision }).eq("id", body.event_id);
  if (uErr) return json({ error: uErr.message }, 500);

  if (ev.created_by) {
    await notify(admin, {
      user_ids: [ev.created_by],
      society_id: ev.society_id,
      title: `Event ${body.decision === "APPROVED" ? "approved" : "rejected"}: ${ev.name}`,
      category: body.decision === "APPROVED" ? "SUCCESS" : "WARNING",
      link: `/society/events/${ev.id}`,
      deep_link_path: `/society/events/${ev.id}`,
      kind: "EVENT",
    });
  }

  await audit(admin, "EVENT_DECISION", userId, email, { event_id: body.event_id, decision: body.decision, society_id: ev.society_id }, "EVENT");
  return json({ ok: true });
});
