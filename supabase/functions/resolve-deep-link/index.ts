// Validates a notification deep link target belongs to the caller's society.
// Returns { ok: true, path } if safe to navigate, or { ok: false, reason }.
import { z } from "https://esm.sh/zod@3.23.8";
import { corsHeaders, json, requireUser, getUserSocietyId, parseBody, rateLimit, tooManyRequests, userHasRole } from "../_shared/auth.ts";

const Body = z.object({
  kind: z.enum(["BUDGET_LINE", "EVENT", "BUDGET", "THREAD"]),
  id: z.string().uuid(),
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const ctx = await requireUser(req); if (ctx instanceof Response) return ctx;

  if (!(await rateLimit(ctx.admin, `resolve:${ctx.userId}`, 60, 60))) return tooManyRequests();

  const body = await parseBody(req, Body); if (body instanceof Response) return body;
  const society = await getUserSocietyId(ctx.admin, ctx.userId);
  const isSuper = await userHasRole(ctx.admin, ctx.userId, ["SUPER_ADMIN"]);

  let targetSociety: string | null = null;
  let path = "";
  switch (body.kind) {
    case "EVENT": {
      const { data } = await ctx.admin.from("events").select("society_id").eq("id", body.id).maybeSingle();
      targetSociety = data?.society_id ?? null;
      path = `/society/events/${body.id}`;
      break;
    }
    case "BUDGET":
    case "BUDGET_LINE": {
      const table = body.kind === "BUDGET" ? "budgets" : "budget_line_items";
      if (body.kind === "BUDGET_LINE") {
        const { data } = await ctx.admin.from("budget_line_items").select("budget_id").eq("id", body.id).maybeSingle();
        if (!data) return json({ ok: false, reason: "not_found" }, 404);
        const { data: b } = await ctx.admin.from("budgets").select("society_id,id").eq("id", data.budget_id).maybeSingle();
        targetSociety = b?.society_id ?? null;
        path = `/society/budgets/${b?.id}#line-${body.id}`;
      } else {
        const { data } = await ctx.admin.from("budgets").select("society_id").eq("id", body.id).maybeSingle();
        targetSociety = data?.society_id ?? null;
        path = `/society/budgets/${body.id}`;
      }
      break;
    }
    case "THREAD": {
      const { data } = await ctx.admin.from("threads").select("society_id").eq("id", body.id).maybeSingle();
      targetSociety = data?.society_id ?? null;
      path = `/society/threads/${body.id}`;
      break;
    }
  }

  if (!targetSociety) return json({ ok: false, reason: "not_found" }, 404);
  if (!isSuper && targetSociety !== society) return json({ ok: false, reason: "forbidden" }, 403);
  return json({ ok: true, path });
});
