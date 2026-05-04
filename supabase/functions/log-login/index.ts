// Edge function: log-login
// SECURITY: Requires authenticated JWT; user_id and email derived from token, not body.
// Geolocation captured server-side and NOT returned in response.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    if (!authHeader.toLowerCase().startsWith("bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const jwt = authHeader.slice(7);

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { data: userData, error: userErr } = await supabase.auth.getUser(jwt);
    if (userErr || !userData.user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const userId = userData.user.id;
    const email = userData.user.email ?? "";

    const fwd = req.headers.get("x-forwarded-for") ?? "";
    const ip = fwd.split(",")[0].trim() || req.headers.get("cf-connecting-ip") || null;

    let city: string | null = null;
    let country: string | null = null;
    let lat: number | null = null;
    let lng: number | null = null;
    if (ip) {
      try {
        const r = await fetch(`https://ipapi.co/${encodeURIComponent(ip)}/json/`);
        const j = await r.json();
        if (!j?.error) {
          city = j.city ?? null;
          country = j.country_name ?? null;
          lat = typeof j.latitude === "number" ? j.latitude : null;
          lng = typeof j.longitude === "number" ? j.longitude : null;
        }
      } catch { /* non-fatal */ }
    }

    await supabase.from("audit_logs").insert({
      user_id: userId,
      user_email: email,
      action: "LOGIN",
      ip_address: ip,
      location_city: city,
      location_country: country,
      latitude: lat,
      longitude: lng,
      metadata: { ua: req.headers.get("user-agent") ?? null },
    });

    // Do not leak geolocation back to the caller.
    return new Response(JSON.stringify({ ok: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (_e) {
    return new Response(JSON.stringify({ error: "Internal error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
