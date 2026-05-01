import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PKRAmount } from "@/components/PKRAmount";
import { StatusBadge } from "@/components/StatusBadge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";
import { ArrowLeft, Send, Printer, CheckCircle2, XCircle } from "lucide-react";
import { format } from "date-fns";

export default function EventDetail() {
  const { id } = useParams();
  const { profile, roles } = useAuth();
  const [ev, setEv] = useState<any>(null);
  const [attendance, setAttendance] = useState<any[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);
  const isManager = roles.some((r) => ["EVENT_MANAGER","PRESIDENT","VP"].includes(r));
  const isExec = roles.some((r) => ["PRESIDENT","VP"].includes(r));

  const load = async () => {
    if (!id) return;
    const [{ data: e }, { data: a }, { data: t }] = await Promise.all([
      supabase.from("events").select("*").eq("id", id).maybeSingle(),
      supabase.from("event_attendance").select("scanned_at, user_id, profiles:user_id(name,email)").eq("event_id", id).order("scanned_at"),
      supabase.from("tasks").select("id, title, status, priority").eq("event_id", id),
    ]);
    setEv(e); setAttendance(a ?? []); setTasks(t ?? []);
  };
  useEffect(() => { load(); }, [id]);

  const save = async () => {
    if (!ev) return;
    const { error } = await supabase.from("events").update({
      name: ev.name, description: ev.description, location: ev.location,
      event_date: ev.event_date, budget_allocated: ev.budget_allocated,
    }).eq("id", ev.id);
    if (error) return toast.error(error.message);
    toast.success("Saved");
  };

  const propose = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    const res = await fetch(`https://${import.meta.env.VITE_SUPABASE_PROJECT_ID}.functions.supabase.co/propose-event`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token}` },
      body: JSON.stringify({ event_id: ev.id }),
    });
    const j = await res.json();
    if (!res.ok) return toast.error(j.error ?? "Failed");
    toast.success("Proposed to executive");
    load();
  };

  const decide = async (decision: "APPROVED" | "CANCELLED") => {
    const { error } = await supabase.functions.invoke("decide-event", { body: { event_id: ev.id, decision } });
    if (error) return toast.error(error.message);
    toast.success(decision === "APPROVED" ? "Event approved" : "Event cancelled");
    load();
  };

  if (!ev) return <div className="text-muted-foreground">Loading…</div>;
  const checkInUrl = `${window.location.origin}/scan?token=${ev.qr_token}`;

  return (
    <div className="space-y-6">
      <Link to="/society/events" className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4 mr-1" />Back to events</Link>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold">{ev.name}</h1>
          <div className="mt-2 flex items-center gap-3 text-sm text-muted-foreground">
            <StatusBadge status={ev.status} />
            <span>{format(new Date(ev.event_date), "PPpp")}</span>
            <PKRAmount value={ev.budget_allocated} emphasis />
          </div>
        </div>
        <div className="flex gap-2">
          {ev.status === "DRAFT" && isManager && <Button onClick={propose}><Send className="h-4 w-4 mr-2" />Propose to executive</Button>}
          {ev.status === "PROPOSED" && isExec && (
            <>
              <Button onClick={() => decide("APPROVED")}><CheckCircle2 className="h-4 w-4 mr-2" />Approve</Button>
              <Button variant="destructive" onClick={() => decide("CANCELLED")}><XCircle className="h-4 w-4 mr-2" />Reject</Button>
            </>
          )}
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <Card className="surface-card p-5 space-y-3 lg:col-span-2">
          <div className="font-semibold">Details</div>
          <div><Label>Name</Label><Input value={ev.name} disabled={!isManager} onChange={(e) => setEv({ ...ev, name: e.target.value })} /></div>
          <div><Label>Description</Label><Textarea value={ev.description ?? ""} disabled={!isManager} onChange={(e) => setEv({ ...ev, description: e.target.value })} /></div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div><Label>Date & time</Label><Input type="datetime-local" disabled={!isManager}
              value={format(new Date(ev.event_date), "yyyy-MM-dd'T'HH:mm")}
              onChange={(e) => setEv({ ...ev, event_date: new Date(e.target.value).toISOString() })} /></div>
            <div><Label>Location</Label><Input value={ev.location ?? ""} disabled={!isManager} onChange={(e) => setEv({ ...ev, location: e.target.value })} /></div>
          </div>
          <div><Label>Budget allocated (PKR)</Label><Input type="number" min={0} disabled={!isManager}
            value={ev.budget_allocated} onChange={(e) => setEv({ ...ev, budget_allocated: Number(e.target.value) })} /></div>
          {isManager && <Button onClick={save}>Save</Button>}
        </Card>

        <Card className="surface-card p-5 flex flex-col items-center gap-3">
          <div className="font-semibold self-start">Check-in QR</div>
          <div className="bg-white p-4 rounded-lg">
            <QRCodeSVG value={ev.qr_token} size={180} />
          </div>
          <div className="text-xs text-muted-foreground text-center break-all">{checkInUrl}</div>
          <Button variant="outline" size="sm" onClick={() => window.print()}><Printer className="h-4 w-4 mr-2" />Print</Button>
          <div className="text-xs text-muted-foreground text-center">
            {ev.status === "APPROVED" ? "Members can scan to check in" : "Available once event is APPROVED"}
          </div>
        </Card>
      </div>

      <Card className="surface-card p-5">
        <div className="flex items-center justify-between mb-3">
          <div className="font-semibold">Attendance roster</div>
          <div className="text-sm text-muted-foreground">{ev.attendance_count} checked in</div>
        </div>
        <Table>
          <TableHeader><TableRow><TableHead>Member</TableHead><TableHead>Email</TableHead><TableHead className="text-right">Checked in at</TableHead></TableRow></TableHeader>
          <TableBody>
            {attendance.map((a) => (
              <TableRow key={a.user_id}>
                <TableCell className="font-medium">{a.profiles?.name ?? "—"}</TableCell>
                <TableCell className="text-muted-foreground">{a.profiles?.email}</TableCell>
                <TableCell className="text-right tabular-nums">{format(new Date(a.scanned_at), "PP p")}</TableCell>
              </TableRow>
            ))}
            {attendance.length === 0 && <TableRow><TableCell colSpan={3} className="text-center text-muted-foreground py-6">No check-ins yet</TableCell></TableRow>}
          </TableBody>
        </Table>
      </Card>

      <Card className="surface-card p-5">
        <div className="flex items-center justify-between mb-3">
          <div className="font-semibold">Linked tasks</div>
          <Link to="/society/tasks"><Button size="sm" variant="outline">Open task board</Button></Link>
        </div>
        <div className="space-y-2">
          {tasks.map((t) => (
            <div key={t.id} className="flex items-center justify-between p-3 rounded-lg hover:bg-muted/40">
              <div className="font-medium">{t.title}</div>
              <div className="flex items-center gap-2"><StatusBadge status={t.priority} /><StatusBadge status={t.status} /></div>
            </div>
          ))}
          {tasks.length === 0 && <div className="text-sm text-muted-foreground py-3">No tasks linked yet.</div>}
        </div>
      </Card>
    </div>
  );
}
