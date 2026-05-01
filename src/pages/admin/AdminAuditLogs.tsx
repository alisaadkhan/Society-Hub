import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { format } from "date-fns";
import { ScrollText } from "lucide-react";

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
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<FilterId>("ALL");

  useEffect(() => {
    let query = supabase.from("audit_logs")
      .select("*").order("created_at", { ascending: false }).limit(500);
    if (filter !== "ALL") query = query.eq("category", filter);
    query.then(({ data }) => setRows(data ?? []));
  }, [filter]);

  const filtered = rows.filter((r) => {
    const s = q.toLowerCase();
    if (!s) return true;
    return [r.user_email, r.action, r.category, JSON.stringify(r.metadata ?? {})]
      .filter(Boolean).some((v: string) => v.toLowerCase().includes(s));
  });

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold flex items-center gap-2">
            <ScrollText className="h-7 w-7" /> Audit Logs
          </h1>
          <p className="text-muted-foreground mt-1">Approval activity for budgets, events, and role changes.</p>
        </div>
        <Input placeholder="Search action, email, metadata…" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-xs" />
      </div>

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
            {filtered.map((r) => (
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
            {filtered.length === 0 && (
              <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-8">No matching log entries</TableCell></TableRow>
            )}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
