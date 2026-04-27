import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatusBadge } from "@/components/StatusBadge";
import { CreateSocietyDialog } from "./CreateSocietyDialog";
import { toast } from "sonner";

interface Society {
  id: string; name: string; description: string | null; status: string;
  university_id: string; universities?: { name: string };
}

export default function SocietyRegistry() {
  const [rows, setRows] = useState<Society[]>([]);
  const load = async () => {
    const { data } = await supabase.from("societies")
      .select("id,name,description,status,university_id,universities(name)")
      .order("created_at", { ascending: false });
    setRows((data as any) ?? []);
  };
  useEffect(() => { load(); }, []);

  const update = async (id: string, status: string) => {
    const { error } = await supabase.from("societies").update({ status: status as any }).eq("id", id);
    if (error) return toast.error(error.message);
    toast.success(`Society ${status.toLowerCase().replace("_"," ")}`);
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold">Society Registry</h1>
          <p className="text-muted-foreground mt-1">Create, approve, suspend, or reactivate registered societies.</p>
        </div>
        <CreateSocietyDialog onCreated={load} />
      </div>
      <Card className="surface-card overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Society</TableHead>
              <TableHead>University</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((s) => (
              <TableRow key={s.id}>
                <TableCell>
                  <div className="font-medium">{s.name}</div>
                  <div className="text-xs text-muted-foreground">{s.description}</div>
                </TableCell>
                <TableCell>{s.universities?.name ?? "—"}</TableCell>
                <TableCell><StatusBadge status={s.status} /></TableCell>
                <TableCell className="text-right space-x-2">
                  {s.status === "PENDING_APPROVAL" && (
                    <>
                      <Button size="sm" onClick={() => update(s.id, "ACTIVE")}>Approve</Button>
                      <Button size="sm" variant="destructive" onClick={() => update(s.id, "SUSPENDED")}>Reject</Button>
                    </>
                  )}
                  {s.status === "ACTIVE" && (
                    <Button size="sm" variant="outline" onClick={() => update(s.id, "SUSPENDED")}>Suspend</Button>
                  )}
                  {s.status === "SUSPENDED" && (
                    <Button size="sm" onClick={() => update(s.id, "ACTIVE")}>Reactivate</Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && (
              <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground py-8">No societies yet</TableCell></TableRow>
            )}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
