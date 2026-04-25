import { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import type { Database } from "@/integrations/supabase/types";

type Role = Database["public"]["Enums"]["app_role"];

export const ProtectedRoute = ({ children, allow, requirePermissions }: { children: ReactNode; allow?: Role[], requirePermissions?: string[] }) => {
  const { user, roles, permissions, loading } = useAuth();
  
  if (loading) return <div className="flex h-screen items-center justify-center text-muted-foreground">Loading…</div>;
  if (!user) return <Navigate to="/auth" replace />;
  
  if (allow && !roles.some((r) => allow.includes(r))) {
    return <Navigate to="/" replace />;
  }

  if (requirePermissions && !requirePermissions.every(p => permissions.includes(p))) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
};
