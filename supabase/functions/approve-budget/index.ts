// Final approval/rejection of a society budget. Super admin only.
import { requireUser, userHasRole, notify, audit, corsHeaders, json } from "../_shared/auth.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const ctx = await requireUser(req);
  if (ctx instanceof Response) return ctx;
  const { userId, email, admin } = ctx;

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
  const { budget_id, decision, remarks } = body ?? {};
  if (!budget_id || !["APPROVED", "REJECTED"].includes(decision)) {
    return json({ error: "budget_id and decision (APPROVED|REJECTED) required" }, 400);
  }

  if (!(await userHasRole(admin, userId, ["SUPER_ADMIN"]))) {
    return json({ error: "Forbidden: super admin only" }, 403);
  }

  const { data: budget, error: gErr } = await admin
    .from("budgets").select("id,name,society_id,status,created_by").eq("id", budget_id).maybeSingle();
  if (gErr || !budget) return json({ error: "Budget not found" }, 404);
  if (budget.status === "APPROVED" || budget.status === "REJECTED") {
    return json({ error: `Already ${budget.status.toLowerCase()}` }, 409);
  }

  const { error: uErr } = await admin
    .from("budgets").update({ status: decision, admin_remarks: remarks ?? null }).eq("id", budget_id);
  if (uErr) return json({ error: uErr.message }, 500);

  // Notify president, vp, accountant, and creator
  const { data: society } = await admin.from("societies").select("president_id,vp_id,name").eq("id", budget.society_id).maybeSingle();
  const recipients = new Set<string>();
  if (society?.president_id) recipients.add(society.president_id);
  if (society?.vp_id) recipients.add(society.vp_id);
  if (budget.created_by) recipients.add(budget.created_by);

  await notify(admin, {
    user_ids: [...recipients],
    society_id: budget.society_id,
    title: `Budget ${decision.toLowerCase()}: ${budget.name}`,
    body: remarks || `Your budget has been ${decision.toLowerCase()} by the admin.`,
    category: decision === "APPROVED" ? "SUCCESS" : "WARNING",
    link: `/society/budgets/${budget.id}`,
    deep_link_path: `/society/budgets/${budget.id}`,
    kind: "BUDGET",
  });

  await audit(admin, "BUDGET_DECISION", userId, email, { budget_id, decision, society_id: budget.society_id }, "BUDGET");
  return json({ ok: true });
});
