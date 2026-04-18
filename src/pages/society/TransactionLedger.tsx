import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { PKRAmount } from "@/components/PKRAmount";
import { toast } from "sonner";
import { Plus, Trash2, Download } from "lucide-react";
import { currentFiscalYear } from "@/lib/format";
import { format } from "date-fns";
import * as XLSX from "xlsx";

interface Tx { id: string; amount: number; type: "DEBIT" | "CREDIT"; description: string; fiscal_year: string; occurred_at: string; }

export default function TransactionLedger() {
  const { profile } = useAuth();
  const [rows, setRows] = useState<Tx[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ amount: "", type: "DEBIT", description: "", fiscal_year: currentFiscalYear() });

  const load = async () => {
    if (!profile?.society_id) return;
    const { data } = await supabase.from("transactions").select("*").eq("society_id", profile.society_id).order("occurred_at", { ascending: false });
    setRows((data as any) ?? []);
  };
  useEffect(() => { load(); }, [profile?.society_id]);

  const save = async () => {
    if (!profile?.society_id) return;
    const amt = Number(form.amount);
    if (!isFinite(amt) || amt <= 0) return toast.error("Enter a valid amount");
    const { error } = await supabase.from("transactions").insert({
      society_id: profile.society_id,
      amount: amt, type: form.type as any, description: form.description, fiscal_year: form.fiscal_year,
      created_by: profile.id,
    });
    if (error) return toast.error(error.message);
    toast.success("Transaction recorded");
    setOpen(false);
    setForm({ amount: "", type: "DEBIT", description: "", fiscal_year: currentFiscalYear() });
    load();
  };

  const del = async (id: string) => {
    await supabase.from("transactions").delete().eq("id", id);
    load();
  };

  const balance = rows.reduce((s, t) => s + (t.type === "CREDIT" ? Number(t.amount) : -Number(t.amount)), 0);

  const exportXLSX = () => {
    const aoa = [
      ["Date","Description","Type","Amount (PKR)","Fiscal Year"],
      ...rows.map((t) => [format(new Date(t.occurred_at), "yyyy-MM-dd"), t.description, t.type, Number(t.amount), t.fiscal_year]),
      [],
      ["", "Net Balance", "", balance, ""],
    ];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Ledger");
    XLSX.writeFile(wb, `ledger-${profile?.society_id}-${Date.now()}.xlsx`);
    toast.success("Ledger exported");
  };

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold">Transaction Ledger</h1>
          <p className="text-muted-foreground mt-1">All society debits and credits in PKR.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={exportXLSX}><Download className="h-4 w-4 mr-2" />Export XLSX</Button>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild><Button><Plus className="h-4 w-4 mr-2" />New entry</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>New transaction</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <div><Label>Description</Label><Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label>Type</Label>
                    <Select value={form.type} onValueChange={(v) => setForm({ ...form, type: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="DEBIT">Debit (expense)</SelectItem>
                        <SelectItem value="CREDIT">Credit (income)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div><Label>Amount (PKR)</Label><Input type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></div>
                </div>
                <div><Label>Fiscal year</Label><Input value={form.fiscal_year} onChange={(e) => setForm({ ...form, fiscal_year: e.target.value })} /></div>
              </div>
              <DialogFooter><Button onClick={save}>Save</Button></DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <Card className="surface-card p-5 flex items-center justify-between">
        <div className="text-sm text-muted-foreground">Net balance</div>
        <PKRAmount value={balance} emphasis className={`text-2xl ${balance >= 0 ? "text-status-active" : "text-destructive"}`} />
      </Card>

      <Card className="surface-card overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead><TableHead>Description</TableHead><TableHead>Type</TableHead>
              <TableHead className="text-right">Amount</TableHead><TableHead>FY</TableHead><TableHead></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((t) => (
              <TableRow key={t.id}>
                <TableCell className="text-sm">{format(new Date(t.occurred_at), "PP")}</TableCell>
                <TableCell>{t.description}</TableCell>
                <TableCell>
                  <span className={`text-xs px-2 py-0.5 rounded-full border ${t.type === "CREDIT" ? "bg-status-active/15 text-status-active border-status-active/40" : "bg-destructive/15 text-destructive border-destructive/40"}`}>
                    {t.type}
                  </span>
                </TableCell>
                <TableCell className="text-right"><PKRAmount value={t.amount} emphasis /></TableCell>
                <TableCell className="text-muted-foreground text-sm">{t.fiscal_year}</TableCell>
                <TableCell className="text-right">
                  <Button size="sm" variant="ghost" className="text-destructive" onClick={() => del(t.id)}><Trash2 className="h-4 w-4" /></Button>
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-8">No transactions yet</TableCell></TableRow>}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
