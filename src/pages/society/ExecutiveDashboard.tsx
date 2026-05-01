import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PKRAmount } from "@/components/PKRAmount";
import { StatusBadge } from "@/components/StatusBadge";
import { Wallet, GitPullRequest, Users, Calendar, CheckCircle2, XCircle } from "lucide-react";
import AttendanceHeatmap from "@/components/AttendanceHeatmap";
import { Link } from "react-router-dom";
import { format } from "date-fns";
import { toast } from "sonner";

export default function ExecutiveDashboard() {
  const { profile } = useAuth();
  const [stats, setStats] = useState({ members: 0, pending: 0, budgets: 0 });
  const [recentBudgets, setRecentBudgets] = useState<any[]>([]);
  const [pendingEvents, setPendingEvents] = useState<any[]>([]);
  const [society, setSociety] = useState<any>(null);

  const load = async () => {
    if (!profile?.society_id) return;
    const sid = profile.society_id;
    const [m, p, b, soc, rb, pe] = await Promise.all([
      supabase.from("profiles").select("*", { count: "exact", head: true }).eq("society_id", sid),
      supabase.from("join_requests").select("*", { count: "exact", head: true }).eq("society_id", sid).eq("status","PENDING"),
      supabase.from("budgets").select("*", { count: "exact", head: true }).eq("society_id", sid),
      supabase.from("societies").select("*").eq("id", sid).maybeSingle(),
      supabase.from("budgets").select("*").eq("society_id", sid).order("updated_at", { ascending: false }).limit(5),
      supabase.from("events").select("*").eq("society_id", sid).eq("status","PROPOSED").order("event_date"),
    ]);
    setStats({ members: m.count ?? 0, pending: p.count ?? 0, budgets: b.count ?? 0 });
    setSociety(soc.data);
    setRecentBudgets(rb.data ?? []);
    setPendingEvents(pe.data ?? []);
  };
  useEffect(() => {
    load();
    if (!profile?.society_id) return;
    const ch = supabase.channel(`exec-rt-${profile.society_id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "budgets", filter: `society_id=eq.${profile.society_id}` }, load)
      .on("postgres_changes", { event: "*", schema: "public", table: "events", filter: `society_id=eq.${profile.society_id}` }, load)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [profile?.society_id]);

  const decideEvent = async (id: string, decision: "APPROVED" | "CANCELLED") => {
    const { error } = await supabase.functions.invoke("decide-event", { body: { event_id: id, decision } });
    if (error) return toast.error(error.message);
    toast.success(decision === "APPROVED" ? "Event approved" : "Event rejected");
    load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold">{society?.name ?? "Executive"}</h1>
        <p className="text-muted-foreground mt-1">Lead the society's day-to-day operations.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="surface-card p-5">
          <div className="flex items-center justify-between mb-3 text-sm text-muted-foreground">Members<Users className="h-4 w-4" /></div>
          <div className="font-display text-3xl font-bold">{stats.members}</div>
        </Card>
        <Card className="surface-card p-5">
          <div className="flex items-center justify-between mb-3 text-sm text-muted-foreground">Pending Requests<GitPullRequest className="h-4 w-4 text-status-pending" /></div>
          <Link to="/society/requests" className="font-display text-3xl font-bold hover:text-primary">{stats.pending}</Link>
        </Card>
        <Card className="surface-card p-5">
          <div className="flex items-center justify-between mb-3 text-sm text-muted-foreground">Budgets<Wallet className="h-4 w-4 text-accent" /></div>
          <Link to="/society/budgets" className="font-display text-3xl font-bold hover:text-primary">{stats.budgets}</Link>
        </Card>
      </div>

      <Card className="surface-card p-5">
        <div className="font-semibold mb-3 flex items-center gap-2"><Calendar className="h-4 w-4 text-status-review" />Pending event proposals</div>
        <div className="space-y-2">
          {pendingEvents.map((e) => (
            <div key={e.id} className="flex items-center justify-between rounded-lg p-3 hover:bg-muted/40 gap-4 flex-wrap">
              <div className="min-w-0">
                <Link to={`/society/events/${e.id}`} className="font-medium hover:text-primary">{e.name}</Link>
                <div className="text-xs text-muted-foreground">{format(new Date(e.event_date), "PP p")} · {e.location ?? "—"}</div>
              </div>
              <div className="flex items-center gap-2">
                <PKRAmount value={e.budget_allocated} />
                <Button size="sm" onClick={() => decideEvent(e.id, "APPROVED")}><CheckCircle2 className="h-4 w-4 mr-1" />Approve</Button>
                <Button size="sm" variant="destructive" onClick={() => decideEvent(e.id, "CANCELLED")}><XCircle className="h-4 w-4 mr-1" />Reject</Button>
              </div>
            </div>
          ))}
          {pendingEvents.length === 0 && <div className="text-sm text-muted-foreground py-3 text-center">No pending events</div>}
        </div>
      </Card>

      <AttendanceHeatmap />

      <Card className="surface-card p-5">
        <div className="font-semibold mb-3">Recent budgets</div>
        <div className="space-y-2">
          {recentBudgets.map((b) => (
            <Link to={`/society/budgets/${b.id}`} key={b.id}
              className="flex items-center justify-between rounded-lg p-3 hover:bg-muted/50 transition-colors">
              <div>
                <div className="font-medium">{b.name}</div>
                <div className="text-xs text-muted-foreground">v{b.version}</div>
              </div>
              <div className="flex items-center gap-3">
                <PKRAmount value={b.total_amount} />
                <StatusBadge status={b.status} />
              </div>
            </Link>
          ))}
          {recentBudgets.length === 0 && <div className="text-sm text-muted-foreground py-4 text-center">No budgets yet</div>}
        </div>
      </Card>
    </div>
  );
}
