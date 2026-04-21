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
import { Badge } from "@/components/ui/badge";
import { CalendarDays, Image as ImageIcon, Instagram, Plus, Send, Trash2, AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { format, isSameDay, startOfMonth, endOfMonth, eachDayOfInterval, addMonths, subMonths, parseISO } from "date-fns";
import { useSearchParams } from "react-router-dom";

type ContentPost = {
  id: string; society_id: string; event_id: string | null; title: string; caption: string;
  image_url: string | null; target: string; scheduled_for: string;
  status: "DRAFT" | "SCHEDULED" | "PUBLISHING" | "PUBLISHED" | "FAILED" | "CANCELLED";
  last_error: string | null; published_at: string | null;
};

type SocialAccount = { id: string; account_username: string | null; ig_business_account_id: string | null; access_token: string | null; token_expires_at: string | null };

const STATUS_TONE: Record<string, string> = {
  DRAFT: "bg-muted text-muted-foreground",
  SCHEDULED: "bg-status-review/20 text-status-review border-status-review/40",
  PUBLISHING: "bg-primary/20 text-primary border-primary/40",
  PUBLISHED: "bg-status-approved/20 text-status-approved border-status-approved/40",
  FAILED: "bg-destructive/20 text-destructive border-destructive/40",
  CANCELLED: "bg-muted text-muted-foreground",
};

export default function MediaCalendar() {
  const { profile, user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [posts, setPosts] = useState<ContentPost[]>([]);
  const [account, setAccount] = useState<SocialAccount | null>(null);
  const [events, setEvents] = useState<Array<{ id: string; name: string }>>([]);
  const [month, setMonth] = useState<Date>(new Date());
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ContentPost | null>(null);
  const [uploading, setUploading] = useState(false);

  const sid = profile?.society_id;

  const load = async () => {
    if (!sid) return;
    const [{ data: p }, { data: a }, { data: e }] = await Promise.all([
      supabase.from("content_posts").select("*").eq("society_id", sid).order("scheduled_for", { ascending: true }),
      supabase.from("social_accounts").select("*").eq("society_id", sid).eq("platform", "INSTAGRAM").maybeSingle(),
      supabase.from("events").select("id,name").eq("society_id", sid).order("event_date", { ascending: false }),
    ]);
    setPosts((p ?? []) as ContentPost[]);
    setAccount((a ?? null) as SocialAccount | null);
    setEvents(e ?? []);
  };

  useEffect(() => { load(); }, [sid]);

  // Realtime: react when cron flips a post's status
  useEffect(() => {
    if (!sid) return;
    const channel = supabase
      .channel(`content_posts:${sid}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "content_posts", filter: `society_id=eq.${sid}` },
        (payload) => {
          const next = payload.new as ContentPost;
          const prev = payload.old as Partial<ContentPost>;
          setPosts((curr) => curr.map((p) => (p.id === next.id ? next : p)));
          if (prev.status !== next.status) {
            if (next.status === "PUBLISHED") toast.success(`"${next.title}" went live on Instagram`);
            else if (next.status === "FAILED") toast.error(`"${next.title}" failed: ${next.last_error ?? "unknown"}`);
            else if (next.status === "PUBLISHING") toast.info(`Publishing "${next.title}"…`);
          }
        },
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [sid]);

  // Handle return-from-OAuth toast
  useEffect(() => {
    const c = searchParams.get("connected");
    if (c === "1") { toast.success(`Connected @${searchParams.get("username") ?? "Instagram"}`); setSearchParams({}); }
    else if (c === "0") { toast.error(`Failed to connect: ${searchParams.get("error") ?? "unknown"}`); setSearchParams({}); }
  }, [searchParams, setSearchParams]);

  const days = useMemo(() => eachDayOfInterval({ start: startOfMonth(month), end: endOfMonth(month) }), [month]);
  const grouped = useMemo(() => {
    const m = new Map<string, ContentPost[]>();
    posts.forEach((p) => {
      const k = format(parseISO(p.scheduled_for), "yyyy-MM-dd");
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(p);
    });
    return m;
  }, [posts]);

  const connectInstagram = async () => {
    const { data, error } = await supabase.functions.invoke("meta-oauth-start");
    if (error || !data?.url) return toast.error(error?.message ?? data?.error ?? "Could not start OAuth");
    window.location.href = data.url as string;
  };

  const disconnect = async () => {
    if (!sid) return;
    const { error } = await supabase.from("social_accounts").delete().eq("society_id", sid).eq("platform","INSTAGRAM");
    if (error) return toast.error(error.message);
    toast.success("Disconnected"); load();
  };

  const upload = async (file: File): Promise<string | null> => {
    if (!sid) return null;
    setUploading(true);
    try {
      const path = `${sid}/posts/${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g,"_")}`;
      const { error } = await supabase.storage.from("event-media").upload(path, file, { upsert: false });
      if (error) throw error;
      const { data } = supabase.storage.from("event-media").getPublicUrl(path);
      return data.publicUrl;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
      return null;
    } finally { setUploading(false); }
  };

  const save = async (form: ContentPost & { _file?: File | null }) => {
    if (!sid || !user) return;
    let imageUrl = form.image_url;
    if (form._file) {
      imageUrl = await upload(form._file);
      if (!imageUrl) return;
    }
    const payload = {
      society_id: sid, event_id: form.event_id || null, title: form.title, caption: form.caption,
      image_url: imageUrl, scheduled_for: form.scheduled_for, target: "INSTAGRAM" as const,
      status: form.status, created_by: user.id,
    };
    let err;
    if (editing?.id) {
      ({ error: err } = await supabase.from("content_posts").update(payload).eq("id", editing.id));
    } else {
      ({ error: err } = await supabase.from("content_posts").insert(payload));
    }
    if (err) return toast.error(err.message);
    toast.success(editing ? "Updated" : "Scheduled");
    setOpen(false); setEditing(null); load();
  };

  const remove = async (id: string) => {
    if (!confirm("Delete this post?")) return;
    const { error } = await supabase.from("content_posts").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Deleted"); load();
  };

  const publishNow = async (id: string) => {
    // Mark scheduled-now then invoke publisher
    await supabase.from("content_posts").update({ status: "SCHEDULED", scheduled_for: new Date().toISOString() }).eq("id", id);
    const { data, error } = await supabase.functions.invoke("publish-due-posts", { body: { post_id: id } });
    if (error) return toast.error(error.message);
    const r = (data?.results ?? [])[0];
    if (r?.ok) toast.success("Published to Instagram");
    else toast.error(`Publish failed: ${r?.error ?? "unknown"}`);
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="font-display text-3xl font-bold">Media Calendar</h1>
          <p className="text-muted-foreground mt-1">Plan and auto-publish posts to Instagram.</p>
        </div>
        <div className="flex items-center gap-2">
          {account?.ig_business_account_id ? (
            <>
              <Badge variant="outline" className="gap-1.5"><Instagram className="h-3.5 w-3.5" />@{account.account_username}</Badge>
              <Button variant="outline" size="sm" onClick={disconnect}>Disconnect</Button>
            </>
          ) : (
            <Button onClick={connectInstagram} className="gap-2"><Instagram className="h-4 w-4" />Connect Instagram</Button>
          )}
          <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) setEditing(null); }}>
            <DialogTrigger asChild>
              <Button className="gap-2"><Plus className="h-4 w-4" />New Post</Button>
            </DialogTrigger>
            <PostDialog
              key={editing?.id ?? "new"}
              initial={editing}
              events={events}
              uploading={uploading}
              onSave={save}
            />
          </Dialog>
        </div>
      </div>

      {!account?.ig_business_account_id && (
        <Card className="surface-card p-4 border-status-pending/30 bg-status-pending/5">
          <div className="flex items-start gap-3 text-sm">
            <AlertCircle className="h-5 w-5 text-status-pending shrink-0 mt-0.5" />
            <div>
              <div className="font-medium">Instagram not connected</div>
              <div className="text-muted-foreground">
                Connect a Facebook Page linked to an Instagram Business account so scheduled posts can publish automatically.
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Calendar */}
      <Card className="surface-card p-4">
        <div className="flex items-center justify-between mb-4">
          <Button variant="ghost" size="sm" onClick={() => setMonth(subMonths(month, 1))}>‹ Prev</Button>
          <div className="font-display text-lg font-semibold flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-primary" />{format(month, "MMMM yyyy")}
          </div>
          <Button variant="ghost" size="sm" onClick={() => setMonth(addMonths(month, 1))}>Next ›</Button>
        </div>
        <div className="grid grid-cols-7 gap-px bg-border rounded-lg overflow-hidden text-xs">
          {["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map((d) => (
            <div key={d} className="bg-muted/40 px-2 py-1.5 text-center font-medium text-muted-foreground">{d}</div>
          ))}
          {Array.from({ length: days[0].getDay() }).map((_, i) => <div key={`pad-${i}`} className="bg-card min-h-[88px]" />)}
          {days.map((d) => {
            const k = format(d, "yyyy-MM-dd");
            const items = grouped.get(k) ?? [];
            return (
              <div key={k} className="bg-card min-h-[88px] p-1.5 hover:bg-muted/30 transition-colors">
                <div className={`text-[11px] font-semibold mb-1 ${isSameDay(d, new Date()) ? "text-primary" : "text-muted-foreground"}`}>
                  {format(d, "d")}
                </div>
                <div className="space-y-1">
                  {items.slice(0,3).map((p) => (
                    <button
                      key={p.id}
                      onClick={() => { setEditing(p); setOpen(true); }}
                      className={`w-full text-left text-[10px] leading-tight px-1.5 py-1 rounded border ${STATUS_TONE[p.status]} truncate`}
                      title={p.title}
                    >
                      {format(parseISO(p.scheduled_for),"HH:mm")} {p.title}
                    </button>
                  ))}
                  {items.length > 3 && <div className="text-[10px] text-muted-foreground">+{items.length - 3} more</div>}
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {/* List */}
      <Card className="surface-card p-5">
        <div className="font-semibold mb-3">All scheduled posts</div>
        <div className="space-y-2">
          {posts.length === 0 && <div className="text-sm text-muted-foreground py-6 text-center">No posts yet — create your first one.</div>}
          {posts.map((p) => (
            <div key={p.id} className="flex items-start gap-4 rounded-lg p-3 hover:bg-muted/40 border border-transparent hover:border-border">
              <div className="h-14 w-14 rounded-md bg-muted overflow-hidden shrink-0 flex items-center justify-center">
                {p.image_url
                  ? <img src={p.image_url} alt="" className="h-full w-full object-cover" />
                  : <ImageIcon className="h-5 w-5 text-muted-foreground" />}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-medium truncate">{p.title}</span>
                  <Badge variant="outline" className={STATUS_TONE[p.status]}>
                    {p.status === "PUBLISHING" && <Loader2 className="h-3 w-3 mr-1 animate-spin" />}
                    {p.status === "PUBLISHED" && <CheckCircle2 className="h-3 w-3 mr-1" />}
                    {p.status}
                  </Badge>
                </div>
                <div className="text-xs text-muted-foreground mt-0.5">
                  {format(parseISO(p.scheduled_for),"PP p")} · {p.caption.slice(0,80)}{p.caption.length > 80 ? "…" : ""}
                </div>
                {p.last_error && <div className="text-xs text-destructive mt-1">⚠ {p.last_error}</div>}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {(p.status === "DRAFT" || p.status === "SCHEDULED" || p.status === "FAILED") && (
                  <Button size="sm" variant="ghost" onClick={() => publishNow(p.id)} className="gap-1.5">
                    <Send className="h-3.5 w-3.5" />Publish now
                  </Button>
                )}
                <Button size="sm" variant="ghost" onClick={() => { setEditing(p); setOpen(true); }}>Edit</Button>
                <Button size="sm" variant="ghost" onClick={() => remove(p.id)} className="text-destructive hover:text-destructive">
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

function PostDialog({
  initial, events, uploading, onSave,
}: {
  initial: ContentPost | null;
  events: Array<{ id: string; name: string }>;
  uploading: boolean;
  onSave: (form: ContentPost & { _file?: File | null }) => void;
}) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [caption, setCaption] = useState(initial?.caption ?? "");
  const [eventId, setEventId] = useState<string>(initial?.event_id ?? "");
  const [scheduledFor, setScheduledFor] = useState(
    initial?.scheduled_for
      ? format(parseISO(initial.scheduled_for), "yyyy-MM-dd'T'HH:mm")
      : format(new Date(Date.now() + 60 * 60 * 1000), "yyyy-MM-dd'T'HH:mm"),
  );
  const [status, setStatus] = useState<ContentPost["status"]>(initial?.status ?? "SCHEDULED");
  const [imageUrl, setImageUrl] = useState(initial?.image_url ?? "");
  const [file, setFile] = useState<File | null>(null);

  return (
    <DialogContent className="max-w-lg">
      <DialogHeader>
        <DialogTitle>{initial ? "Edit post" : "New post"}</DialogTitle>
      </DialogHeader>
      <div className="space-y-3">
        <div>
          <Label>Title</Label>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Workshop announcement" />
        </div>
        <div>
          <Label>Caption</Label>
          <Textarea value={caption} onChange={(e) => setCaption(e.target.value)} rows={4}
            placeholder="What people will read on Instagram. Hashtags welcome." />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Schedule for</Label>
            <Input type="datetime-local" value={scheduledFor} onChange={(e) => setScheduledFor(e.target.value)} />
          </div>
          <div>
            <Label>Status</Label>
            <Select value={status} onValueChange={(v) => setStatus(v as ContentPost["status"])}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="DRAFT">Draft</SelectItem>
                <SelectItem value="SCHEDULED">Scheduled</SelectItem>
                <SelectItem value="CANCELLED">Cancelled</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <div>
          <Label>Linked event (optional)</Label>
          <Select value={eventId || "none"} onValueChange={(v) => setEventId(v === "none" ? "" : v)}>
            <SelectTrigger><SelectValue placeholder="None" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">None</SelectItem>
              {events.map((e) => <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>Image</Label>
          <Input type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          {imageUrl && !file && (
            <img src={imageUrl} alt="" className="mt-2 h-24 w-24 object-cover rounded border border-border" />
          )}
          <p className="text-xs text-muted-foreground mt-1">Instagram requires a public image URL — uploads go to event-media.</p>
        </div>
      </div>
      <DialogFooter>
        <Button
          disabled={uploading || !title || !scheduledFor}
          onClick={() => onSave({
            id: initial?.id ?? "", society_id: "", event_id: eventId || null,
            title, caption, image_url: imageUrl, target: "INSTAGRAM",
            scheduled_for: new Date(scheduledFor).toISOString(),
            status, last_error: null, published_at: null, _file: file,
          })}
        >
          {uploading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
          {initial ? "Save changes" : "Schedule"}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
