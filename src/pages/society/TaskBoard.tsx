import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { StatusBadge } from "@/components/StatusBadge";
import { toast } from "sonner";
import { Plus, Calendar } from "lucide-react";
import { format } from "date-fns";
import {
  DndContext, DragEndEvent, DragOverlay, PointerSensor, useDraggable, useDroppable, useSensor, useSensors,
} from "@dnd-kit/core";

type Task = {
  id: string; title: string; description: string | null; status: "TODO"|"IN_PROGRESS"|"DONE";
  priority: "LOW"|"MEDIUM"|"HIGH"; assignee_id: string | null; event_id: string | null; due_date: string | null;
  assignee?: { name: string | null; email: string } | null; event?: { name: string } | null;
};

const COLUMNS: Task["status"][] = ["TODO","IN_PROGRESS","DONE"];

function TaskCard({ task }: { task: Task }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: task.id });
  const style = transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` } : undefined;
  return (
    <div ref={setNodeRef} style={style} {...listeners} {...attributes}
      className={`surface-card p-3 rounded-lg cursor-grab active:cursor-grabbing space-y-2 ${isDragging ? "opacity-40" : ""}`}>
      <div className="font-medium text-sm">{task.title}</div>
      {task.description && <div className="text-xs text-muted-foreground line-clamp-2">{task.description}</div>}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <StatusBadge status={task.priority} />
        {task.due_date && <div className="text-[11px] text-muted-foreground inline-flex items-center gap-1"><Calendar className="h-3 w-3" />{format(new Date(task.due_date), "MMM d")}</div>}
      </div>
      <div className="text-xs text-muted-foreground truncate">{task.assignee?.name ?? task.assignee?.email ?? "Unassigned"}</div>
      {task.event && <div className="text-[11px] text-accent truncate">↳ {task.event.name}</div>}
    </div>
  );
}

function Column({ status, tasks }: { status: Task["status"]; tasks: Task[] }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  return (
    <div ref={setNodeRef} className={`flex-1 min-w-0 rounded-xl p-3 border border-border bg-muted/20 ${isOver ? "ring-2 ring-primary/40" : ""}`}>
      <div className="flex items-center justify-between mb-3">
        <div className="font-semibold text-sm uppercase tracking-wide text-muted-foreground">{status.replace("_"," ")}</div>
        <span className="text-xs text-muted-foreground">{tasks.length}</span>
      </div>
      <div className="space-y-2 min-h-[120px]">
        {tasks.map((t) => <TaskCard key={t.id} task={t} />)}
      </div>
    </div>
  );
}

export default function TaskBoard() {
  const { profile, roles, user } = useAuth();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [filterEvent, setFilterEvent] = useState<string>("all");
  const [filterAssignee, setFilterAssignee] = useState<string>("all");
  const [open, setOpen] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [form, setForm] = useState<{ title: string; description: string; assignee_id: string; event_id: string; priority: Task["priority"]; due_date: string }>({
    title: "", description: "", assignee_id: "", event_id: "", priority: "MEDIUM", due_date: "",
  });
  const canCreate = roles.some((r) => ["PRESIDENT","VP","SECRETARY","EVENT_MANAGER"].includes(r));
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

  const load = async () => {
    if (!profile?.society_id) return;
    const sid = profile.society_id;
    const [{ data: t }, { data: m }, { data: e }] = await Promise.all([
      supabase.from("tasks").select("*, assignee:assignee_id(name,email), event:event_id(name)").eq("society_id", sid).order("created_at", { ascending: false }),
      supabase.from("profiles").select("id,name,email").eq("society_id", sid),
      supabase.from("events").select("id,name").eq("society_id", sid),
    ]);
    setTasks((t ?? []) as any);
    setMembers(m ?? []);
    setEvents(e ?? []);
  };
  useEffect(() => { load(); }, [profile?.society_id]);

  const filtered = useMemo(() => tasks.filter((t) =>
    (filterEvent === "all" || t.event_id === filterEvent) &&
    (filterAssignee === "all" || t.assignee_id === filterAssignee)
  ), [tasks, filterEvent, filterAssignee]);

  const byCol = useMemo(() => Object.fromEntries(COLUMNS.map((c) => [c, filtered.filter((t) => t.status === c)])) as Record<Task["status"], Task[]>, [filtered]);

  const create = async () => {
    if (!profile?.society_id || !form.title.trim()) { toast.error("Title required"); return; }
    const { error } = await supabase.from("tasks").insert({
      society_id: profile.society_id, title: form.title, description: form.description || null,
      assignee_id: form.assignee_id || null, event_id: form.event_id || null,
      priority: form.priority, due_date: form.due_date ? new Date(form.due_date).toISOString() : null,
      status: "TODO", created_by: user!.id,
    });
    if (error) return toast.error(error.message);
    toast.success("Task created");
    setOpen(false);
    setForm({ title: "", description: "", assignee_id: "", event_id: "", priority: "MEDIUM", due_date: "" });
    load();
  };

  const onDragEnd = async (e: DragEndEvent) => {
    setActiveId(null);
    const overId = e.over?.id as string | undefined;
    const taskId = e.active.id as string;
    if (!overId || !COLUMNS.includes(overId as any)) return;
    const task = tasks.find((t) => t.id === taskId);
    if (!task || task.status === overId) return;
    setTasks((prev) => prev.map((t) => t.id === taskId ? { ...t, status: overId as Task["status"] } : t));
    const { error } = await supabase.from("tasks").update({ status: overId as Task["status"] }).eq("id", taskId);
    if (error) { toast.error(error.message); load(); }
  };

  const active = tasks.find((t) => t.id === activeId);

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold">Task Board</h1>
          <p className="text-muted-foreground mt-1">Drag tasks across columns to update status.</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Select value={filterEvent} onValueChange={setFilterEvent}>
            <SelectTrigger className="w-[180px]"><SelectValue placeholder="Event" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All events</SelectItem>
              {events.map((e) => <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={filterAssignee} onValueChange={setFilterAssignee}>
            <SelectTrigger className="w-[180px]"><SelectValue placeholder="Assignee" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All assignees</SelectItem>
              {members.map((m) => <SelectItem key={m.id} value={m.id}>{m.name ?? m.email}</SelectItem>)}
            </SelectContent>
          </Select>
          {canCreate && (
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild><Button><Plus className="h-4 w-4 mr-2" />New task</Button></DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Create task</DialogTitle></DialogHeader>
                <div className="space-y-3">
                  <div><Label>Title</Label><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
                  <div><Label>Description</Label><Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label>Assignee</Label>
                      <Select value={form.assignee_id} onValueChange={(v) => setForm({ ...form, assignee_id: v })}>
                        <SelectTrigger><SelectValue placeholder="Select member" /></SelectTrigger>
                        <SelectContent>{members.map((m) => <SelectItem key={m.id} value={m.id}>{m.name ?? m.email}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Event (optional)</Label>
                      <Select value={form.event_id} onValueChange={(v) => setForm({ ...form, event_id: v })}>
                        <SelectTrigger><SelectValue placeholder="None" /></SelectTrigger>
                        <SelectContent>{events.map((e) => <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label>Priority</Label>
                      <Select value={form.priority} onValueChange={(v: any) => setForm({ ...form, priority: v })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="LOW">Low</SelectItem>
                          <SelectItem value="MEDIUM">Medium</SelectItem>
                          <SelectItem value="HIGH">High</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div><Label>Due date</Label><Input type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} /></div>
                  </div>
                </div>
                <DialogFooter><Button onClick={create}>Create</Button></DialogFooter>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </div>

      <DndContext sensors={sensors} onDragStart={(e) => setActiveId(e.active.id as string)} onDragEnd={onDragEnd}>
        <div className="flex flex-col md:flex-row gap-4">
          {COLUMNS.map((c) => <Column key={c} status={c} tasks={byCol[c]} />)}
        </div>
        <DragOverlay>{active && <TaskCard task={active} />}</DragOverlay>
      </DndContext>

      {tasks.length === 0 && <Card className="surface-card p-8 text-center text-muted-foreground">No tasks yet.</Card>}
    </div>
  );
}
