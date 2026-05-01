// Shared auth + helpers for approval edge functions.
import { createClient, SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

export interface AuthCtx {
  userId: string;
  email: string;
  user: SupabaseClient;
  admin: SupabaseClient;
}

export async function requireUser(req: Request): Promise<AuthCtx | Response> {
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
  const { data } = await admin.from("user_roles").select("role").eq("user_id", userId);
  if (!data) return false;
  return data.some((r) => roles.includes(r.role));
}

export async function getUserSocietyId(admin: SupabaseClient, userId: string): Promise<string | null> {
  const { data } = await admin.from("profiles").select("society_id").eq("id", userId).maybeSingle();
  return data?.society_id ?? null;
}

// Notification kinds map to per-user preference flags.
export type NotifyKind = "BUDGET" | "EVENT" | "ROLE" | "GENERAL";

const KIND_TO_PREF: Record<NotifyKind, "budget_alerts" | "event_alerts" | "role_alerts" | null> = {
  BUDGET: "budget_alerts",
  EVENT: "event_alerts",
  ROLE: "role_alerts",
  GENERAL: null,
};

async function filterByPreferences(
  admin: SupabaseClient,
  user_ids: string[],
  kind: NotifyKind,
): Promise<string[]> {
  const prefField = KIND_TO_PREF[kind];
  if (!prefField || user_ids.length === 0) return user_ids;
  const { data } = await admin
    .from("notification_preferences")
    .select(`user_id, ${prefField}`)
    .in("user_id", user_ids);
  const disabled = new Set((data ?? []).filter((r: any) => r[prefField] === false).map((r: any) => r.user_id));
  return user_ids.filter((id) => !disabled.has(id));
}

export async function notify(admin: SupabaseClient, params: {
  user_ids: string[];
  society_id?: string | null;
  title: string;
  body?: string;
  category?: string;
  link?: string;
  deep_link_path?: string;
  kind?: NotifyKind;
}) {
  const kind = params.kind ?? "GENERAL";
  const recipients = await filterByPreferences(admin, params.user_ids, kind);
  if (recipients.length === 0) return;
  const rows = recipients.map((uid) => ({
    user_id: uid,
    society_id: params.society_id ?? null,
    title: params.title,
    body: params.body,
    category: params.category ?? "INFO",
    link: params.link,
    deep_link_path: params.deep_link_path ?? params.link ?? null,
  }));
  await admin.from("notifications").insert(rows);
}

export async function audit(
  admin: SupabaseClient,
  action: string,
  userId: string,
  email: string,
  metadata: Record<string, unknown>,
  category?: "BUDGET" | "EVENT" | "ROLE" | "AUTH" | "OTHER",
) {
  await admin.from("audit_logs").insert({
    action,
    user_id: userId,
    user_email: email,
    metadata,
    category: category ?? "OTHER",
  });
}
