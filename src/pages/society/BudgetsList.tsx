import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PKRAmount } from "@/components/PKRAmount";
import { StatusBadge } from "@/components/StatusBadge";
import { toast } from "sonner";
import { Plus } from "lucide-react";

export default function BudgetsList() {
  const { profile, roles } = useAuth();
  const [rows, setRows] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const isAccountant = roles.includes("ACCOUNTANT");

  const load = async () => {
    if (!profile?.society_id) return;
    const { data } = await supabase.from("budgets").select("*").eq("society_id", profile.society_id).order("updated_at", { ascending: false });
    setRows(data ?? []);
  };
  useEffect(() => { load(); }, [profile?.society_id]);

  const create = async () => {
    if (!profile?.society_id || !name.trim()) return;
    const { data, error } = await supabase.from("budgets").insert({
      society_id: profile.society_id, name, status: "DRAFT", total_amount: 0, created_by: profile.id,
    }).select().single();
    if (error) return toast.error(error.message);
    toast.success("Budget created");
    setOpen(false); setName("");
    window.location.href = `/society/budgets/${data.id}`;
  };

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold">Budgets</h1>
          <p className="text-muted-foreground mt-1">Create, negotiate, and submit society budgets.</p>
        </div>
        {isAccountant && (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild><Button><Plus className="h-4 w-4 mr-2" />New budget</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Create budget</DialogTitle></DialogHeader>
              <div>
                <Label>Name</Label>
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Spring Semester 2025" />
              </div>
              <DialogFooter><Button onClick={create}>Create</Button></DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </div>
      <Card className="surface-card overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead><TableHead>Version</TableHead><TableHead>Total</TableHead>
              <TableHead>Status</TableHead><TableHead className="text-right">Open</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((b) => (
              <TableRow key={b.id}>
                <TableCell className="font-medium">{b.name}</TableCell>
                <TableCell>v{b.version}</TableCell>
                <TableCell><PKRAmount value={b.total_amount} /></TableCell>
                <TableCell><StatusBadge status={b.status} /></TableCell>
                <TableCell className="text-right">
                  <Link to={`/society/budgets/${b.id}`}><Button size="sm" variant="outline">Open</Button></Link>
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-8">No budgets yet</TableCell></TableRow>}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
