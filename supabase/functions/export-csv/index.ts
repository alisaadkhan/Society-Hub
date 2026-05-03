// Server-side CSV export for SUPER_ADMIN: audit_logs and reputation_scores.
// Mirrors the same filters used in the admin UI.
import { z } from "https://esm.sh/zod@3.23.8";
import { corsHeaders, requireUser, userHasRole, parseBody, rateLimit, tooManyRequests, json } from "../_shared/auth.ts";

const Body = z.object({
  dataset: z.enum(["audit_logs", "reputation"]),
  category: z.enum(["ALL","BUDGET","EVENT","ROLE","AUTH","OTHER"]).optional(),
  actor: z.string().max(200).optional(),
  action_contains: z.string().max(200).optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  society_id: z.string().uuid().optional(),
});

function toCsv(rows: any[]): string {
  if (!rows.length) return "";
  const cols = Object.keys(rows[0]);
  const esc = (v: any) => {
    if (v == null) return "";
    const s = typeof v === "object" ? JSON.stringify(v) : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const ctx = await requireUser(req); if (ctx instanceof Response) return ctx;
  if (!(await userHasRole(ctx.admin, ctx.userId, ["SUPER_ADMIN"]))) return json({ error: "Forbidden" }, 403);
  if (!(await rateLimit(ctx.admin, `export:${ctx.userId}`, 10, 60))) return tooManyRequests();

  const body = await parseBody(req, Body); if (body instanceof Response) return body;

  let rows: any[] = [];
  if (body.dataset === "audit_logs") {
    let q = ctx.admin.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(10000);
    if (body.category && body.category !== "ALL") q = q.eq("category", body.category);
    if (body.actor) q = q.ilike("user_email", `%${body.actor}%`);
    if (body.action_contains) q = q.ilike("action", `%${body.action_contains}%`);
    if (body.from) q = q.gte("created_at", body.from);
    if (body.to) q = q.lte("created_at", body.to);
    const { data, error } = await q;
    if (error) return json({ error: error.message }, 500);
    rows = data ?? [];
  } else {
    let q = ctx.admin.from("reputation_scores").select("*").limit(10000);
    if (body.society_id) q = q.eq("society_id", body.society_id);
    const { data, error } = await q;
    if (error) return json({ error: error.message }, 500);
    rows = data ?? [];
  }

  const csv = toCsv(rows);
  return new Response(csv, {
    headers: {
      ...corsHeaders,
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${body.dataset}-${Date.now()}.csv"`,
    },
  });
});
