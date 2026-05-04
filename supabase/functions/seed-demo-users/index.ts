// One-shot demo seeder. Idempotent. Creates demo accounts and assigns roles.
// SECURITY: Gated by SEED_SECRET header to prevent unauthenticated account creation.
// Call: POST /functions/v1/seed-demo-users with header `x-seed-secret: <SEED_SECRET>`
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-seed-secret",
};

const SOCIETY_ID = "22222222-2222-2222-2222-222222222222";

const DEMO_USERS: Array<{ email: string; password: string; name: string; role: string; isMediaHead?: boolean }> = [
  { email: "intern@nust.edu.pk",      password: "Demo!2345", name: "Iqra Intern",      role: "INTERN" },
  { email: "media@nust.edu.pk",       password: "Demo!2345", name: "Maira Media Head", role: "MEDIA_HEAD" },
];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  // Require shared secret. If unset, refuse to run (fail-closed).
  const expected = Deno.env.get("SEED_SECRET");
  const provided = req.headers.get("x-seed-secret");
  if (!expected || !provided || provided !== expected) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const created: Array<Record<string, unknown>> = [];

  for (const u of DEMO_USERS) {
    const { data: existing } = await supabase.auth.admin.listUsers();
    let userId = existing.users.find((x) => x.email?.toLowerCase() === u.email)?.id;

    if (!userId) {
      const { data, error } = await supabase.auth.admin.createUser({
        email: u.email,
        password: u.password,
        email_confirm: true,
        user_metadata: { name: u.name },
      });
      if (error) {
        created.push({ email: u.email, error: error.message });
        continue;
      }
      userId = data.user!.id;
    }

    await supabase.from("profiles").upsert({
      id: userId, email: u.email, name: u.name, society_id: SOCIETY_ID,
    });

    await supabase.from("user_roles").delete().eq("user_id", userId);
    await supabase.from("user_roles").insert({
      user_id: userId, role: u.role, society_id: SOCIETY_ID,
    });

    created.push({ email: u.email, id: userId, role: u.role });

    if (u.role === "INTERN") {
      await supabase.from("tasks")
        .update({ assignee_id: userId })
        .eq("society_id", SOCIETY_ID);
    }
  }

  return new Response(JSON.stringify({ ok: true, users: created }), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
