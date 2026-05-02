// Issue or revoke API keys for a society. President/VP only.
// On creation, the plaintext key is returned ONCE; only the SHA-256 hash is stored.
import { z } from "https://esm.sh/zod@3.23.8";
import { requireUser, userHasRole, getUserSocietyId, corsHeaders, json, parseBody, rateLimit, tooManyRequests, audit } from "../_shared/auth.ts";

const Body = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create"),
    name: z.string().min(1).max(80),
    scopes: z.array(z.enum(["read:events","read:members","read:budgets"])).min(1).max(10),
  }),
  z.object({
    action: z.literal("revoke"),
    key_id: z.string().uuid(),
  }),
]);

async function sha256Hex(input: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function randomKey() {
  const arr = new Uint8Array(32);
  crypto.getRandomValues(arr);
  return Array.from(arr).map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const ctx = await requireUser(req);
  if (ctx instanceof Response) return ctx;
  const { userId, email, admin } = ctx;

  if (!(await rateLimit(admin, `manage-api-keys:${userId}`, 20, 60))) return tooManyRequests();

  const body = await parseBody(req, Body);
  if (body instanceof Response) return body;

  if (!(await userHasRole(admin, userId, ["PRESIDENT", "VP", "SUPER_ADMIN"]))) {
    return json({ error: "Forbidden" }, 403);
  }
  const sid = await getUserSocietyId(admin, userId);
  if (!sid) return json({ error: "No society context" }, 400);

  if (body.action === "create") {
    const secret = randomKey();
    const prefix = `sk_${secret.slice(0, 8)}`;
    const fullKey = `${prefix}_${secret.slice(8)}`;
    const key_hash = await sha256Hex(fullKey);
    const { data, error } = await admin.from("api_keys").insert({
      society_id: sid, name: body.name, scopes: body.scopes,
      key_prefix: prefix, key_hash, created_by: userId,
    }).select("id,name,key_prefix,scopes,created_at").single();
    if (error) return json({ error: error.message }, 500);
    await audit(admin, "API_KEY_CREATE", userId, email, { key_id: data.id, scopes: body.scopes }, "OTHER");
    return json({ ok: true, key: fullKey, record: data, message: "Store this key now — it will not be shown again." });
  }

  // revoke
  const { error } = await admin.from("api_keys")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", body.key_id).eq("society_id", sid);
  if (error) return json({ error: error.message }, 500);
  await audit(admin, "API_KEY_REVOKE", userId, email, { key_id: body.key_id }, "OTHER");
  return json({ ok: true });
});
