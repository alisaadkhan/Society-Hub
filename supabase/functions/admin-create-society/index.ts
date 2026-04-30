// Securely create a society and provision President + (optional) VP credentials.
// Only callable by SUPER_ADMIN. Uses service role to create auth users.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface LeaderInput {
  email: string;
  password: string;
  name: string;
}

interface Body {
  name: string;
  description?: string | null;
  university_id: string;
  president: LeaderInput;
  vp?: LeaderInput | null;
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const validEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
const validLeader = (l: unknown): l is LeaderInput => {
  if (!l || typeof l !== "object") return false;
  const v = l as Record<string, unknown>;
  return (
    typeof v.email === "string" && validEmail(v.email) &&
    typeof v.password === "string" && v.password.length >= 8 &&
    typeof v.name === "string" && v.name.trim().length > 0
  );
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });

  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !service) return json(500, { error: "Server misconfigured" });

  // Identify caller via their JWT
  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.replace("Bearer ", "");
  if (!token) return json(401, { error: "Missing auth token" });

  const userClient = createClient(url, anon, {
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: userData, error: userErr } = await userClient.auth.getUser();
  if (userErr || !userData.user) return json(401, { error: "Invalid session" });
  const callerId = userData.user.id;
  const callerEmail = userData.user.email;

  const admin = createClient(url, service);

  // Authorize: caller must be SUPER_ADMIN
  const { data: rolesRow } = await admin
    .from("user_roles")
    .select("role")
    .eq("user_id", callerId);
  const isAdmin = (rolesRow ?? []).some((r) => r.role === "SUPER_ADMIN");
  if (!isAdmin) return json(403, { error: "Forbidden — Super Admin only" });

  // Validate body
  let body: Body;
  try {
    body = await req.json();
  } catch {
    return json(400, { error: "Invalid JSON" });
  }
  if (!body?.name?.trim()) return json(400, { error: "Society name required" });
  if (!body?.university_id) return json(400, { error: "University required" });
  if (!validLeader(body.president)) return json(400, { error: "President email/password (min 8)/name required" });
  if (body.vp != null && !validLeader(body.vp)) return json(400, { error: "VP fields invalid" });

  // Helper: create or get auth user, returns user id + whether newly created
  const ensureUser = async (l: LeaderInput) => {
    const { data: list } = await admin.auth.admin.listUsers();
    const existing = list.users.find((u) => u.email?.toLowerCase() === l.email.toLowerCase());
    if (existing) return { id: existing.id, created: false };
    const { data, error } = await admin.auth.admin.createUser({
      email: l.email,
      password: l.password,
      email_confirm: true,
      user_metadata: { name: l.name },
    });
    if (error || !data.user) throw new Error(error?.message ?? "Failed to create user");
    return { id: data.user.id, created: true };
  };

  try {
    const president = await ensureUser(body.president);
    const vp = body.vp ? await ensureUser(body.vp) : null;

    // Create society
    const { data: soc, error: socErr } = await admin
      .from("societies")
      .insert({
        name: body.name.trim(),
        description: body.description?.trim() || null,
        university_id: body.university_id,
        president_id: president.id,
        vp_id: vp?.id ?? null,
        status: "ACTIVE",
      })
      .select()
      .single();
    if (socErr || !soc) return json(500, { error: socErr?.message ?? "Society insert failed" });

    // Wire profiles + roles (service role bypasses RLS safely)
    await admin.from("profiles").upsert({
      id: president.id,
      email: body.president.email,
      name: body.president.name,
      society_id: soc.id,
    });
    await admin.from("user_roles").delete().eq("user_id", president.id);
    await admin.from("user_roles").insert({ user_id: president.id, role: "PRESIDENT", society_id: soc.id });

    if (vp && body.vp) {
      await admin.from("profiles").upsert({
        id: vp.id,
        email: body.vp.email,
        name: body.vp.name,
        society_id: soc.id,
      });
      await admin.from("user_roles").delete().eq("user_id", vp.id);
      await admin.from("user_roles").insert({ user_id: vp.id, role: "VP", society_id: soc.id });
    }

    await admin.from("audit_logs").insert({
      user_id: callerId,
      user_email: callerEmail,
      action: "SOCIETY_CREATED_BY_ADMIN",
      metadata: {
        society_id: soc.id,
        name: soc.name,
        university_id: body.university_id,
        president: { id: president.id, email: body.president.email, created: president.created },
        vp: vp ? { id: vp.id, email: body.vp!.email, created: vp.created } : null,
      },
    });

    return json(200, {
      ok: true,
      society: soc,
      president: { id: president.id, email: body.president.email, created: president.created },
      vp: vp ? { id: vp.id, email: body.vp!.email, created: vp.created } : null,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Unknown error";
    return json(500, { error: msg });
  }
});
