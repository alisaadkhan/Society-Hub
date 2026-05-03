// Shared auth + helpers for edge functions.
import { createClient, SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { z, ZodTypeAny } from "https://esm.sh/zod@3.23.8";

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
};

export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// ----- Env validation (fail fast) -----
const REQUIRED = ["SUPABASE_URL", "SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY"];
export function assertEnv() {
  for (const key of REQUIRED) {
    if (!Deno.env.get(key)) throw new Error(`Missing required env: ${key}`);
  }
}

export interface AuthCtx {
  userId: string;
  email: string;
  user: SupabaseClient;
  admin: SupabaseClient;
}

export async function requireUser(req: Request): Promise<AuthCtx | Response> {
  assertEnv();
  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader.toLowerCase().startsWith("bearer ")) return json({ error: "Unauthorized" }, 401);
  const jwt = authHeader.slice(7);

  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const user = createClient(url, anon, { global: { headers: { Authorization: `Bearer ${jwt}` } } });
  const admin = createClient(url, service);

  const { data, error } = await admin.auth.getUser(jwt);
  if (error || !data.user) return json({ error: "Unauthorized" }, 401);
  return { userId: data.user.id, email: data.user.email ?? "", user, admin };
}

export async function userHasRole(admin: SupabaseClient, userId: string, roles: string[]): Promise<boolean> {
  const { data } = await admin.from("user_roles").select("role,expires_at").eq("user_id", userId);
  if (!data) return false;
  const now = Date.now();
  return data.some((r: any) =>
    roles.includes(r.role) && (!r.expires_at || new Date(r.expires_at).getTime() > now)
  );
}

export async function getUserSocietyId(admin: SupabaseClient, userId: string): Promise<string | null> {
  const { data } = await admin.from("profiles").select("society_id").eq("id", userId).maybeSingle();
  return data?.society_id ?? null;
}

