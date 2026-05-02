import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { MessageSquare, Plus, Send, Trash2 } from "lucide-react";
import { formatDistanceToNow } from "date-fns";

interface Thread { id: string; title: string; created_by: string; created_at: string; }
interface Message { id: string; body: string; author_id: string; created_at: string; }

export default function Threads() {
  const { user, profile, roles } = useAuth();
  const [threads, setThreads] = useState<Thread[]>([]);
  const [active, setActive] = useState<Thread | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [profiles, setProfiles] = useState<Record<string, string>>({});
  const [newTitle, setNewTitle] = useState("");
  const [draft, setDraft] = useState("");
  const isExec = roles.some((r) => ["PRESIDENT", "VP"].includes(r));

  const loadThreads = async () => {
    if (!profile?.society_id) return;
    const { data } = await supabase.from("threads")
      .select("*").eq("society_id", profile.society_id).order("created_at", { ascending: false });
    setThreads(data ?? []);
    if (!active && data && data.length > 0) setActive(data[0]);
  };
  useEffect(() => { loadThreads(); }, [profile?.society_id]);

  const loadMessages = async () => {
    if (!active) return;
    const { data } = await supabase.from("thread_messages")
      .select("*").eq("thread_id", active.id).order("created_at");
    setMessages(data ?? []);
    const ids = Array.from(new Set((data ?? []).map((m) => m.author_id)));
    if (ids.length > 0) {
      const { data: ps } = await supabase.from("profiles").select("id,name,email").in("id", ids);
      const map: Record<string, string> = {};
      (ps ?? []).forEach((p: any) => { map[p.id] = p.name || p.email || "Member"; });
      setProfiles(map);
    }
  };
  useEffect(() => { loadMessages(); }, [active?.id]);

  // Realtime messages
  useEffect(() => {
    if (!active) return;
    const ch = supabase.channel(`thread-${active.id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "thread_messages", filter: `thread_id=eq.${active.id}` },
        (p) => setMessages((prev) => [...prev, p.new as Message]))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [active?.id]);

  const createThread = async () => {
    if (!newTitle.trim() || !user || !profile?.society_id) return;
    const { data, error } = await supabase.from("threads")
      .insert({ society_id: profile.society_id, title: newTitle.trim(), created_by: user.id })
      .select().single();
    if (error) return toast.error(error.message);
    setNewTitle("");
    toast.success("Thread created");
    setThreads((prev) => [data, ...prev]);
    setActive(data);
  };

  const send = async () => {
    if (!draft.trim() || !active || !user) return;
    const body = draft.trim();
    setDraft("");
    const { error } = await supabase.from("thread_messages")
      .insert({ thread_id: active.id, author_id: user.id, body });
    if (error) toast.error(error.message);
  };

  const deleteThread = async (t: Thread) => {
    if (!confirm(`Delete thread "${t.title}"?`)) return;
    const { error } = await supabase.from("threads").delete().eq("id", t.id);
    if (error) return toast.error(error.message);
    setThreads((prev) => prev.filter((x) => x.id !== t.id));
    if (active?.id === t.id) setActive(null);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold flex items-center gap-2">
          <MessageSquare className="h-7 w-7 text-primary" /> Discussion threads
        </h1>
        <p className="text-muted-foreground mt-1">Internal conversations for your society.</p>
      </div>

      <div className="grid lg:grid-cols-[280px_1fr] gap-4">
        <Card className="p-3 space-y-2 h-fit">
          <div className="flex gap-2">
            <Input placeholder="New thread title…" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} />
            <Button size="icon" onClick={createThread}><Plus className="h-4 w-4" /></Button>
          </div>
          <div className="space-y-1 max-h-[60vh] overflow-y-auto">
            {threads.map((t) => (
              <button key={t.id} onClick={() => setActive(t)}
                className={`w-full text-left px-3 py-2 rounded-md text-sm flex items-center justify-between group
                  ${active?.id === t.id ? "bg-primary/10 text-primary" : "hover:bg-muted"}`}>
                <div className="min-w-0">
                  <div className="font-medium truncate">{t.title}</div>
                  <div className="text-[10px] text-muted-foreground">{formatDistanceToNow(new Date(t.created_at), { addSuffix: true })}</div>
                </div>
                {(t.created_by === user?.id || isExec) && (
                  <Trash2 className="h-3.5 w-3.5 opacity-0 group-hover:opacity-100 text-destructive"
                          onClick={(e) => { e.stopPropagation(); deleteThread(t); }} />
                )}
              </button>
            ))}
            {threads.length === 0 && <div className="text-xs text-muted-foreground p-3 text-center">No threads yet</div>}
          </div>
        </Card>

        <Card className="flex flex-col h-[70vh]">
          {!active ? (
            <div className="flex-1 flex items-center justify-center text-sm text-muted-foreground">Select or create a thread</div>
          ) : (
            <>
              <div className="px-4 py-3 border-b border-border">
                <div className="font-semibold">{active.title}</div>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {messages.map((m) => (
                  <div key={m.id} className={`flex ${m.author_id === user?.id ? "justify-end" : "justify-start"}`}>
                    <div className={`max-w-[70%] rounded-lg px-3 py-2 ${m.author_id === user?.id ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
                      <div className="text-[10px] opacity-70 mb-0.5">
                        {profiles[m.author_id] ?? "Member"} · {formatDistanceToNow(new Date(m.created_at), { addSuffix: true })}
                      </div>
                      <div className="text-sm whitespace-pre-wrap">{m.body}</div>
                    </div>
                  </div>
                ))}
                {messages.length === 0 && <div className="text-sm text-muted-foreground text-center py-8">No messages yet</div>}
              </div>
              <div className="border-t border-border p-3 flex gap-2">
                <Textarea rows={1} placeholder="Type a message…" value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
                  className="resize-none min-h-[40px]" />
                <Button onClick={send}><Send className="h-4 w-4" /></Button>
              </div>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
