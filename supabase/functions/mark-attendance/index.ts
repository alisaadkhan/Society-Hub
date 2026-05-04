// Edge function: mark-attendance
// Validates QR token + event status, idempotently inserts attendance and increments counter.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    const jwt = authHeader.replace(/^Bearer\s+/i, "");
    if (!jwt) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const url = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;

    const userClient = createClient(url, anon, { global: { headers: { Authorization: `Bearer ${jwt}` } } });
    const { data: { user }, error: userErr } = await userClient.auth.getUser();
    if (userErr || !user) {
      return new Response(JSON.stringify({ error: "Invalid session" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { qr_token } = await req.json().catch(() => ({}));
    if (!qr_token || typeof qr_token !== "string") {
      return new Response(JSON.stringify({ error: "qr_token required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const admin = createClient(url, serviceKey);

    const { data: ev, error: evErr } = await admin
      .from("events")
      .select("id, status, society_id, name")
      .eq("qr_token", qr_token)
      .maybeSingle();

    if (evErr || !ev) {
      return new Response(JSON.stringify({ error: "Invalid QR code" }), {
        status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (ev.status !== "APPROVED") {
      return new Response(JSON.stringify({ error: `Event is ${ev.status}, not open for check-in` }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Verify user belongs to the same society
    const { data: profile } = await admin.from("profiles").select("society_id, name").eq("id", user.id).maybeSingle();
    if (!profile || profile.society_id !== ev.society_id) {
      return new Response(JSON.stringify({ error: "You are not a member of this society" }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Idempotent insert
    const { error: insErr } = await admin
      .from("event_attendance")
      .insert({ event_id: ev.id, user_id: user.id });

    if (insErr) {
      if ((insErr as any).code === "23505") {
        return new Response(JSON.stringify({ ok: true, already: true, event: ev.name }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      throw insErr;
    }

    await admin.rpc("increment_attendance", { _event_id: ev.id });

    return new Response(JSON.stringify({ ok: true, event: ev.name, name: profile.name }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("mark-attendance error", e);
    return new Response(JSON.stringify({ error: "Internal server error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