// ----- Zod helper -----
export async function parseBody<T extends ZodTypeAny>(req: Request, schema: T): Promise<z.infer<T> | Response> {
  let raw: unknown;
  try { raw = await req.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
  const result = schema.safeParse(raw);
  if (!result.success) return json({ error: "Validation failed", details: result.error.flatten().fieldErrors }, 400);
  return result.data;
}

// ----- Ad-hoc rate limiting via DB (fixed window) -----
export async function rateLimit(admin: SupabaseClient, key: string, limit: number, windowSec: number): Promise<boolean> {
  const windowStart = new Date(Math.floor(Date.now() / 1000 / windowSec) * windowSec * 1000).toISOString();
  // Try insert, then increment if exists.
  const { data: existing } = await admin
    .from("rate_limits")
    .select("id,count")
    .eq("bucket_key", key)
    .eq("window_started_at", windowStart)
    .maybeSingle();

  if (existing) {
    if (existing.count >= limit) return false;
    await admin.from("rate_limits").update({ count: existing.count + 1 }).eq("id", existing.id);
    return true;
  }
  const { error } = await admin.from("rate_limits").insert({ bucket_key: key, window_started_at: windowStart, count: 1 });
  if (error) {
    // Race: someone inserted between our read and write — treat as allowed but caller can retry.
    return true;
  }
  // Cleanup old buckets occasionally (1% chance) — keeps table bounded.
  if (Math.random() < 0.01) {
    const cutoff = new Date(Date.now() - windowSec * 1000 * 10).toISOString();
    await admin.from("rate_limits").delete().lt("window_started_at", cutoff);
  }
  return true;
}

export function tooManyRequests() {
  return json({ error: "Too many requests, slow down." }, 429);
}

// ----- Notifications -----
export type NotifyKind = "BUDGET" | "EVENT" | "ROLE" | "GENERAL";

const KIND_TO_PREF: Record<NotifyKind, "budget_alerts" | "event_alerts" | "role_alerts" | null> = {
  BUDGET: "budget_alerts",
  EVENT: "event_alerts",
  ROLE: "role_alerts",
  GENERAL: null,
};

async function filterByPreferences(admin: SupabaseClient, user_ids: string[], kind: NotifyKind): Promise<string[]> {
  const prefField = KIND_TO_PREF[kind];
  if (!prefField || user_ids.length === 0) return user_ids;
  const { data } = await admin.from("notification_preferences")
    .select(`user_id, ${prefField}`).in("user_id", user_ids);
  const disabled = new Set((data ?? []).filter((r: any) => r[prefField] === false).map((r: any) => r.user_id));
  return user_ids.filter((id) => !disabled.has(id));
}

const NotifySchema = z.object({
  user_ids: z.array(z.string().uuid()).max(500),
  society_id: z.string().uuid().nullable().optional(),
  title: z.string().min(1).max(200),
  body: z.string().max(2000).optional(),
  category: z.string().max(40).optional(),
  link: z.string().max(500).optional(),
  deep_link_path: z.string().max(500).optional(),
  kind: z.enum(["BUDGET","EVENT","ROLE","GENERAL"]).optional(),
  scheduled_for: z.string().datetime().optional(),
  idempotency_key: z.string().max(120).optional(),
});

// Insert with retry. Uses idempotency_key (unique per user) to dedupe.
async function insertWithRetry(admin: SupabaseClient, rows: any[], maxAttempts = 3) {
  let attempt = 0;
  while (attempt < maxAttempts) {
    attempt++;
    const { error } = await admin.from("notifications").upsert(rows, {
      onConflict: "user_id,idempotency_key", ignoreDuplicates: true,
    });
    if (!error) return;
    // log attempt error for the rows already inserted (best-effort)
    if (attempt >= maxAttempts) {
      console.error("notify insert failed after retries", error.message);
      // Persist failure markers if any rows were partially queued
      try {
        await admin.from("notifications").update({
          last_attempt_error: error.message,
          delivery_attempts: attempt,
        }).in("idempotency_key", rows.map((r) => r.idempotency_key).filter(Boolean));
      } catch (_) { /* ignore */ }
      throw error;
    }
    await new Promise((r) => setTimeout(r, 200 * attempt));
  }
}

export async function notify(admin: SupabaseClient, params: z.infer<typeof NotifySchema>) {
  const parsed = NotifySchema.parse(params);
  const kind = parsed.kind ?? "GENERAL";
  const recipients = await filterByPreferences(admin, parsed.user_ids, kind);
  if (recipients.length === 0) return;
  const now = new Date();
  const scheduled = parsed.scheduled_for ? new Date(parsed.scheduled_for) : null;
  const isImmediate = !scheduled || scheduled <= now;
  const rows = recipients.map((uid) => ({
    user_id: uid,
    society_id: parsed.society_id ?? null,
    title: parsed.title,
    body: parsed.body,
    category: parsed.category ?? "INFO",
    link: parsed.link,
    deep_link_path: parsed.deep_link_path ?? parsed.link ?? null,
    scheduled_for: scheduled ? scheduled.toISOString() : null,
    idempotency_key: parsed.idempotency_key ? `${parsed.idempotency_key}:${uid}` : null,
    delivered_at: isImmediate ? new Date().toISOString() : null,
    delivery_attempts: isImmediate ? 1 : 0,
  }));
  await insertWithRetry(admin, rows);
}

const AuditSchema = z.object({
  action: z.string().min(1).max(80),
  metadata: z.record(z.unknown()).default({}),
  category: z.enum(["BUDGET","EVENT","ROLE","AUTH","OTHER"]).default("OTHER"),
});

export async function audit(
  admin: SupabaseClient, action: string, userId: string, email: string,
  metadata: Record<string, unknown>,
  category?: "BUDGET" | "EVENT" | "ROLE" | "AUTH" | "OTHER",
) {
  const parsed = AuditSchema.parse({ action, metadata, category });
  await admin.from("audit_logs").insert({
    action: parsed.action, user_id: userId, user_email: email,
    metadata: parsed.metadata, category: parsed.category,
  });
}
