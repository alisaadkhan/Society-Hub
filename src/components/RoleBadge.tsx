import { cn } from "@/lib/utils";
import type { Database } from "@/integrations/supabase/types";

type Role = Database["public"]["Enums"]["app_role"];

const ROLE_STYLES: Record<Role, { label: string; cls: string }> = {
  SUPER_ADMIN: { label: "Super Admin", cls: "bg-role-admin/15 text-role-admin border-role-admin/30" },
  PRESIDENT:   { label: "President",   cls: "bg-role-president/15 text-role-president border-role-president/40" },
  VP:          { label: "Vice President", cls: "bg-role-vp/15 text-role-vp border-role-vp/40" },
  ACCOUNTANT:  { label: "Accountant",  cls: "bg-role-accountant/15 text-role-accountant border-role-accountant/40" },
  SECRETARY:   { label: "Secretary",   cls: "bg-role-secretary/15 text-role-secretary border-role-secretary/40" },
  EVENT_MANAGER: { label: "Event Manager", cls: "bg-role-event/15 text-role-event border-role-event/40" },
  MEDIA_HEAD:  { label: "Media Head",  cls: "bg-role-media/15 text-role-media border-role-media/40" },
  MEMBER:      { label: "Member",      cls: "bg-role-member/15 text-role-member border-role-member/40" },
  INTERN:      { label: "Intern",      cls: "bg-role-intern/15 text-role-intern border-role-intern/40" },
};

export const RoleBadge = ({ role, className }: { role: Role; className?: string }) => {
  const cfg = ROLE_STYLES[role];
  return (
    <span className={cn(
      "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium",
      cfg.cls,
      className,
    )}>
      {cfg.label}
    </span>
  );
};

export const ROLE_LABEL: Record<Role, string> = Object.fromEntries(
  Object.entries(ROLE_STYLES).map(([k, v]) => [k, v.label])
) as Record<Role, string>;
