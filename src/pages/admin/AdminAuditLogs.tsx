import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { format } from "date-fns";
import { ScrollText, RotateCcw, Download } from "lucide-react";
import { toast } from "sonner";

const FILTERS = [
  { id: "ALL", label: "All" },
  { id: "BUDGET", label: "Budgets" },
  { id: "EVENT", label: "Events" },
  { id: "ROLE", label: "Roles" },
  { id: "AUTH", label: "Auth" },
] as const;

type FilterId = typeof FILTERS[number]["id"];

const badgeTone: Record<string, string> = {
  BUDGET: "bg-status-pending/15 text-status-pending border-status-pending/30",
  EVENT: "bg-primary/15 text-primary border-primary/30",
  ROLE: "bg-role-president/15 text-role-president border-role-president/30",
  AUTH: "bg-muted text-muted-foreground border-border",
};

export default function AdminAuditLogs() {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<FilterId>("ALL");
  const [actor, setActor] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [text, setText] = useState("");

  const load = async () => {
    setLoading(true);
    let q = supabase.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(500);
    if (filter !== "ALL") q = q.eq("category", filter);
    if (actor.trim()) q = q.ilike("user_email", `%${actor.trim()}%`);
    if (from) q = q.gte("created_at", new Date(from).toISOString());
    if (to) q = q.lte("created_at", new Date(to + "T23:59:59").toISOString());
    if (text.trim()) q = q.ilike("action", `%${text.trim()}%`);
    const { data } = await q;
    setRows(data ?? []);
    setLoading(false);
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [filter]);

  const reset = () => { setActor(""); setFrom(""); setTo(""); setText(""); setFilter("ALL"); };

  const exportCsv = async (dataset: "audit_logs" | "reputation") => {
    const body: any = { dataset };
    if (dataset === "audit_logs") {
      if (filter !== "ALL") body.category = filter;
      if (actor.trim()) body.actor = actor.trim();
      if (text.trim()) body.action_contains = text.trim();
      if (from) body.from = new Date(from).toISOString();
      if (to) body.to = new Date(to + "T23:59:59").toISOString();
    }
    const { data, error } = await supabase.functions.invoke("export-csv", { body });
    if (error) { toast.error(error.message); return; }
    const blob = data instanceof Blob ? data : new Blob([typeof data === "string" ? data : ""], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `${dataset}-${Date.now()}.csv`;
    a.click(); URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold flex items-center gap-2">
            <ScrollText className="h-7 w-7" /> Audit Logs
          </h1>
          <p className="text-muted-foreground mt-1">Approval activity for budgets, events, and role changes.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => exportCsv("audit_logs")}>
            <Download className="h-4 w-4 mr-2" /> Export audit CSV
          </Button>
          <Button variant="outline" onClick={() => exportCsv("reputation")}>
            <Download className="h-4 w-4 mr-2" /> Export reputation CSV
          </Button>
        </div>
      </div>

      <Card className="p-4 grid gap-3 md:grid-cols-5">
        <div>
          <Label className="text-xs">Actor email</Label>
          <Input value={actor} onChange={(e) => setActor(e.target.value)} placeholder="name@univ.edu" />
        </div>
        <div>
          <Label className="text-xs">Action contains</Label>
          <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="DECISION" />
        </div>
        <div>
          <Label className="text-xs">From</Label>
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div>
          <Label className="text-xs">To</Label>
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <div className="flex items-end gap-2">
          <Button onClick={load} className="flex-1">Apply</Button>
          <Button variant="outline" onClick={() => { reset(); setTimeout(load, 0); }}><RotateCcw className="h-4 w-4" /></Button>
        </div>
      </Card>

      <Tabs value={filter} onValueChange={(v) => setFilter(v as FilterId)}>
        <TabsList>
          {FILTERS.map((f) => <TabsTrigger key={f.id} value={f.id}>{f.label}</TabsTrigger>)}
        </TabsList>
      </Tabs>

      <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-44">Time</TableHead>
              <TableHead>Actor</TableHead>
              <TableHead>Action</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Details</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-8">Loading…</TableCell></TableRow>}
            {!loading && rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell className="text-sm whitespace-nowrap">{format(new Date(r.created_at), "PPp")}</TableCell>
                <TableCell className="text-sm">{r.user_email ?? "—"}</TableCell>
                <TableCell><span className="text-xs px-2 py-0.5 rounded bg-muted font-mono">{r.action}</span></TableCell>
                <TableCell>
                  <Badge variant="outline" className={badgeTone[r.category ?? ""] ?? ""}>
                    {r.category ?? "OTHER"}
                  </Badge>
                </TableCell>
                <TableCell className="text-xs text-muted-foreground font-mono max-w-sm truncate">
                  {r.metadata ? JSON.stringify(r.metadata) : "—"}
                </TableCell>
              </TableRow>
            ))}
            {!loading && rows.length === 0 && (
              <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-8">No matching log entries</TableCell></TableRow>
            )}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
