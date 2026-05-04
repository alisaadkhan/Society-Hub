// Publishes content_posts whose scheduled_for <= now() and status='SCHEDULED' to Instagram.
// Triggered by pg_cron every 5 minutes. Idempotent per post (sets status PUBLISHING first).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

async function publishToInstagram(igId: string, token: string, imageUrl: string, caption: string) {
  // 1. Create container
  const create = await fetch(
    `https://graph.facebook.com/v19.0/${igId}/media`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image_url: imageUrl, caption, access_token: token }),
    },
  );
  const createJson = await create.json();
  if (!create.ok) throw new Error(`container: ${JSON.stringify(createJson)}`);

  // 2. Publish container
  const pub = await fetch(
    `https://graph.facebook.com/v19.0/${igId}/media_publish`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ creation_id: createJson.id, access_token: token }),
    },
  );
  const pubJson = await pub.json();
  if (!pub.ok) throw new Error(`publish: ${JSON.stringify(pubJson)}`);
  return pubJson.id as string;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  // Authentication: either cron secret OR a privileged user JWT.
  const cronSecret = Deno.env.get("CRON_SECRET");
  const providedCron = req.headers.get("x-cron-secret");
  const isCron = cronSecret && providedCron && providedCron === cronSecret;

  let onlyId: string | null = null;
  if (req.method === "POST") {
    try { onlyId = (await req.json())?.post_id ?? null; } catch { /* noop */ }
  }

  if (!isCron) {
    // Require authenticated SUPER_ADMIN or MEDIA_HEAD; restrict to their society's post.
    const authHeader = req.headers.get("Authorization") ?? "";
    if (!authHeader.toLowerCase().startsWith("bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const jwt = authHeader.slice(7);
    const { data: u, error: ue } = await supabase.auth.getUser(jwt);
    if (ue || !u.user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const { data: roles } = await supabase.from("user_roles").select("role,expires_at").eq("user_id", u.user.id);
    const now = Date.now();
    const allowed = (roles ?? []).some((r: any) =>
      ["SUPER_ADMIN", "MEDIA_HEAD", "PRESIDENT", "VP"].includes(r.role) &&
      (!r.expires_at || new Date(r.expires_at).getTime() > now)
    );
    if (!allowed) {
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    // Manual path requires a specific post_id and society ownership check.
    if (!onlyId) {
      return new Response(JSON.stringify({ error: "post_id required for manual publishing" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const { data: prof } = await supabase.from("profiles").select("society_id").eq("id", u.user.id).maybeSingle();
    const { data: post } = await supabase.from("content_posts").select("society_id").eq("id", onlyId).maybeSingle();
    const isSuperAdmin = (roles ?? []).some((r: any) => r.role === "SUPER_ADMIN");
    if (!post || (!isSuperAdmin && post.society_id !== prof?.society_id)) {
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
  }

  const q = supabase.from("content_posts")
    .select("*")
    .eq("status", "SCHEDULED")
    .lte("scheduled_for", new Date().toISOString())
    .limit(20);
  if (onlyId) q.eq("id", onlyId);

  const { data: due, error } = await q;
  if (error) return new Response(JSON.stringify({ error: error.message }), { status: 500, headers: corsHeaders });


  const results: Array<Record<string, unknown>> = [];

  for (const post of due ?? []) {
    // Lock
    const { data: locked } = await supabase.from("content_posts")
      .update({ status: "PUBLISHING" })
      .eq("id", post.id).eq("status", "SCHEDULED")
      .select().maybeSingle();
    if (!locked) continue;

    const { data: acct } = await supabase.from("social_accounts")
      .select("id, ig_business_account_id")
      .eq("society_id", post.society_id).eq("platform", "INSTAGRAM").maybeSingle();

    const { data: secret } = acct?.id
      ? await supabase.from("social_account_secrets").select("access_token").eq("social_account_id", acct.id).maybeSingle()
      : { data: null } as any;
    const accessToken = secret?.access_token as string | undefined;

    if (!acct?.ig_business_account_id || !accessToken) {
      await supabase.from("content_posts").update({
        status: "FAILED", last_error: "Instagram not connected",
      }).eq("id", post.id);
      await supabase.from("publish_logs").insert({
        content_post_id: post.id, society_id: post.society_id,
        success: false, error: "Instagram not connected",
      });
      results.push({ id: post.id, ok: false, error: "not_connected" });
      continue;
    }
    if (!post.image_url) {
      await supabase.from("content_posts").update({
        status: "FAILED", last_error: "Missing image",
      }).eq("id", post.id);
      results.push({ id: post.id, ok: false, error: "no_image" });
      continue;
    }

    try {
      const externalId = await publishToInstagram(
        acct.ig_business_account_id, acct.access_token, post.image_url, post.caption ?? "",
      );
      await supabase.from("content_posts").update({
        status: "PUBLISHED", external_post_id: externalId,
        published_at: new Date().toISOString(), last_error: null,
      }).eq("id", post.id);
      await supabase.from("publish_logs").insert({
        content_post_id: post.id, society_id: post.society_id,
        success: true, response: { id: externalId },
      });
      results.push({ id: post.id, ok: true, externalId });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "unknown";
      await supabase.from("content_posts").update({
        status: "FAILED", last_error: msg,
      }).eq("id", post.id);
      await supabase.from("publish_logs").insert({
        content_post_id: post.id, society_id: post.society_id,
        success: false, error: msg,
      });
      results.push({ id: post.id, ok: false, error: msg });
    }
  }

  return new Response(JSON.stringify({ processed: results.length, results }), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
