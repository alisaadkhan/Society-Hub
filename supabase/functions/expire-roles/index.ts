// Sweep expired role grants. Called by cron or admin manually.
// Removes user_roles rows where expires_at < now, and notifies the user.
import { requireUser, userHasRole, notify, audit, corsHeaders, json, assertEnv } from "../_shared/auth.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  assertEnv();

  // Allow either: super-admin user OR cron secret header.
  const cronSecret = req.headers.get("x-cron-secret");
  const expected = Deno.env.get("CRON_SECRET");
  let actorId = "system";
  let actorEmail = "system@cron";
  if (!cronSecret || !expected || cronSecret !== expected) {
    const ctx = await requireUser(req);
    if (ctx instanceof Response) return ctx;
    if (!(await userHasRole(ctx.admin, ctx.userId, ["SUPER_ADMIN"]))) {
      return json({ error: "Forbidden" }, 403);
    }
    actorId = ctx.userId; actorEmail = ctx.email;
  }

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const now = new Date().toISOString();

  const { data: expired } = await admin.from("user_roles")
    .select("id,user_id,role,society_id,expires_at").lt("expires_at", now);

  let removed = 0;
  for (const row of expired ?? []) {
    await admin.from("user_roles").delete().eq("id", row.id);
    await notify(admin, {
      user_ids: [row.user_id], society_id: row.society_id,
      title: `Role expired: ${row.role}`,
      body: "Your time-bound role has reached its end date and has been removed.",
      category: "INFO", kind: "ROLE",
    });
    removed++;
  }
  await audit(admin, "ROLE_EXPIRY_SWEEP", actorId, actorEmail, { removed }, "ROLE");
  return json({ ok: true, removed });
});
