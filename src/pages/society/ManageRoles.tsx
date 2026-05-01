import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RoleBadge } from "@/components/RoleBadge";
import { toast } from "sonner";

const ASSIGNABLE = ["MEMBER","INTERN","SECRETARY","ACCOUNTANT","EVENT_MANAGER","MEDIA_HEAD"];

export default function ManageRoles() {
  const { profile } = useAuth();
  const [members, setMembers] = useState<any[]>([]);
  const [pickedRole, setPickedRole] = useState<Record<string,string>>({});

  const load = async () => {
    if (!profile?.society_id) return;
    const { data: profs } = await supabase.from("profiles").select("id,name,email").eq("society_id", profile.society_id);
    const ids = (profs ?? []).map((p) => p.id);
    if (ids.length === 0) { setMembers([]); return; }
    const { data: ur } = await supabase.from("user_roles").select("user_id,role").in("user_id", ids);
    const grouped = (profs ?? []).map((p) => ({
      ...p,
      roles: (ur ?? []).filter((r) => r.user_id === p.id).map((r) => r.role),
    }));
    setMembers(grouped);
  };
  useEffect(() => { load(); }, [profile?.society_id]);

  const assign = async (uid: string) => {
    const role = pickedRole[uid];
    if (!role) return;
    const { error } = await supabase.functions.invoke("assign-role", {
      body: { target_user_id: uid, role, action: "add" },
    });
    if (error) return toast.error(error.message);
    toast.success("Role assigned");
    load();
  };

  const remove = async (uid: string, role: string) => {
    if (role === "MEMBER") return toast.error("Cannot remove base Member role here");
    if (["SUPER_ADMIN","PRESIDENT","VP"].includes(role)) return toast.error("Reserved for admin");
    const { error } = await supabase.functions.invoke("assign-role", {
      body: { target_user_id: uid, role, action: "remove" },
    });
    if (error) return toast.error(error.message);
    load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold">Manage Roles</h1>
        <p className="text-muted-foreground mt-1">Promote members to operational roles. President &amp; VP are admin-only.</p>
      </div>
      <Card className="surface-card overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Member</TableHead><TableHead>Roles</TableHead><TableHead className="w-72">Assign</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {members.map((m) => (
              <TableRow key={m.id}>
                <TableCell>
                  <div className="font-medium">{m.name ?? "—"}</div>
                  <div className="text-xs text-muted-foreground">{m.email}</div>
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    {m.roles.map((r: any) => (
                      <button key={r} onClick={() => remove(m.id, r)} className="hover:opacity-70" title="Click to remove">
                        <RoleBadge role={r} />
                      </button>
                    ))}
                  </div>
                </TableCell>
                <TableCell>
                  <div className="flex gap-2">
                    <Select value={pickedRole[m.id] ?? ""} onValueChange={(v) => setPickedRole((s) => ({ ...s, [m.id]: v }))}>
                      <SelectTrigger><SelectValue placeholder="Pick role" /></SelectTrigger>
                      <SelectContent>
                        {ASSIGNABLE.map((r) => <SelectItem key={r} value={r}>{r.replace("_"," ")}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    <Button size="sm" onClick={() => assign(m.id)}>Add</Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {members.length === 0 && <TableRow><TableCell colSpan={3} className="text-center text-muted-foreground py-8">No members yet</TableCell></TableRow>}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
