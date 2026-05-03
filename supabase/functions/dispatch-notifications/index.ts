// Cron-friendly: delivers scheduled notifications whose scheduled_for has passed.
// Auth: x-cron-secret header OR SUPER_ADMIN user.
import { corsHeaders, json, requireUser, userHasRole } from "../_shared/auth.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const cronSecret = Deno.env.get("CRON_SECRET");
  const provided = req.headers.get("x-cron-secret");

  let admin;
  if (cronSecret && provided === cronSecret) {
    const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2");
    admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  } else {
    const ctx = await requireUser(req); if (ctx instanceof Response) return ctx;
    if (!(await userHasRole(ctx.admin, ctx.userId, ["SUPER_ADMIN"]))) return json({ error: "Forbidden" }, 403);
    admin = ctx.admin;
  }

  const { data: due, error } = await admin
    .from("notifications")
    .select("id,delivery_attempts")
    .is("delivered_at", null)
    .not("scheduled_for", "is", null)
    .lte("scheduled_for", new Date().toISOString())
    .lt("delivery_attempts", 5)
    .limit(500);
  if (error) return json({ error: error.message }, 500);

  let delivered = 0, failed = 0;
  for (const n of due ?? []) {
    const { error: upErr } = await admin.from("notifications").update({
      delivered_at: new Date().toISOString(),
      delivery_attempts: (n.delivery_attempts ?? 0) + 1,
      last_attempt_error: null,
    }).eq("id", n.id);
    if (upErr) {
      failed++;
      await admin.from("notifications").update({
        delivery_attempts: (n.delivery_attempts ?? 0) + 1,
        last_attempt_error: upErr.message,
      }).eq("id", n.id);
    } else { delivered++; }
  }
  return json({ delivered, failed, scanned: due?.length ?? 0 });
});
