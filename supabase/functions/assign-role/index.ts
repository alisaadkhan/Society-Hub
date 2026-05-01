// Assign or remove a society role for a member. President/VP only.
import { requireUser, userHasRole, getUserSocietyId, notify, audit, corsHeaders, json } from "../_shared/auth.ts";

const ASSIGNABLE = ["MEMBER", "INTERN", "SECRETARY", "ACCOUNTANT", "EVENT_MANAGER", "MEDIA_HEAD"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const ctx = await requireUser(req);
  if (ctx instanceof Response) return ctx;
  const { userId, email, admin } = ctx;

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
  const { target_user_id, role, action } = body ?? {};
  if (!target_user_id || !ASSIGNABLE.includes(role) || !["add", "remove"].includes(action)) {
    return json({ error: "target_user_id, role, action (add|remove) required" }, 400);
  }

  const isExec = await userHasRole(admin, userId, ["PRESIDENT", "VP", "SUPER_ADMIN"]);
  if (!isExec) return json({ error: "Forbidden: executive role required" }, 403);

  const sid = await getUserSocietyId(admin, userId);
  const targetSid = await getUserSocietyId(admin, target_user_id);
  const isSuper = await userHasRole(admin, userId, ["SUPER_ADMIN"]);
  if (!isSuper && (!sid || sid !== targetSid)) return json({ error: "Member not in your society" }, 403);

  if (action === "add") {
    const { error } = await admin.from("user_roles")
      .insert({ user_id: target_user_id, role, society_id: targetSid })
      .select().maybeSingle();
    if (error && !error.message.includes("duplicate")) return json({ error: error.message }, 500);
  } else {
    if (role === "MEMBER") return json({ error: "Cannot remove base MEMBER role" }, 400);
    const { error } = await admin.from("user_roles")
      .delete().eq("user_id", target_user_id).eq("role", role);
    if (error) return json({ error: error.message }, 500);
  }

  await notify(admin, {
    user_ids: [target_user_id],
    society_id: targetSid,
    title: action === "add" ? `Role assigned: ${role}` : `Role removed: ${role}`,
    category: "INFO",
    kind: "ROLE",
  });
  await audit(admin, "ROLE_CHANGE", userId, email, { target_user_id, role, action }, "ROLE");
  return json({ ok: true });
});
