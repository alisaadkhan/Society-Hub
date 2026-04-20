// One-shot demo seeder. Idempotent. Creates demo accounts and assigns roles.
// Call: POST /functions/v1/seed-demo-users
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SOCIETY_ID = "22222222-2222-2222-2222-222222222222";

const DEMO_USERS: Array<{ email: string; password: string; name: string; role: string; isMediaHead?: boolean }> = [
  { email: "intern@nust.edu.pk",      password: "Demo!2345", name: "Iqra Intern",      role: "INTERN" },
  { email: "media@nust.edu.pk",       password: "Demo!2345", name: "Maira Media Head", role: "MEDIA_HEAD" },
];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const created: Array<Record<string, unknown>> = [];

  for (const u of DEMO_USERS) {
    // Try to find existing user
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

    // Upsert profile (society membership)
    await supabase.from("profiles").upsert({
      id: userId, email: u.email, name: u.name, society_id: SOCIETY_ID,
    });

    // Wipe & set role (avoids stale MEMBER default lingering for intern)
    await supabase.from("user_roles").delete().eq("user_id", userId);
    await supabase.from("user_roles").insert({
      user_id: userId, role: u.role, society_id: SOCIETY_ID,
    });

    created.push({ email: u.email, id: userId, role: u.role });

    // Reassign sample tasks to intern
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
