import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { RoleBadge } from "@/components/RoleBadge";
import { StatusBadge } from "@/components/StatusBadge";
import { PKRAmount } from "@/components/PKRAmount";
import { Users, Calendar, Wallet, Megaphone, FileDown } from "lucide-react";
import { format } from "date-fns";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { toast } from "sonner";

interface MemberRow {
  id: string; name: string | null; email: string; avatar_url: string | null; created_at: string;
  roles: string[];
  events_attended: number;
  tasks_done: number;
  budgets_created: number;
  posts_published: number;
  recent_events: { name: string; event_date: string }[];
}

export default function SocietyReport() {
  const { profile } = useAuth();
  const [society, setSociety] = useState<any>(null);
  const [university, setUniversity] = useState<any>(null);
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [stats, setStats] = useState({ events: 0, budgetTotal: 0, posts: 0 });
  const [timeline, setTimeline] = useState<{ kind: string; label: string; date: string }[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!profile?.society_id) return;
    const sid = profile.society_id;
    (async () => {
      setLoading(true);
      const [{ data: soc }, { data: profs }, { data: roles }, { data: evts }, { data: atts }, { data: tasks }, { data: budgets }, { data: posts }] = await Promise.all([
        supabase.from("societies").select("*, universities(name)").eq("id", sid).maybeSingle(),
        supabase.from("profiles").select("id,name,email,avatar_url,created_at").eq("society_id", sid),
        supabase.from("user_roles").select("user_id,role").eq("society_id", sid),
        supabase.from("events").select("id,name,event_date,status,budget_allocated").eq("society_id", sid),
        supabase.from("event_attendance").select("user_id,event_id,scanned_at,events(name,event_date,society_id)").eq("events.society_id", sid),
        supabase.from("tasks").select("assignee_id,status").eq("society_id", sid),
        supabase.from("budgets").select("id,name,total_amount,status,created_by,created_at").eq("society_id", sid),
        supabase.from("content_posts").select("id,title,status,created_by,published_at,scheduled_for").eq("society_id", sid),
      ]);

      setSociety(soc);
      setUniversity((soc as any)?.universities ?? null);

      const profsArr = profs ?? [];
      const rolesByUser: Record<string, string[]> = {};
      (roles ?? []).forEach((r: any) => {
        rolesByUser[r.user_id] = [...(rolesByUser[r.user_id] ?? []), r.role];
      });
      // Also pull global roles (e.g. roles assigned without society_id)
      const globalRolesPromise = profsArr.length
        ? supabase.from("user_roles").select("user_id,role").in("user_id", profsArr.map((p) => p.id)).is("society_id", null)
        : Promise.resolve({ data: [] as any[] } as any);
      const { data: globalRoles } = await globalRolesPromise;
      (globalRoles ?? []).forEach((r: any) => {
        const set = new Set([...(rolesByUser[r.user_id] ?? []), r.role]);
        rolesByUser[r.user_id] = Array.from(set);
      });

      const attsArr = (atts ?? []).filter((a: any) => a.events);
      const enriched: MemberRow[] = profsArr.map((p) => {
        const userAtts = attsArr.filter((a: any) => a.user_id === p.id);
        const recent = userAtts
          .sort((a: any, b: any) => new Date(b.events.event_date).getTime() - new Date(a.events.event_date).getTime())
          .slice(0, 5)
          .map((a: any) => ({ name: a.events.name, event_date: a.events.event_date }));
        return {
          id: p.id, name: p.name, email: p.email, avatar_url: p.avatar_url, created_at: p.created_at,
          roles: rolesByUser[p.id] ?? ["MEMBER"],
          events_attended: userAtts.length,
          tasks_done: (tasks ?? []).filter((t: any) => t.assignee_id === p.id && t.status === "DONE").length,
          budgets_created: (budgets ?? []).filter((b: any) => b.created_by === p.id).length,
          posts_published: (posts ?? []).filter((c: any) => c.created_by === p.id && c.status === "PUBLISHED").length,
          recent_events: recent,
        };
      });

      enriched.sort((a, b) =>
        (b.events_attended + b.tasks_done + b.budgets_created + b.posts_published) -
        (a.events_attended + a.tasks_done + a.budgets_created + a.posts_published)
      );
      setMembers(enriched);

      const approvedBudgetTotal = (budgets ?? [])
        .filter((b: any) => b.status === "APPROVED")
        .reduce((s: number, b: any) => s + Number(b.total_amount), 0);
      setStats({
        events: (evts ?? []).filter((e: any) => e.status === "APPROVED" || e.status === "COMPLETED").length,
        budgetTotal: approvedBudgetTotal,
        posts: (posts ?? []).filter((p: any) => p.status === "PUBLISHED").length,
      });

      const tl = [
        ...(evts ?? []).map((e: any) => ({ kind: "Event", label: `${e.name} (${e.status})`, date: e.event_date })),
        ...(budgets ?? []).map((b: any) => ({ kind: "Budget", label: `${b.name} · ${b.status}`, date: b.created_at })),
        ...(posts ?? []).map((p: any) => ({ kind: "Post", label: `${p.title} · ${p.status}`, date: p.published_at ?? p.scheduled_for })),
      ].filter((x) => x.date)
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
        .slice(0, 12);
      setTimeline(tl);
      setLoading(false);
    })();
  }, [profile?.society_id]);

  const exportPDF = () => {
    if (!society) return;
    const doc = new jsPDF();
    doc.setFontSize(18); doc.text("Society Report", 14, 18);
    doc.setFontSize(11);
    doc.text(`Society: ${society.name}`, 14, 28);
    doc.text(`University: ${university?.name ?? "—"}`, 14, 34);
    doc.text(`Status: ${society.status}`, 14, 40);
    doc.text(`Generated: ${format(new Date(), "PPp")}`, 14, 46);

    autoTable(doc, {
      startY: 54,
      head: [["Member","Email","Roles","Events","Tasks","Budgets","Posts"]],
      body: members.map((m) => [
        m.name ?? "—", m.email, m.roles.join(", "),
        m.events_attended, m.tasks_done, m.budgets_created, m.posts_published,
      ]),
    });

    const filename = `society-report-${society.name.replace(/\s+/g,"_")}-${format(new Date(),"yyyyMMdd")}.pdf`;
    doc.save(filename);
    toast.success("Report exported");
  };

  if (loading) return <div className="text-muted-foreground">Loading report…</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold">{society?.name ?? "Society"} · Full Report</h1>
          <p className="text-muted-foreground mt-1">{university?.name ?? ""} · <StatusBadge status={society?.status ?? ""} /></p>
        </div>
        <Button onClick={exportPDF}><FileDown className="h-4 w-4 mr-2" />Export PDF</Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        <Card className="surface-card p-5">
          <div className="flex items-center justify-between mb-2 text-sm text-muted-foreground">Members<Users className="h-4 w-4" /></div>
          <div className="font-display text-3xl font-bold">{members.length}</div>
        </Card>
        <Card className="surface-card p-5">
          <div className="flex items-center justify-between mb-2 text-sm text-muted-foreground">Events Held<Calendar className="h-4 w-4" /></div>
          <div className="font-display text-3xl font-bold">{stats.events}</div>
        </Card>
        <Card className="surface-card p-5">
          <div className="flex items-center justify-between mb-2 text-sm text-muted-foreground">Approved Budget<Wallet className="h-4 w-4" /></div>
          <PKRAmount value={stats.budgetTotal} emphasis className="text-2xl" />
        </Card>
        <Card className="surface-card p-5">
          <div className="flex items-center justify-between mb-2 text-sm text-muted-foreground">Posts Published<Megaphone className="h-4 w-4" /></div>
          <div className="font-display text-3xl font-bold">{stats.posts}</div>
        </Card>
      </div>

      <Card className="surface-card p-5">
        <div className="font-semibold mb-4">Team Members &amp; Activity</div>
        <div className="space-y-3">
          {members.map((m) => (
            <div key={m.id} className="rounded-lg border border-border p-4 hover:bg-muted/30 transition-colors">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar className="h-10 w-10">
                    <AvatarImage src={m.avatar_url ?? undefined} />
                    <AvatarFallback>{(m.name ?? m.email).slice(0,2).toUpperCase()}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <div className="font-medium truncate">{m.name ?? "—"}</div>
                    <div className="text-xs text-muted-foreground truncate">{m.email} · joined {format(new Date(m.created_at), "PP")}</div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1">
                  {m.roles.map((r) => <RoleBadge key={r} role={r as any} />)}
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3 text-sm">
                <div className="rounded-md bg-muted/40 p-2"><span className="text-muted-foreground">Events attended:</span> <b>{m.events_attended}</b></div>
                <div className="rounded-md bg-muted/40 p-2"><span className="text-muted-foreground">Tasks done:</span> <b>{m.tasks_done}</b></div>
                <div className="rounded-md bg-muted/40 p-2"><span className="text-muted-foreground">Budgets authored:</span> <b>{m.budgets_created}</b></div>
                <div className="rounded-md bg-muted/40 p-2"><span className="text-muted-foreground">Posts published:</span> <b>{m.posts_published}</b></div>
              </div>
              {m.recent_events.length > 0 && (
                <div className="text-xs text-muted-foreground mt-2">
                  Recent: {m.recent_events.map((r) => `${r.name} (${format(new Date(r.event_date), "MMM d")})`).join(" · ")}
                </div>
              )}
            </div>
          ))}
          {members.length === 0 && <div className="text-sm text-muted-foreground py-4 text-center">No members yet</div>}
        </div>
      </Card>

      <Card className="surface-card p-5">
        <div className="font-semibold mb-3">Recent activity</div>
        <div className="space-y-2">
          {timeline.map((t, i) => (
            <div key={i} className="flex items-center justify-between rounded-md p-2 hover:bg-muted/40 text-sm">
              <div><span className="text-xs text-muted-foreground mr-2">[{t.kind}]</span>{t.label}</div>
              <div className="text-xs text-muted-foreground">{format(new Date(t.date), "PP")}</div>
            </div>
          ))}
          {timeline.length === 0 && <div className="text-sm text-muted-foreground py-3 text-center">No activity yet</div>}
        </div>
      </Card>
    </div>
  );
}
