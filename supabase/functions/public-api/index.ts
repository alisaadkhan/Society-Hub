// Public read-only API for external integrations. Auth via X-API-Key header.
// Routes: GET /events?society_id=..., GET /members?society_id=..., GET /budgets?society_id=...
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, json, assertEnv, rateLimit } from "../_shared/auth.ts";

async function sha256Hex(input: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: { ...corsHeaders, "Access-Control-Allow-Headers": "x-api-key, content-type" } });
  if (req.method !== "GET") return json({ error: "Method not allowed" }, 405);
  assertEnv();

  const apiKey = req.headers.get("x-api-key") ?? "";
  if (!apiKey || !apiKey.startsWith("sk_")) return json({ error: "Missing or invalid API key" }, 401);

  const url = new URL(req.url);
  const path = url.pathname.split("/").filter(Boolean).pop() ?? "";

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const hash = await sha256Hex(apiKey);
  const { data: key } = await admin.from("api_keys")
    .select("id,society_id,scopes,revoked_at").eq("key_hash", hash).maybeSingle();
  if (!key || key.revoked_at) return json({ error: "Invalid or revoked API key" }, 401);

  // Rate limit per key: 60 req/min.
  if (!(await rateLimit(admin, `public-api:${key.id}`, 60, 60))) {
    return json({ error: "Rate limit exceeded" }, 429);
  }
  await admin.from("api_keys").update({ last_used_at: new Date().toISOString() }).eq("id", key.id);

  const requireScope = (scope: string) => key.scopes.includes(scope);

  if (path === "events") {
    if (!requireScope("read:events")) return json({ error: "Scope read:events required" }, 403);
    const { data } = await admin.from("events")
      .select("id,name,description,event_date,location,status,attendance_count")
      .eq("society_id", key.society_id).eq("status", "APPROVED")
      .order("event_date", { ascending: false }).limit(100);
    return json({ data: data ?? [] });
  }
  if (path === "members") {
    if (!requireScope("read:members")) return json({ error: "Scope read:members required" }, 403);
    // PII safety: do NOT expose email through the public API.
    const { data } = await admin.from("profiles")
      .select("id,name").eq("society_id", key.society_id).limit(500);
    return json({ data: data ?? [] });
  }
  if (path === "budgets") {
    if (!requireScope("read:budgets")) return json({ error: "Scope read:budgets required" }, 403);
    const { data } = await admin.from("budgets")
      .select("id,name,total_amount,status,created_at")
      .eq("society_id", key.society_id).order("created_at", { ascending: false }).limit(100);
    return json({ data: data ?? [] });
  }
  return json({ error: "Unknown route. Available: /events, /members, /budgets" }, 404);
});
