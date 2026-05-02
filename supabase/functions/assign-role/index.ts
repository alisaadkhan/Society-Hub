// Assign or remove a society role for a member with optional expiry. President/VP only.
import { z } from "https://esm.sh/zod@3.23.8";
import { requireUser, userHasRole, getUserSocietyId, notify, audit, corsHeaders, json, parseBody, rateLimit, tooManyRequests } from "../_shared/auth.ts";

const ASSIGNABLE = ["MEMBER", "INTERN", "SECRETARY", "ACCOUNTANT", "EVENT_MANAGER", "MEDIA_HEAD"] as const;

const Body = z.object({
  target_user_id: z.string().uuid(),
  role: z.enum(ASSIGNABLE),
  action: z.enum(["add", "remove"]),
  expires_at: z.string().datetime().optional(), // ISO 8601
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const ctx = await requireUser(req);
  if (ctx instanceof Response) return ctx;
  const { userId, email, admin } = ctx;

  if (!(await rateLimit(admin, `assign-role:${userId}`, 60, 60))) return tooManyRequests();

  const body = await parseBody(req, Body);
  if (body instanceof Response) return body;

  const isExec = await userHasRole(admin, userId, ["PRESIDENT", "VP", "SUPER_ADMIN"]);
  if (!isExec) return json({ error: "Forbidden: executive role required" }, 403);

  const sid = await getUserSocietyId(admin, userId);
  const targetSid = await getUserSocietyId(admin, body.target_user_id);
  const isSuper = await userHasRole(admin, userId, ["SUPER_ADMIN"]);
  if (!isSuper && (!sid || sid !== targetSid)) return json({ error: "Member not in your society" }, 403);

  if (body.action === "add") {
    const { error } = await admin.from("user_roles")
      .upsert({ user_id: body.target_user_id, role: body.role, society_id: targetSid, expires_at: body.expires_at ?? null },
              { onConflict: "user_id,role" });
    if (error) return json({ error: error.message }, 500);
  } else {
    if (body.role === "MEMBER") return json({ error: "Cannot remove base MEMBER role" }, 400);
    const { error } = await admin.from("user_roles")
      .delete().eq("user_id", body.target_user_id).eq("role", body.role);
    if (error) return json({ error: error.message }, 500);
  }

  await notify(admin, {
    user_ids: [body.target_user_id],
    society_id: targetSid,
    title: body.action === "add" ? `Role assigned: ${body.role}` : `Role removed: ${body.role}`,
    body: body.expires_at ? `Expires ${new Date(body.expires_at).toLocaleString()}` : undefined,
    category: "INFO",
    kind: "ROLE",
  });
  await audit(admin, "ROLE_CHANGE", userId, email,
    { target_user_id: body.target_user_id, role: body.role, action: body.action, expires_at: body.expires_at ?? null },
    "ROLE");
  return json({ ok: true });
});
