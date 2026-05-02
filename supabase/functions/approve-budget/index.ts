// Final approval/rejection of a society budget. Super admin only.
import { z } from "https://esm.sh/zod@3.23.8";
import { requireUser, userHasRole, notify, audit, corsHeaders, json, parseBody, rateLimit, tooManyRequests } from "../_shared/auth.ts";

const Body = z.object({
  budget_id: z.string().uuid(),
  decision: z.enum(["APPROVED", "REJECTED"]),
  remarks: z.string().max(1000).optional(),
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const ctx = await requireUser(req);
  if (ctx instanceof Response) return ctx;
  const { userId, email, admin } = ctx;

  // Rate limit: max 30 approvals per minute per admin.
  if (!(await rateLimit(admin, `approve-budget:${userId}`, 30, 60))) return tooManyRequests();

  const body = await parseBody(req, Body);
  if (body instanceof Response) return body;

  if (!(await userHasRole(admin, userId, ["SUPER_ADMIN"]))) {
    return json({ error: "Forbidden: super admin only" }, 403);
  }

  const { data: budget, error: gErr } = await admin
    .from("budgets").select("id,name,society_id,status,created_by").eq("id", body.budget_id).maybeSingle();
  if (gErr || !budget) return json({ error: "Budget not found" }, 404);
  if (budget.status === "APPROVED" || budget.status === "REJECTED") {
    return json({ error: `Already ${budget.status.toLowerCase()}` }, 409);
  }

  const { error: uErr } = await admin
    .from("budgets").update({ status: body.decision, admin_remarks: body.remarks ?? null }).eq("id", body.budget_id);
  if (uErr) return json({ error: uErr.message }, 500);

  const { data: society } = await admin.from("societies").select("president_id,vp_id,name").eq("id", budget.society_id).maybeSingle();
  const recipients = new Set<string>();
  if (society?.president_id) recipients.add(society.president_id);
  if (society?.vp_id) recipients.add(society.vp_id);
  if (budget.created_by) recipients.add(budget.created_by);

  await notify(admin, {
    user_ids: [...recipients],
    society_id: budget.society_id,
    title: `Budget ${body.decision.toLowerCase()}: ${budget.name}`,
    body: body.remarks || `Your budget has been ${body.decision.toLowerCase()} by the admin.`,
    category: body.decision === "APPROVED" ? "SUCCESS" : "WARNING",
    link: `/society/budgets/${budget.id}`,
    deep_link_path: `/society/budgets/${budget.id}`,
    kind: "BUDGET",
  });

  await audit(admin, "BUDGET_DECISION", userId, email, { budget_id: body.budget_id, decision: body.decision, society_id: budget.society_id }, "BUDGET");
  return json({ ok: true });
});
