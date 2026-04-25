import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

type Role = Database["public"]["Enums"]["app_role"];
type Profile = Database["public"]["Tables"]["profiles"]["Row"];

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  roles: Role[];
  permissions: string[];
  primaryRole: Role | null;
  loading: boolean;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
  societies: { id: string; name: string; roles: Role[] }[];
  activeSocietyId: string | null;
  switchSociety: (id: string) => Promise<void>;
}

const ROLE_PRIORITY: Role[] = [
  "SUPER_ADMIN", "TEACHER", "PRESIDENT", "VP", "ACCOUNTANT",
  "SECRETARY", "EVENT_MANAGER", "MEDIA_HEAD", "INTERN", "MEMBER",
];

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [roles, setRoles] = useState<Role[]>([]);
  const [societies, setSocieties] = useState<{ id: string; name: string; roles: Role[] }[]>([]);
  const [loading, setLoading] = useState(true);

  const [permissions, setPermissions] = useState<string[]>([]);

  const loadProfileAndRoles = async (uid: string) => {
    // 1. Load Profile
    const { data: p } = await supabase.from("profiles").select("*").eq("id", uid).maybeSingle();
    setProfile(p ?? null);

    // 2. Load all roles for this user across all societies
    const { data: userRoles } = await supabase
      .from("user_roles")
      .select("role, society_id, societies(id, name)")
      .eq("user_id", uid);

    if (userRoles) {
      // 3. Aggregate societies
      const socMap = new Map<string, { id: string; name: string; roles: Role[] }>();
      userRoles.forEach((ur: any) => {
        if (ur.society_id && ur.societies) {
          const s = socMap.get(ur.society_id) || { id: ur.society_id, name: ur.societies.name, roles: [] };
          s.roles.push(ur.role as Role);
          socMap.set(ur.society_id, s);
        }
      });

      const globalRoles = userRoles.filter(r => !r.society_id).map(r => r.role as Role);
      const socList = Array.from(socMap.values());
      setSocieties(socList);

      // Determine active society roles
      const activeSocId = p?.active_society_id || p?.society_id;
      const activeSoc = socList.find(s => s.id === activeSocId);
      
      const currentRoles = activeSoc ? activeSoc.roles : [];
      const combinedRoles = [...new Set([...globalRoles, ...currentRoles])];
      setRoles(combinedRoles);

      // 4. Load PBAC Permissions based on active roles
      if (combinedRoles.length > 0) {
        const { data: perms } = await supabase
          .from("role_permissions")
          .select("permissions(name)")
          .in("role", combinedRoles);
          
        if (perms) {
          const pNames = perms.map((p: any) => p.permissions?.name).filter(Boolean);
          setPermissions([...new Set(pNames)]);
        }
      } else {
        setPermissions([]);
      }
    } else {
      setSocieties([]);
      setRoles([]);
      setPermissions([]);
    }
  };

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      setUser(s?.user ?? null);
      if (s?.user) {
        setTimeout(() => loadProfileAndRoles(s.user.id), 0);
      } else {
        setProfile(null);
        setRoles([]);
        setSocieties([]);
      }
    });

    supabase.auth.getSession().then(({ data: { session: s } }) => {
      setSession(s);
      setUser(s?.user ?? null);
      if (s?.user) loadProfileAndRoles(s.user.id).finally(() => setLoading(false));
      else setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  const primaryRole = roles.length
    ? ROLE_PRIORITY.find((r) => roles.includes(r)) ?? roles[0]
    : null;

  const signOut = async () => {
    await supabase.auth.signOut();
  };

  const refresh = async () => {
    if (user) await loadProfileAndRoles(user.id);
  };

  const switchSociety = async (id: string) => {
    if (!user) return;
    await supabase.from("profiles").update({ active_society_id: id }).eq("id", user.id);
    await refresh();
  };

  return (
    <AuthContext.Provider value={{ 
      user, session, profile, roles, permissions, primaryRole, loading, 
      signOut, refresh, societies, activeSocietyId: profile?.active_society_id || profile?.society_id || null, switchSociety 
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
};
