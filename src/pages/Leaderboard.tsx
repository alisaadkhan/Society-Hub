import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Trophy, Activity } from "lucide-react";

interface Row {
  user_id: string;
  name: string | null;
  society_id: string | null;
  score: number;
  attendance_count: number;
  tasks_done: number;
  events_organized: number;
  budgets_approved: number;
}

export default function Leaderboard() {
  const { user, roles } = useAuth();
  const [rows, setRows] = useState<Row[]>([]);
  const [pulse, setPulse] = useState(false);

  const isSuper = roles.includes("SUPER_ADMIN");

  const load = async () => {
    let query = supabase.from("reputation_scores" as any)
      .select("*").order("score", { ascending: false }).limit(50);
    const { data } = await query;
    setRows((data as any) ?? []);
  };

  useEffect(() => {
    load();
    // Realtime: any change to source tables triggers a refresh.
    const ch = supabase
      .channel("reputation-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "event_attendance" }, () => { setPulse(true); load(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "tasks" }, () => { setPulse(true); load(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "events" }, () => { setPulse(true); load(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "budgets" }, () => { setPulse(true); load(); })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [user?.id, isSuper]);

  useEffect(() => {
    if (!pulse) return;
    const t = setTimeout(() => setPulse(false), 1000);
    return () => clearTimeout(t);
  }, [pulse]);

  const medal = (rank: number) => rank === 0 ? "🥇" : rank === 1 ? "🥈" : rank === 2 ? "🥉" : `#${rank + 1}`;

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="font-display text-3xl font-bold flex items-center gap-2">
            <Trophy className="h-7 w-7 text-primary" /> Reputation Leaderboard
          </h1>
          <p className="text-muted-foreground mt-1">Live ranking based on attendance, tasks, events, and approved budgets.</p>
        </div>
        <Badge variant="outline" className={`gap-1.5 ${pulse ? "border-primary text-primary" : ""}`}>
          <Activity className={`h-3.5 w-3.5 ${pulse ? "animate-pulse" : ""}`} /> Live
        </Badge>
      </div>

      <Card className="divide-y divide-border">
        {rows.length === 0 && (
          <div className="text-sm text-muted-foreground text-center py-12">No reputation data yet</div>
        )}
        {rows.map((r, i) => (
          <div key={r.user_id} className="flex items-center gap-4 px-4 py-3 hover:bg-muted/40">
            <div className="w-10 text-center text-lg font-display font-semibold">{medal(i)}</div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium truncate">{r.name ?? "Member"}</div>
              <div className="text-xs text-muted-foreground mt-0.5 flex flex-wrap gap-x-3">
                <span>Attended {r.attendance_count}</span>
                <span>Tasks {r.tasks_done}</span>
                <span>Events {r.events_organized}</span>
                <span>Budgets {r.budgets_approved}</span>
              </div>
            </div>
            <div className="text-right">
              <div className="font-display text-2xl font-bold text-primary tabular-nums">{r.score}</div>
              <div className="text-[10px] uppercase tracking-wide text-muted-foreground">points</div>
            </div>
          </div>
        ))}
      </Card>
    </div>
  );
}
