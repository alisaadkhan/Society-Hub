import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { RoleBadge } from "@/components/RoleBadge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ListChecks, ScanLine, LogOut } from "lucide-react";

export const InternShell = () => {
  const { profile, primaryRole, signOut } = useAuth();
  const navigate = useNavigate();
  const NAV = [
    { to: "/intern/tasks", label: "My Tasks", icon: ListChecks },
    { to: "/scan",         label: "Scan QR",  icon: ScanLine },
  ];
  return (
    <div className="flex min-h-screen w-full">
      <aside className="hidden md:flex w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar">
        <div className="px-6 py-5 border-b border-sidebar-border">
          <div className="font-display text-xl font-bold gradient-text">SocietyOS</div>
          <div className="text-xs text-muted-foreground mt-0.5">Intern workspace</div>
        </div>
        <nav className="flex-1 p-3 space-y-1">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} className={({ isActive }) => cn(
              "flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors",
              isActive ? "bg-sidebar-accent text-sidebar-accent-foreground"
                       : "text-sidebar-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
            )}>
              <n.icon className="h-4 w-4" />{n.label}
            </NavLink>
          ))}
        </nav>
        <div className="p-4 border-t border-sidebar-border">
          <div className="flex items-center gap-3 mb-3">
            <div className="h-9 w-9 rounded-full bg-gradient-primary flex items-center justify-center text-sm font-semibold text-primary-foreground">
              {(profile?.name ?? profile?.email ?? "?").charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium truncate text-sidebar-accent-foreground">{profile?.name ?? "Intern"}</div>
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
        <div className="md:hidden flex items-center justify-between px-4 py-3 border-b border-border bg-sidebar">
          <div className="font-display font-bold gradient-text">SocietyOS</div>
          {primaryRole && <RoleBadge role={primaryRole} />}
        </div>
        <div className="p-4 md:p-8 max-w-7xl mx-auto animate-fade-in"><Outlet /></div>
      </main>
    </div>
  );
};
