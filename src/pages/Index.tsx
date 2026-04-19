import { Navigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";

export default function Index() {
  const { user, loading, primaryRole, profile } = useAuth();

  if (loading) return <div className="flex h-screen items-center justify-center text-muted-foreground">Loading…</div>;
  if (!user) return <Navigate to="/auth" replace />;

  if (primaryRole === "SUPER_ADMIN") return <Navigate to="/admin/dashboard" replace />;
  if (primaryRole === "PRESIDENT" || primaryRole === "VP") return <Navigate to="/society/executive" replace />;
  if (primaryRole === "ACCOUNTANT") return <Navigate to="/society/finance" replace />;
  if (primaryRole === "EVENT_MANAGER") return <Navigate to="/society/events" replace />;
  if (primaryRole === "INTERN") return <Navigate to="/intern/tasks" replace />;
  if (!profile?.society_id) return <Navigate to="/onboarding" replace />;
  return <Navigate to="/member" replace />;
}
