import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/StatusBadge";
import { toast } from "sonner";
import { CheckCircle2, Calendar } from "lucide-react";
import { format } from "date-fns";

export default function InternTasks() {
  const { user } = useAuth();
  const [tasks, setTasks] = useState<any[]>([]);

  const load = async () => {
    if (!user) return;
    const { data } = await supabase.from("tasks").select("*, event:event_id(name)").eq("assignee_id", user.id).order("status").order("due_date", { ascending: true, nullsFirst: false });
    setTasks(data ?? []);
  };
  useEffect(() => { load(); }, [user?.id]);

  const markDone = async (id: string) => {
    const { error } = await supabase.from("tasks").update({ status: "DONE" }).eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Marked as done");
    load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold">My Tasks</h1>
        <p className="text-muted-foreground mt-1">Tasks assigned to you.</p>
      </div>
      <div className="grid gap-3">
        {tasks.map((t) => (
          <Card key={t.id} className="surface-card p-4 flex items-center justify-between gap-4 flex-wrap">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <div className="font-semibold">{t.title}</div>
                <StatusBadge status={t.status} />
                <StatusBadge status={t.priority} />
              </div>
              {t.description && <div className="text-sm text-muted-foreground mt-1">{t.description}</div>}
              <div className="text-xs text-muted-foreground mt-1 flex items-center gap-3 flex-wrap">
                {t.event?.name && <span className="text-accent">↳ {t.event.name}</span>}
                {t.due_date && <span className="inline-flex items-center gap-1"><Calendar className="h-3 w-3" />{format(new Date(t.due_date), "PP")}</span>}
              </div>
            </div>
            {t.status !== "DONE" && (
              <Button size="sm" onClick={() => markDone(t.id)}><CheckCircle2 className="h-4 w-4 mr-2" />Mark done</Button>
            )}
          </Card>
        ))}
        {tasks.length === 0 && <Card className="surface-card p-8 text-center text-muted-foreground">No tasks assigned.</Card>}
      </div>
    </div>
  );
}
