// Edge function: log-login
// Captures IP, geolocates via ip-api.com (free, no key), writes audit_logs.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const body = await req.json().catch(() => ({}));
    const { email, user_id } = body ?? {};
    if (!email || typeof email !== "string") {
      return new Response(JSON.stringify({ error: "email required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const fwd = req.headers.get("x-forwarded-for") ?? "";
    const ip = fwd.split(",")[0].trim() || req.headers.get("cf-connecting-ip") || null;

    let city: string | null = null;
    let country: string | null = null;
    if (ip) {
      try {
        const r = await fetch(`http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,country,city`);
        const j = await r.json();
        if (j?.status === "success") { city = j.city ?? null; country = j.country ?? null; }
      } catch { /* non-fatal */ }
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    await supabase.from("audit_logs").insert({
      user_id: user_id ?? null,
      user_email: email,
      action: "LOGIN",
      ip_address: ip,
      location_city: city,
      location_country: country,
      metadata: { ua: req.headers.get("user-agent") ?? null },
    });

    return new Response(JSON.stringify({ ok: true, ip, city, country }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
