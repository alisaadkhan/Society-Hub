import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip } from "recharts";
import { TrendingUp } from "lucide-react";

interface Row {
  society_id: string;
  university_id: string;
  display_name: string;
  is_self: boolean;
  events_approved: number;
  total_attendance: number;
  member_count: number;
  approved_budget: number;
}

export default function Benchmarks() {
  const { profile } = useAuth();
  const [rows, setRows] = useState<Row[]>([]);

  useEffect(() => {
    supabase.from("society_benchmarks" as any).select("*")
      .order("events_approved", { ascending: false }).limit(50)
      .then(({ data }) => setRows((data as any) ?? []));
  }, [profile?.society_id]);

  const chart = rows.slice(0, 10).map((r) => ({
    name: r.display_name.length > 14 ? r.display_name.slice(0, 12) + "…" : r.display_name,
    Events: r.events_approved,
    Attendance: r.total_attendance,
    self: r.is_self,
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold flex items-center gap-2">
          <TrendingUp className="h-7 w-7 text-primary" /> Cross-society benchmarks
        </h1>
        <p className="text-muted-foreground mt-1">
          Anonymized view of how societies compare. Only your own society is named — others are listed by code.
        </p>
      </div>

      <Card className="p-5">
        <div className="text-sm font-semibold mb-3">Top 10 by events approved</div>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chart}>
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="Events" fill="hsl(var(--primary))" />
              <Bar dataKey="Attendance" fill="hsl(var(--muted-foreground))" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card className="divide-y divide-border">
        <div className="grid grid-cols-6 gap-2 px-4 py-2 text-xs uppercase tracking-wide text-muted-foreground">
          <div className="col-span-2">Society</div>
          <div className="text-right">Events</div>
          <div className="text-right">Attendance</div>
          <div className="text-right">Members</div>
          <div className="text-right">Approved budget</div>
        </div>
        {rows.map((r) => (
          <div key={r.society_id}
               className={`grid grid-cols-6 gap-2 px-4 py-3 items-center text-sm ${r.is_self ? "bg-primary/5" : ""}`}>
            <div className="col-span-2 flex items-center gap-2 font-medium">
              {r.display_name}
              {r.is_self && <Badge>You</Badge>}
            </div>
            <div className="text-right tabular-nums">{r.events_approved}</div>
            <div className="text-right tabular-nums">{r.total_attendance}</div>
            <div className="text-right tabular-nums">{r.member_count}</div>
            <div className="text-right tabular-nums">{Number(r.approved_budget).toLocaleString()}</div>
          </div>
        ))}
        {rows.length === 0 && <div className="text-sm text-muted-foreground text-center py-8">No data yet</div>}
      </Card>
    </div>
  );
}
