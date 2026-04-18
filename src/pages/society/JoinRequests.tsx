import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatusBadge } from "@/components/StatusBadge";
import { toast } from "sonner";

export default function JoinRequests() {
  const { profile, user } = useAuth();
  const [rows, setRows] = useState<any[]>([]);

  const load = async () => {
    if (!profile?.society_id) return;
    const { data } = await supabase.from("join_requests")
      .select("*, profiles:user_id(name,email)")
      .eq("society_id", profile.society_id)
      .order("created_at", { ascending: false });
    setRows(data ?? []);
  };
  useEffect(() => { load(); }, [profile?.society_id]);

  const decide = async (req: any, status: "APPROVED" | "REJECTED") => {
    const { error } = await supabase.from("join_requests").update({
      status, processed_by_id: user!.id, processed_at: new Date().toISOString(),
    }).eq("id", req.id);
    if (error) return toast.error(error.message);

    if (status === "APPROVED") {
      // Set society on profile
      const { error: e1 } = await supabase.from("profiles").update({ society_id: profile!.society_id }).eq("id", req.user_id);
      if (e1) toast.error(e1.message);
      // Add desired role (block escalation)
      const safeRole = ["SUPER_ADMIN","PRESIDENT","VP"].includes(req.desired_role) ? "MEMBER" : req.desired_role;
      await supabase.from("user_roles").insert({ user_id: req.user_id, role: safeRole, society_id: profile!.society_id });
    }
    toast.success(`Request ${status.toLowerCase()}`);
    load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold">Join Requests</h1>
        <p className="text-muted-foreground mt-1">Approve or reject incoming applications.</p>
      </div>
      <Card className="surface-card overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Applicant</TableHead><TableHead>Desired role</TableHead>
              <TableHead>Status</TableHead><TableHead className="text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell>
                  <div className="font-medium">{r.profiles?.name ?? "—"}</div>
                  <div className="text-xs text-muted-foreground">{r.profiles?.email}</div>
                </TableCell>
                <TableCell>{r.desired_role.replace("_"," ")}</TableCell>
                <TableCell><StatusBadge status={r.status} /></TableCell>
                <TableCell className="text-right space-x-2">
                  {r.status === "PENDING" && (
                    <>
                      <Button size="sm" onClick={() => decide(r, "APPROVED")}>Approve</Button>
                      <Button size="sm" variant="destructive" onClick={() => decide(r, "REJECTED")}>Reject</Button>
                    </>
                  )}
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground py-8">No requests</TableCell></TableRow>}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
