import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { RoleBadge } from "@/components/RoleBadge";
import { Building2 } from "lucide-react";

export default function MemberDashboard() {
  const { profile, primaryRole, roles } = useAuth();
  const [society, setSociety] = useState<any>(null);

  useEffect(() => {
    if (profile?.society_id) {
      supabase.from("societies").select("*, universities(name)").eq("id", profile.society_id).maybeSingle()
        .then(({ data }) => setSociety(data));
    }
  }, [profile?.society_id]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold">Welcome, {profile?.name ?? "Member"}</h1>
        <p className="text-muted-foreground mt-1">Your society membership at a glance.</p>
      </div>

      <Card className="surface-card p-6">
        {society ? (
          <div className="flex items-start gap-4">
            <div className="h-14 w-14 rounded-xl bg-gradient-primary flex items-center justify-center">
              <Building2 className="h-7 w-7 text-primary-foreground" />
            </div>
            <div className="flex-1">
              <div className="font-display text-xl font-semibold">{society.name}</div>
              <div className="text-sm text-muted-foreground">{society.universities?.name}</div>
              {society.description && <div className="text-sm mt-2">{society.description}</div>}
              <div className="flex flex-wrap gap-1.5 mt-3">
                {roles.map((r) => <RoleBadge key={r} role={r} />)}
              </div>
            </div>
          </div>
        ) : (
          <div className="text-muted-foreground">You're not a member of a society yet.</div>
        )}
      </Card>
    </div>
  );
}
