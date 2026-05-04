// Meta OAuth callback - exchanges code for long-lived token + finds IG Business account
// Redirect URL flow:
//   1. /society/media/connect → redirect to FB OAuth dialog
//   2. FB → /functions/v1/meta-oauth-callback?code=...&state=<societyId>:<userId>
//   3. We exchange, persist, redirect back to /society/media?connected=1
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state") ?? "";
  const error = url.searchParams.get("error");
  const appUrl = Deno.env.get("APP_PUBLIC_URL") ?? `${url.protocol}//${url.host}`;

  const back = (params: Record<string, string>) => {
    const u = new URL("/society/media", appUrl);
    Object.entries(params).forEach(([k, v]) => u.searchParams.set(k, v));
    return Response.redirect(u.toString(), 302);
  };

  if (error) return back({ connected: "0", error });
  if (!code || !state) return back({ connected: "0", error: "missing_params" });

  // Verify HMAC-signed state: societyId:userId:nonce:sig
  const parts = state.split(":");
  if (parts.length !== 4) return back({ connected: "0", error: "bad_state" });
  const [societyId, userId, nonce, providedSig] = parts;
  const stateSecret = Deno.env.get("OAUTH_STATE_SECRET") ?? Deno.env.get("META_APP_SECRET")!;
  const payload = `${societyId}:${userId}:${nonce}`;
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(stateSecret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const expectedBuf = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  const expectedSig = Array.from(new Uint8Array(expectedBuf)).map((b) => b.toString(16).padStart(2, "0")).join("");
  // Constant-time compare
  if (expectedSig.length !== providedSig.length) return back({ connected: "0", error: "bad_state" });
  let diff = 0;
  for (let i = 0; i < expectedSig.length; i++) diff |= expectedSig.charCodeAt(i) ^ providedSig.charCodeAt(i);
  if (diff !== 0) return back({ connected: "0", error: "bad_state" });
  const APP_ID = Deno.env.get("META_APP_ID");
  const APP_SECRET = Deno.env.get("META_APP_SECRET");
  const REDIRECT_URI = Deno.env.get("META_REDIRECT_URI");
  if (!APP_ID || !APP_SECRET || !REDIRECT_URI) return back({ connected: "0", error: "config" });

  try {
    // 1. Exchange code → short-lived user token
    const tokenRes = await fetch(
      `https://graph.facebook.com/v19.0/oauth/access_token?client_id=${APP_ID}&redirect_uri=${encodeURIComponent(REDIRECT_URI)}&client_secret=${APP_SECRET}&code=${code}`,
    );
    const tokenJson = await tokenRes.json();
    if (!tokenRes.ok) throw new Error(JSON.stringify(tokenJson));
    const shortToken = tokenJson.access_token as string;

    // 2. Exchange to long-lived (60 days)
    const longRes = await fetch(
      `https://graph.facebook.com/v19.0/oauth/access_token?grant_type=fb_exchange_token&client_id=${APP_ID}&client_secret=${APP_SECRET}&fb_exchange_token=${shortToken}`,
    );
    const longJson = await longRes.json();
    const longToken = (longJson.access_token as string) ?? shortToken;
    const expiresIn = longJson.expires_in as number | undefined;

    // 3. Find Page → Instagram Business account
    const pagesRes = await fetch(
      `https://graph.facebook.com/v19.0/me/accounts?fields=id,name,access_token,instagram_business_account{id,username}&access_token=${longToken}`,
    );
    const pagesJson = await pagesRes.json();
    const pageWithIg = (pagesJson.data ?? []).find((p: any) => p.instagram_business_account);
    if (!pageWithIg) return back({ connected: "0", error: "no_ig_business_account" });

    const igId = pageWithIg.instagram_business_account.id as string;
    const igUsername = pageWithIg.instagram_business_account.username as string;
    const pageId = pageWithIg.id as string;
    const pageToken = pageWithIg.access_token as string; // page tokens never expire when long-lived

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { data: acct } = await supabase.from("social_accounts").upsert({
      society_id: societyId,
      platform: "INSTAGRAM",
      ig_business_account_id: igId,
      fb_page_id: pageId,
      token_expires_at: expiresIn ? new Date(Date.now() + expiresIn * 1000).toISOString() : null,
      account_username: igUsername,
      connected_by: userId,
    }, { onConflict: "society_id,platform" }).select("id").single();

    if (acct?.id) {
      await supabase.from("social_account_secrets").upsert({
        social_account_id: acct.id,
        access_token: pageToken,
        updated_at: new Date().toISOString(),
      });
    }

    return back({ connected: "1", username: igUsername });
  } catch (e) {
    return back({ connected: "0", error: e instanceof Error ? e.message : "unknown" });
  }
});
