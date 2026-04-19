import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PKRAmount } from "@/components/PKRAmount";
import { StatusBadge } from "@/components/StatusBadge";
import { toast } from "sonner";
import { Plus, Calendar } from "lucide-react";
import { format } from "date-fns";

export default function EventsList() {
  const { profile, roles } = useAuth();
  const [rows, setRows] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", description: "", event_date: "", location: "", budget_allocated: 0 });
  const canCreate = roles.some((r) => ["EVENT_MANAGER","PRESIDENT","VP"].includes(r));

  const load = async () => {
    if (!profile?.society_id) return;
    const { data } = await supabase.from("events").select("*")
      .eq("society_id", profile.society_id).order("event_date", { ascending: false });
    setRows(data ?? []);
  };
  useEffect(() => { load(); }, [profile?.society_id]);

  const create = async () => {
    if (!profile?.society_id || !form.name.trim() || !form.event_date) {
      toast.error("Name and date required"); return;
    }
    const { data, error } = await supabase.from("events").insert({
      society_id: profile.society_id, name: form.name, description: form.description || null,
      event_date: new Date(form.event_date).toISOString(), location: form.location || null,
      budget_allocated: Number(form.budget_allocated) || 0, status: "DRAFT", created_by: profile.id,
    }).select().single();
    if (error) return toast.error(error.message);
    toast.success("Event created");
    setOpen(false);
    setForm({ name: "", description: "", event_date: "", location: "", budget_allocated: 0 });
    window.location.href = `/society/events/${data.id}`;
  };

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold">Events</h1>
          <p className="text-muted-foreground mt-1">Plan, propose, and run society events.</p>
        </div>
        {canCreate && (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild><Button><Plus className="h-4 w-4 mr-2" />New event</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Create event</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <div><Label>Name</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
                <div><Label>Description</Label><Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div><Label>Date & time</Label><Input type="datetime-local" value={form.event_date} onChange={(e) => setForm({ ...form, event_date: e.target.value })} /></div>
                  <div><Label>Location</Label><Input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} /></div>
                </div>
                <div><Label>Budget allocated (PKR)</Label><Input type="number" min={0} value={form.budget_allocated} onChange={(e) => setForm({ ...form, budget_allocated: Number(e.target.value) })} /></div>
              </div>
              <DialogFooter><Button onClick={create}>Create</Button></DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </div>

      <Card className="surface-card overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Event</TableHead><TableHead>Date</TableHead><TableHead>Budget</TableHead>
              <TableHead>Attendance</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Open</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((e) => (
              <TableRow key={e.id}>
                <TableCell>
                  <div className="font-medium">{e.name}</div>
                  <div className="text-xs text-muted-foreground truncate max-w-md">{e.location ?? "—"}</div>
                </TableCell>
                <TableCell><div className="flex items-center gap-2 text-sm"><Calendar className="h-3.5 w-3.5 text-muted-foreground" />{format(new Date(e.event_date), "PP p")}</div></TableCell>
                <TableCell><PKRAmount value={e.budget_allocated} /></TableCell>
                <TableCell className="tabular-nums">{e.attendance_count}</TableCell>
                <TableCell><StatusBadge status={e.status} /></TableCell>
                <TableCell className="text-right"><Link to={`/society/events/${e.id}`}><Button size="sm" variant="outline">Open</Button></Link></TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-8">No events yet</TableCell></TableRow>}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
