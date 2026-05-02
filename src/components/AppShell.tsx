import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { RoleBadge } from "@/components/RoleBadge";
import { AvatarUploader } from "@/components/AvatarUploader";
import { NotificationBell } from "@/components/NotificationBell";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard, Building2, ShieldCheck, Wallet, Receipt, Users,
  GitPullRequest, LogOut, FileSpreadsheet, GavelIcon, UserCog,
  Calendar, Kanban, ScanLine, Megaphone, FileText, ScrollText, Trophy, Bell,
  TrendingUp, FolderOpen, MessageSquare, KeyRound, GraduationCap,
} from "lucide-react";
import type { Database } from "@/integrations/supabase/types";

type Role = Database["public"]["Enums"]["app_role"];

interface NavItem { to: string; label: string; icon: any; allow: Role[]; }

const NAV: NavItem[] = [
  { to: "/admin/dashboard",         label: "Dashboard",        icon: LayoutDashboard, allow: ["SUPER_ADMIN"] },
  { to: "/admin/societies",         label: "Society Registry", icon: Building2,        allow: ["SUPER_ADMIN"] },
  { to: "/admin/budgets",           label: "Budget Sanctions", icon: GavelIcon,        allow: ["SUPER_ADMIN"] },
  { to: "/admin/report",            label: "Global Report",    icon: FileSpreadsheet,  allow: ["SUPER_ADMIN"] },
  { to: "/admin/security",          label: "Security Logs",    icon: ShieldCheck,      allow: ["SUPER_ADMIN"] },
  { to: "/admin/audit",             label: "Audit Logs",       icon: ScrollText,       allow: ["SUPER_ADMIN"] },
  { to: "/admin/university",        label: "University View",  icon: GraduationCap,    allow: ["SUPER_ADMIN"] },

  { to: "/society/executive",       label: "Executive",        icon: LayoutDashboard,  allow: ["PRESIDENT","VP"] },
  { to: "/society/report",          label: "Society Report",   icon: FileText,         allow: ["PRESIDENT","VP"] },
  { to: "/society/budgets",         label: "Budgets",          icon: Wallet,           allow: ["PRESIDENT","VP","ACCOUNTANT"] },
  { to: "/society/events",          label: "Events",           icon: Calendar,         allow: ["PRESIDENT","VP","EVENT_MANAGER"] },
  { to: "/society/tasks",           label: "Tasks",            icon: Kanban,           allow: ["PRESIDENT","VP","SECRETARY","EVENT_MANAGER"] },
  { to: "/society/media",           label: "Media Calendar",   icon: Megaphone,        allow: ["PRESIDENT","VP","MEDIA_HEAD"] },
  { to: "/society/roles",           label: "Manage Roles",     icon: UserCog,          allow: ["PRESIDENT","VP"] },
  { to: "/society/requests",        label: "Join Requests",    icon: GitPullRequest,   allow: ["PRESIDENT","VP"] },
  { to: "/society/files",           label: "Files",            icon: FolderOpen,       allow: ["PRESIDENT","VP","SECRETARY","EVENT_MANAGER","MEDIA_HEAD","ACCOUNTANT","MEMBER"] },
  { to: "/society/threads",         label: "Threads",          icon: MessageSquare,    allow: ["PRESIDENT","VP","SECRETARY","EVENT_MANAGER","MEDIA_HEAD","ACCOUNTANT","MEMBER"] },
  { to: "/society/api-keys",        label: "API Keys",         icon: KeyRound,         allow: ["PRESIDENT","VP"] },

  { to: "/society/finance",         label: "Finance",          icon: Wallet,           allow: ["ACCOUNTANT"] },
  { to: "/society/transactions",    label: "Ledger",           icon: Receipt,          allow: ["ACCOUNTANT"] },
  { to: "/society/reports",         label: "Reports",          icon: FileSpreadsheet,  allow: ["ACCOUNTANT"] },

  { to: "/scan",                    label: "Scan QR",          icon: ScanLine,         allow: ["PRESIDENT","VP","EVENT_MANAGER","SECRETARY","ACCOUNTANT","MEDIA_HEAD","MEMBER"] },
  { to: "/member",                  label: "My Society",       icon: Users,            allow: ["MEMBER","SECRETARY","EVENT_MANAGER","MEDIA_HEAD","PRESIDENT","VP","ACCOUNTANT"] },
  { to: "/leaderboard",             label: "Leaderboard",      icon: Trophy,           allow: ["SUPER_ADMIN","PRESIDENT","VP","SECRETARY","EVENT_MANAGER","MEDIA_HEAD","ACCOUNTANT","MEMBER","INTERN"] },
  { to: "/benchmarks",              label: "Benchmarks",       icon: TrendingUp,       allow: ["SUPER_ADMIN","PRESIDENT","VP","ACCOUNTANT"] },
  { to: "/settings/notifications",  label: "Notifications",    icon: Bell,             allow: ["SUPER_ADMIN","PRESIDENT","VP","SECRETARY","EVENT_MANAGER","MEDIA_HEAD","ACCOUNTANT","MEMBER","INTERN"] },
];

export const AppShell = () => {
  const { profile, primaryRole, roles, signOut } = useAuth();
  const navigate = useNavigate();
  const visibleNav = NAV.filter((n) => n.allow.some((r) => roles.includes(r)));

  return (
    <div className="flex min-h-screen w-full">
      <aside className="hidden md:flex w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar">
        <div className="px-6 py-5 border-b border-sidebar-border">
          <div className="font-display text-xl font-semibold text-sidebar-accent-foreground">SocietyOS</div>
          <div className="text-xs text-muted-foreground mt-0.5">Society management</div>
        </div>
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {visibleNav.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              className={({ isActive }) => cn(
                "flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors",
                isActive
                  ? "bg-sidebar-accent text-sidebar-accent-foreground"
                  : "text-sidebar-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
              )}
            >
              <n.icon className="h-4 w-4" />
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="p-4 border-t border-sidebar-border">
          <div className="flex items-center gap-3 mb-3">
            <AvatarUploader size={36} />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium truncate text-sidebar-accent-foreground">{profile?.name ?? "Member"}</div>
              <div className="text-xs text-muted-foreground truncate">{profile?.email}</div>
            </div>
          </div>
          {primaryRole && <div className="mb-3"><RoleBadge role={primaryRole} /></div>}
          <Button variant="ghost" size="sm" className="w-full justify-start" onClick={async () => { await signOut(); navigate("/auth"); }}>
            <LogOut className="h-4 w-4 mr-2" /> Sign out
          </Button>
        </div>
      </aside>

      <main className="flex-1 min-w-0">
        {/* Mobile header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-sidebar">
          <div className="md:hidden font-display font-semibold">SocietyOS</div>
          <div className="hidden md:block" />
          <div className="flex items-center gap-2">
            {primaryRole && <span className="md:hidden"><RoleBadge role={primaryRole} /></span>}
            <NotificationBell />
          </div>
        </div>
        <div className="p-4 md:p-8 max-w-7xl mx-auto animate-fade-in">
          <Outlet />
        </div>
      </main>
    </div>
  );
};
