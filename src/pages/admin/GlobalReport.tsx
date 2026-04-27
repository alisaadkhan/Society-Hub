import { Fragment, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatusBadge } from "@/components/StatusBadge";
import { PKRAmount } from "@/components/PKRAmount";
import { Building2, Users, Calendar, Wallet, Megaphone, FileDown, FileSpreadsheet, ChevronDown, ChevronRight } from "lucide-react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import { format } from "date-fns";
import { toast } from "sonner";

interface SocietyRow {
  id: string; name: string; status: string; university: string;
  president: string | null;
  members: number; events: number; budgetTotal: number; posts: number;
  recentEvents: { name: string; event_date: string; status: string }[];
  topMembers: { name: string; email: string; events: number; tasks: number }[];
}

export default function GlobalReport() {
  const [rows, setRows] = useState<SocietyRow[]>([]);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const [{ data: societies }, { data: profs }, { data: events }, { data: budgets }, { data: posts }, { data: tasks }, { data: atts }] = await Promise.all([
        supabase.from("societies").select("id,name,status,university_id,president_id,universities(name)"),
        supabase.from("profiles").select("id,name,email,society_id"),
        supabase.from("events").select("id,name,event_date,status,society_id"),
        supabase.from("budgets").select("id,total_amount,status,society_id"),
        supabase.from("content_posts").select("id,status,society_id"),
        supabase.from("tasks").select("assignee_id,status,society_id"),
        supabase.from("event_attendance").select("user_id,event_id,events(society_id)"),
      ]);

      const profById: Record<string, any> = {};
      (profs ?? []).forEach((p: any) => { profById[p.id] = p; });

      const computed: SocietyRow[] = (societies ?? []).map((s: any) => {
        const sid = s.id;
        const sMembers = (profs ?? []).filter((p: any) => p.society_id === sid);
        const sEvents = (events ?? []).filter((e: any) => e.society_id === sid);
        const sBudgets = (budgets ?? []).filter((b: any) => b.society_id === sid && b.status === "APPROVED");
        const sPosts = (posts ?? []).filter((p: any) => p.society_id === sid && p.status === "PUBLISHED");
        const sTasks = (tasks ?? []).filter((t: any) => t.society_id === sid);
        const sAtts = (atts ?? []).filter((a: any) => a.events?.society_id === sid);

        const topMembers = sMembers.map((m: any) => ({
          name: m.name ?? m.email,
          email: m.email,
          events: sAtts.filter((a: any) => a.user_id === m.id).length,
          tasks: sTasks.filter((t: any) => t.assignee_id === m.id && t.status === "DONE").length,
        })).sort((a, b) => (b.events + b.tasks) - (a.events + a.tasks)).slice(0, 5);

        return {
          id: sid, name: s.name, status: s.status,
          university: s.universities?.name ?? "—",
          president: s.president_id ? (profById[s.president_id]?.name ?? profById[s.president_id]?.email ?? null) : null,
          members: sMembers.length,
          events: sEvents.filter((e: any) => e.status === "APPROVED" || e.status === "COMPLETED").length,
          budgetTotal: sBudgets.reduce((sum: number, b: any) => sum + Number(b.total_amount), 0),
          posts: sPosts.length,
          recentEvents: sEvents.sort((a: any, b: any) => new Date(b.event_date).getTime() - new Date(a.event_date).getTime()).slice(0, 5),
          topMembers,
        };
      });
      setRows(computed);
      setLoading(false);
    })();
  }, []);

  const totals = rows.reduce((acc, r) => ({
    societies: acc.societies + 1,
    active: acc.active + (r.status === "ACTIVE" ? 1 : 0),
    members: acc.members + r.members,
    events: acc.events + r.events,
    budget: acc.budget + r.budgetTotal,
    posts: acc.posts + r.posts,
  }), { societies: 0, active: 0, members: 0, events: 0, budget: 0, posts: 0 });

  const exportPDF = () => {
    const doc = new jsPDF();
    doc.setFontSize(18); doc.text("Global Societies Report", 14, 18);
    doc.setFontSize(10);
    doc.text(`Generated: ${format(new Date(), "PPp")}`, 14, 26);
    doc.text(`Societies: ${totals.societies} (${totals.active} active) · Members: ${totals.members} · Events: ${totals.events} · Posts: ${totals.posts}`, 14, 32);

    autoTable(doc, {
      startY: 40,
      head: [["Society","University","Status","President","Members","Events","Budget (PKR)","Posts"]],
      body: rows.map((r) => [
        r.name, r.university, r.status, r.president ?? "—",
        r.members, r.events, r.budgetTotal.toLocaleString("en-PK"), r.posts,
      ]),
    });
    doc.save(`global-societies-report-${format(new Date(),"yyyyMMdd")}.pdf`);
    toast.success("PDF exported");
  };

  const exportXLSX = () => {
    const ws = XLSX.utils.aoa_to_sheet([
      ["Global Societies Report", `Generated: ${format(new Date(), "PPp")}`],
      [],
      ["Society","University","Status","President","Members","Events","Budget (PKR)","Posts"],
      ...rows.map((r) => [r.name, r.university, r.status, r.president ?? "—", r.members, r.events, r.budgetTotal, r.posts]),
      [],
      ["Totals","","","", totals.members, totals.events, totals.budget, totals.posts],
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Global Report");
    XLSX.writeFile(wb, `global-societies-report-${format(new Date(),"yyyyMMdd")}.xlsx`);
    toast.success("XLSX exported");
  };

  if (loading) return <div className="text-muted-foreground">Loading global report…</div>;

  const tiles = [
    { label: "Societies", value: totals.societies, icon: Building2 },
    { label: "Active", value: totals.active, icon: Building2 },
    { label: "Members", value: totals.members, icon: Users },
    { label: "Events", value: totals.events, icon: Calendar },
    { label: "Posts", value: totals.posts, icon: Megaphone },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold">Global Report</h1>
          <p className="text-muted-foreground mt-1">Cross-society oversight: every society's full record in one place.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={exportXLSX}><FileSpreadsheet className="h-4 w-4 mr-2" />XLSX</Button>
          <Button onClick={exportPDF}><FileDown className="h-4 w-4 mr-2" />PDF</Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {tiles.map((t) => (
          <Card key={t.label} className="surface-card p-5">
            <div className="flex items-center justify-between mb-2 text-sm text-muted-foreground">{t.label}<t.icon className="h-4 w-4" /></div>
            <div className="font-display text-3xl font-bold">{t.value}</div>
          </Card>
        ))}
        <Card className="surface-card p-5">
          <div className="flex items-center justify-between mb-2 text-sm text-muted-foreground">Approved Budgets<Wallet className="h-4 w-4" /></div>
          <PKRAmount value={totals.budget} emphasis className="text-2xl" />
        </Card>
      </div>

      <Card className="surface-card overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-8" />
              <TableHead>Society</TableHead>
              <TableHead>University</TableHead>
              <TableHead>President</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Members</TableHead>
              <TableHead className="text-right">Events</TableHead>
              <TableHead className="text-right">Budget</TableHead>
              <TableHead className="text-right">Posts</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <Fragment key={r.id}>
                <TableRow className="cursor-pointer" onClick={() => setExpanded((s) => ({ ...s, [r.id]: !s[r.id] }))}>
                  <TableCell>{expanded[r.id] ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}</TableCell>
                  <TableCell className="font-medium">{r.name}</TableCell>
                  <TableCell>{r.university}</TableCell>
                  <TableCell>{r.president ?? "—"}</TableCell>
                  <TableCell><StatusBadge status={r.status} /></TableCell>
                  <TableCell className="text-right">{r.members}</TableCell>
                  <TableCell className="text-right">{r.events}</TableCell>
                  <TableCell className="text-right"><PKRAmount value={r.budgetTotal} /></TableCell>
                  <TableCell className="text-right">{r.posts}</TableCell>
                </TableRow>
                {expanded[r.id] && (
                  <TableRow>
                    <TableCell colSpan={9} className="bg-muted/30">
                      <div className="grid gap-4 md:grid-cols-2 p-2">
                        <div>
                          <div className="text-xs font-semibold text-muted-foreground mb-2 uppercase">Recent events</div>
                          <div className="space-y-1 text-sm">
                            {r.recentEvents.length === 0 && <div className="text-muted-foreground">None</div>}
                            {r.recentEvents.map((e, i) => (
                              <div key={i} className="flex justify-between">
                                <span>{e.name}</span>
                                <span className="text-muted-foreground text-xs">{format(new Date(e.event_date), "PP")} · {e.status}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                        <div>
                          <div className="text-xs font-semibold text-muted-foreground mb-2 uppercase">Top contributors</div>
                          <div className="space-y-1 text-sm">
                            {r.topMembers.length === 0 && <div className="text-muted-foreground">None</div>}
                            {r.topMembers.map((m, i) => (
                              <div key={i} className="flex justify-between">
                                <span>{m.name}</span>
                                <span className="text-muted-foreground text-xs">{m.events} events · {m.tasks} tasks</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    </TableCell>
                  </TableRow>
                )}
              </Fragment>
            ))}
            {rows.length === 0 && <TableRow><TableCell colSpan={9} className="text-center text-muted-foreground py-8">No societies yet</TableCell></TableRow>}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
