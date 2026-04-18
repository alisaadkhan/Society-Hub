import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { format } from "date-fns";
import { Globe2 } from "lucide-react";

export default function SecurityLogs() {
  const [rows, setRows] = useState<any[]>([]);
  const [q, setQ] = useState("");

  useEffect(() => {
    supabase.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(200)
      .then(({ data }) => setRows(data ?? []));
  }, []);

  const filtered = rows.filter((r) => {
    const s = q.toLowerCase();
    return !s || [r.user_email, r.ip_address, r.location_city, r.location_country, r.action]
      .filter(Boolean).some((v: string) => v.toLowerCase().includes(s));
  });

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold">Security & Location Logs</h1>
          <p className="text-muted-foreground mt-1">Login events with IP geolocation across all tenants.</p>
        </div>
        <Input placeholder="Search email, IP, city…" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-xs" />
      </div>
      <Card className="surface-card overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Time</TableHead>
              <TableHead>User</TableHead>
              <TableHead>Action</TableHead>
              <TableHead>IP</TableHead>
              <TableHead>Location</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((r) => (
              <TableRow key={r.id}>
                <TableCell className="text-sm">{format(new Date(r.created_at), "PPp")}</TableCell>
                <TableCell className="text-sm">{r.user_email ?? "—"}</TableCell>
                <TableCell><span className="text-xs px-2 py-0.5 rounded bg-muted">{r.action}</span></TableCell>
                <TableCell className="text-sm font-mono">{r.ip_address ?? "—"}</TableCell>
                <TableCell className="text-sm">
                  {r.location_city || r.location_country ? (
                    <span className="inline-flex items-center gap-1.5">
                      <Globe2 className="h-3.5 w-3.5 text-primary" />
                      {[r.location_city, r.location_country].filter(Boolean).join(", ")}
                    </span>
                  ) : "—"}
                </TableCell>
              </TableRow>
            ))}
            {filtered.length === 0 && (
              <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-8">No logs yet</TableCell></TableRow>
            )}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
