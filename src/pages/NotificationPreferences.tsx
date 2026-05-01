import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Bell, Wallet, Calendar, UserCog } from "lucide-react";

interface Prefs {
  budget_alerts: boolean;
  event_alerts: boolean;
  role_alerts: boolean;
}

const DEFAULTS: Prefs = { budget_alerts: true, event_alerts: true, role_alerts: true };

export default function NotificationPreferences() {
  const { user } = useAuth();
  const [prefs, setPrefs] = useState<Prefs>(DEFAULTS);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    supabase.from("notification_preferences").select("*").eq("user_id", user.id).maybeSingle()
      .then(({ data }) => {
        if (data) setPrefs({
          budget_alerts: data.budget_alerts,
          event_alerts: data.event_alerts,
          role_alerts: data.role_alerts,
        });
        setLoading(false);
      });
  }, [user?.id]);

  const update = async (key: keyof Prefs, value: boolean) => {
    if (!user) return;
    const next = { ...prefs, [key]: value };
    setPrefs(next);
    const { error } = await supabase.from("notification_preferences")
      .upsert({ user_id: user.id, ...next }, { onConflict: "user_id" });
    if (error) {
      toast.error("Could not save preference");
      setPrefs(prefs);
    } else {
      toast.success("Saved");
    }
  };

  const rows: { key: keyof Prefs; icon: any; title: string; desc: string }[] = [
    { key: "budget_alerts", icon: Wallet, title: "Budget alerts", desc: "Approvals, rejections, and comments on budgets you own or follow." },
    { key: "event_alerts", icon: Calendar, title: "Event alerts", desc: "Decisions on events you proposed and updates to events you attend." },
    { key: "role_alerts", icon: UserCog, title: "Role change alerts", desc: "When a role is assigned to you or removed by an executive." },
  ];

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="font-display text-3xl font-bold flex items-center gap-2"><Bell className="h-7 w-7" /> Notifications</h1>
        <p className="text-muted-foreground mt-1">Choose which alerts you want to receive.</p>
      </div>
      <Card className="p-6 space-y-5">
        {loading ? (
          <div className="text-sm text-muted-foreground">Loading…</div>
        ) : rows.map(({ key, icon: Icon, title, desc }) => (
          <div key={key} className="flex items-start justify-between gap-4 py-2 border-b border-border/60 last:border-0">
            <div className="flex items-start gap-3 min-w-0">
              <div className="p-2 rounded-md bg-muted shrink-0"><Icon className="h-4 w-4" /></div>
              <div className="min-w-0">
                <Label htmlFor={key} className="text-sm font-medium cursor-pointer">{title}</Label>
                <div className="text-xs text-muted-foreground mt-0.5">{desc}</div>
              </div>
            </div>
            <Switch id={key} checked={prefs[key]} onCheckedChange={(v) => update(key, v)} />
          </div>
        ))}
      </Card>
    </div>
  );
}
