import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const body = await req.json().catch(() => ({}));
    const { email, password } = body ?? {};
    
    if (!email || !password) {
      return new Response(JSON.stringify({ error: "Email and password required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const fwd = req.headers.get("x-forwarded-for") ?? "";
    const ip = fwd.split(",")[0].trim() || req.headers.get("cf-connecting-ip") || "unknown";

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const redisUrl = Deno.env.get("UPSTASH_REDIS_REST_URL");
    const redisToken = Deno.env.get("UPSTASH_REDIS_REST_TOKEN");

    const adminClient = createClient(supabaseUrl, supabaseServiceKey);

    // 1. Check Rate Limit via Upstash Redis (if configured)
    if (redisUrl && redisToken) {
      try {
        const { Redis } = await import("https://esm.sh/@upstash/redis");
        const redis = new Redis({ url: redisUrl, token: redisToken });
        
        const ipKey = `rate_limit:login:ip:${ip}`;
        const userKey = `rate_limit:login:user:${email}`;

        const [ipReqs, userReqs] = await Promise.all([
          redis.incr(ipKey),
          redis.incr(userKey)
        ]);

        if (ipReqs === 1) await redis.expire(ipKey, 60); // 1 minute window
        if (userReqs === 1) await redis.expire(userKey, 60);

        if (ipReqs > 10 || userReqs > 10) {
          return new Response(JSON.stringify({ error: "Rate limit exceeded. Please try again later." }), {
            status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      } catch (e) {
        console.error("Redis error:", e);
      }
    }

    // 2. Check Lockout (Lockout after 5 failed attempts in last 15 mins)
    const fifteenMinsAgo = new Date(Date.now() - 15 * 60 * 1000).toISOString();
    
    // Check IP-based or User-based lockouts in DB
    const { data: attempts, error: attemptError } = await adminClient
      .from("login_attempts")
      .select("id")
      .eq("success", false)
      .gte("attempt_at", fifteenMinsAgo)
      .or(`ip_address.eq.${ip},user_email.eq.${email}`);

    if (attempts && attempts.length >= 5) {
      return new Response(JSON.stringify({ error: "Too many failed attempts. Account locked for 15 minutes. Please complete CAPTCHA to proceed (Feature pending)." }), {
        status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 2. Call Supabase GoTrue Auth API directly
    const authRes = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "apikey": supabaseAnonKey,
      },
      body: JSON.stringify({ email, password }),
    });

    const authData = await authRes.json();

    if (!authRes.ok) {
      // 3. Log Failed Attempt
      await adminClient.from("login_attempts").insert({
        ip_address: ip,
        user_email: email,
        success: false
      });
      return new Response(JSON.stringify(authData), {
        status: authRes.status, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 4. Log Success
    await adminClient.from("login_attempts").insert({
      ip_address: ip,
      user_email: email,
      success: true
    });

    // Also trigger the standard audit log (like log-login did)
    // We can do this asynchronously without blocking the response
    let city = null, country = null, lat = null, lng = null;
    if (ip !== "unknown") {
      try {
        const r = await fetch(`http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,country,city,lat,lon`);
        const j = await r.json();
        if (j?.status === "success") {
          city = j.city; country = j.country; lat = j.lat; lng = j.lon;
        }
      } catch { /* skip */ }
    }

    await adminClient.from("audit_logs").insert({
      user_id: authData.user?.id,
      user_email: email,
      action: "LOGIN",
      ip_address: ip,
      location_city: city,
      location_country: country,
      latitude: lat,
      longitude: lng,
      metadata: { ua: req.headers.get("user-agent") },
    });

    return new Response(JSON.stringify(authData), {
      status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
