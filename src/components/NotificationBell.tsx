import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Bell, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { formatDistanceToNow } from "date-fns";
import { Link } from "react-router-dom";

interface Notification {
  id: string;
  title: string;
  body: string | null;
  category: string;
  link: string | null;
  deep_link_path: string | null;
  read_at: string | null;
  created_at: string;
}

const dotColor: Record<string, string> = {
  SUCCESS: "bg-status-success",
  WARNING: "bg-status-pending",
  INFO: "bg-primary",
};

export function NotificationBell() {
  const { user } = useAuth();
  const [items, setItems] = useState<Notification[]>([]);

  const load = async () => {
    if (!user) return;
    const { data } = await supabase
      .from("notifications")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(25);
    setItems(data ?? []);
  };

  useEffect(() => {
    load();
    if (!user) return;
    const ch = supabase
      .channel(`notif-${user.id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}` },
        (payload) => setItems((prev) => [payload.new as Notification, ...prev]))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [user?.id]);

  const unread = items.filter((i) => !i.read_at).length;

  const markAllRead = async () => {
    if (!user) return;
    await supabase.from("notifications").update({ read_at: new Date().toISOString() })
      .eq("user_id", user.id).is("read_at", null);
    load();
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative">
          <Bell className="h-5 w-5" />
          {unread > 0 && (
            <span className="absolute top-1 right-1 h-4 min-w-4 px-1 rounded-full bg-primary text-[10px] font-semibold text-primary-foreground flex items-center justify-center">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between px-3 py-2 border-b border-border">
          <div className="text-sm font-semibold">Notifications</div>
          {unread > 0 && (
            <Button variant="ghost" size="sm" onClick={markAllRead}>
              <Check className="h-3.5 w-3.5 mr-1" /> Mark all read
            </Button>
          )}
        </div>
        <div className="max-h-96 overflow-y-auto">
          {items.length === 0 && (
            <div className="text-sm text-muted-foreground text-center py-8">You're all caught up</div>
          )}
          {items.map((n) => {
            const handleClick = async () => {
              if (n.read_at) return;
              await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", n.id);
              setItems((prev) => prev.map((it) => it.id === n.id ? { ...it, read_at: new Date().toISOString() } : it));
            };
            const Inner = (
              <div className={`px-3 py-2.5 hover:bg-muted/50 border-b border-border/60 ${!n.read_at ? "bg-muted/30" : ""}`}>
                <div className="flex items-start gap-2">
                  <div className={`h-2 w-2 mt-1.5 rounded-full shrink-0 ${dotColor[n.category] ?? "bg-muted"}`} />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium truncate">{n.title}</div>
                    {n.body && <div className="text-xs text-muted-foreground line-clamp-2">{n.body}</div>}
                    <div className="text-[10px] text-muted-foreground mt-1">{formatDistanceToNow(new Date(n.created_at), { addSuffix: true })}</div>
                  </div>
                </div>
              </div>
            );
            // Always prefer deep_link_path over generic link.
            const target = n.deep_link_path || n.link;
            return target ? (
              <Link key={n.id} to={target} onClick={handleClick}>{Inner}</Link>
            ) : <button key={n.id} onClick={handleClick} className="text-left w-full">{Inner}</button>;
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
