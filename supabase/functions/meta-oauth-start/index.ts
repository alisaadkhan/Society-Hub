// Returns the Meta OAuth dialog URL for the calling user's society.
// Keeps META_APP_ID server-side and ensures redirect_uri matches secret.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const auth = req.headers.get("Authorization") ?? "";
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: auth } } },
  );

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401, headers: corsHeaders });

  const { data: profile } = await supabase.from("profiles").select("society_id").eq("id", user.id).maybeSingle();
  if (!profile?.society_id) {
    return new Response(JSON.stringify({ error: "no_society" }), { status: 400, headers: corsHeaders });
  }

  const APP_ID = Deno.env.get("META_APP_ID");
  const REDIRECT_URI = Deno.env.get("META_REDIRECT_URI");
  if (!APP_ID || !REDIRECT_URI) {
    return new Response(JSON.stringify({ error: "Meta credentials not configured" }), { status: 500, headers: corsHeaders });
  }

  const scope = "instagram_basic,instagram_content_publish,pages_show_list,pages_read_engagement,business_management";

  // Sign state with HMAC-SHA256 to prevent CSRF / state tampering.
  const stateSecret = Deno.env.get("OAUTH_STATE_SECRET") ?? Deno.env.get("META_APP_SECRET")!;
  const nonce = crypto.randomUUID();
  const payload = `${profile.society_id}:${user.id}:${nonce}`;
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(stateSecret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const sigBuf = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  const sig = Array.from(new Uint8Array(sigBuf)).map((b) => b.toString(16).padStart(2, "0")).join("");
  const state = `${payload}:${sig}`;

  const url = `https://www.facebook.com/v19.0/dialog/oauth?client_id=${APP_ID}&redirect_uri=${encodeURIComponent(REDIRECT_URI)}&state=${encodeURIComponent(state)}&scope=${encodeURIComponent(scope)}&response_type=code`;

  return new Response(JSON.stringify({ url }), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
