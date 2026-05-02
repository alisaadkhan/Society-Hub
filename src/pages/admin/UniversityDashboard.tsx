import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { GraduationCap } from "lucide-react";

interface University { id: string; name: string; }
interface Society { id: string; name: string; status: string; university_id: string; }

export default function UniversityDashboard() {
  const [unis, setUnis] = useState<University[]>([]);
  const [selected, setSelected] = useState<string>("");
  const [societies, setSocieties] = useState<Society[]>([]);
  const [stats, setStats] = useState<{ total: number; events: number; budget: number; members: number } | null>(null);

  useEffect(() => {
    supabase.from("universities").select("*").order("name").then(({ data }) => {
      setUnis(data ?? []);
      if (data && data.length > 0 && !selected) setSelected(data[0].id);
    });
  }, []);

  useEffect(() => {
    if (!selected) return;
    (async () => {
      const { data: socs } = await supabase.from("societies").select("*").eq("university_id", selected);
      setSocieties(socs ?? []);
      const ids = (socs ?? []).map((s) => s.id);
      if (ids.length === 0) { setStats({ total: 0, events: 0, budget: 0, members: 0 }); return; }
      const [{ count: events }, { data: budgets }, { count: members }] = await Promise.all([
        supabase.from("events").select("id", { count: "exact", head: true }).in("society_id", ids).eq("status", "APPROVED"),
        supabase.from("budgets").select("total_amount").in("society_id", ids).eq("status", "APPROVED"),
        supabase.from("profiles").select("id", { count: "exact", head: true }).in("society_id", ids),
      ]);
      const budget = (budgets ?? []).reduce((s, b: any) => s + Number(b.total_amount || 0), 0);
      setStats({ total: socs?.length ?? 0, events: events ?? 0, budget, members: members ?? 0 });
    })();
  }, [selected]);

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold flex items-center gap-2">
            <GraduationCap className="h-7 w-7 text-primary" /> University dashboard
          </h1>
          <p className="text-muted-foreground mt-1">Per-university rollups across all societies.</p>
        </div>
        <Select value={selected} onValueChange={setSelected}>
          <SelectTrigger className="w-64"><SelectValue placeholder="Select university" /></SelectTrigger>
          <SelectContent>
            {unis.map((u) => <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {stats && (
        <div className="grid md:grid-cols-4 gap-4">
          {[
            { label: "Societies", value: stats.total },
            { label: "Approved events", value: stats.events },
            { label: "Members", value: stats.members },
            { label: "Approved budget (PKR)", value: stats.budget.toLocaleString() },
          ].map((s) => (
            <Card key={s.label} className="p-5">
              <div className="text-xs uppercase tracking-wide text-muted-foreground">{s.label}</div>
              <div className="font-display text-3xl font-bold mt-2 tabular-nums">{s.value}</div>
            </Card>
          ))}
        </div>
      )}

      <Card className="divide-y divide-border">
        <div className="px-4 py-2 text-xs uppercase tracking-wide text-muted-foreground">Societies</div>
        {societies.map((s) => (
          <div key={s.id} className="flex items-center justify-between px-4 py-3">
            <div className="text-sm font-medium">{s.name}</div>
            <Badge variant="outline">{s.status}</Badge>
          </div>
        ))}
        {societies.length === 0 && <div className="text-sm text-muted-foreground text-center py-8">No societies in this university</div>}
      </Card>
    </div>
  );
}
