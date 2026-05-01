import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { PKRAmount } from "@/components/PKRAmount";
import { StatusBadge } from "@/components/StatusBadge";
import { toast } from "sonner";

export default function AdminBudgets() {
  const [rows, setRows] = useState<any[]>([]);
  const [selected, setSelected] = useState<any>(null);
  const [items, setItems] = useState<any[]>([]);
  const [remarks, setRemarks] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const { data } = await supabase.from("budgets")
      .select("*, societies(name)")
      .in("status", ["PENDING_ADMIN","APPROVED","REJECTED"])
      .order("updated_at", { ascending: false });
    setRows(data ?? []);
  };
  useEffect(() => {
    load();
    const ch = supabase.channel("admin-budgets-rt")
      .on("postgres_changes", { event: "*", schema: "public", table: "budgets" }, load)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, []);

  const open = async (b: any) => {
    setSelected(b);
    setRemarks(b.admin_remarks ?? "");
    const { data } = await supabase.from("budget_line_items").select("*").eq("budget_id", b.id).order("created_at");
    setItems(data ?? []);
  };

  const decide = async (decision: "APPROVED" | "REJECTED") => {
    if (!selected) return;
    setBusy(true);
    const { error } = await supabase.functions.invoke("approve-budget", {
      body: { budget_id: selected.id, decision, remarks },
    });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success(`Budget ${decision.toLowerCase()}`);
    setSelected(null);
    load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold">Budget Sanctions</h1>
        <p className="text-muted-foreground mt-1">Final approval queue for society budgets.</p>
      </div>
      <Card className="surface-card overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Budget</TableHead>
              <TableHead>Society</TableHead>
              <TableHead>Amount</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((b) => (
              <TableRow key={b.id}>
                <TableCell className="font-medium">{b.name} <span className="text-xs text-muted-foreground">v{b.version}</span></TableCell>
                <TableCell>{b.societies?.name}</TableCell>
                <TableCell><PKRAmount value={b.total_amount} emphasis /></TableCell>
                <TableCell><StatusBadge status={b.status} /></TableCell>
                <TableCell className="text-right">
                  <Button size="sm" variant="outline" onClick={() => open(b)}>Review</Button>
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && (
              <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-8">No budgets in queue</TableCell></TableRow>
            )}
          </TableBody>
        </Table>
      </Card>

      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{selected?.name} · {selected?.societies?.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 max-h-72 overflow-y-auto">
            <Table>
              <TableHeader>
                <TableRow><TableHead>Description</TableHead><TableHead>Category</TableHead><TableHead className="text-right">Amount</TableHead></TableRow>
              </TableHeader>
              <TableBody>
                {items.map((i) => (
                  <TableRow key={i.id}>
                    <TableCell>{i.description}</TableCell>
                    <TableCell className="text-muted-foreground">{i.category}</TableCell>
                    <TableCell className="text-right"><PKRAmount value={i.amount} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <div className="flex justify-between items-center pt-2 border-t border-border">
            <div className="text-sm text-muted-foreground">Total</div>
            <PKRAmount value={selected?.total_amount} emphasis className="text-lg" />
          </div>
          <Textarea placeholder="Remarks (optional)" value={remarks} onChange={(e) => setRemarks(e.target.value)} />
          {selected?.status === "PENDING_ADMIN" ? (
            <DialogFooter>
              <Button variant="destructive" disabled={busy} onClick={() => decide("REJECTED")}>Reject</Button>
              <Button disabled={busy} onClick={() => decide("APPROVED")}>Approve</Button>
            </DialogFooter>
          ) : (
            <div className="text-sm text-muted-foreground">Decision already recorded.</div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
