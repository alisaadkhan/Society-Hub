import { useEffect, useState, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { FolderOpen, Upload, Trash2, Download, FileIcon, ShieldCheck, ShieldAlert, Clock } from "lucide-react";
import { format } from "date-fns";

interface Asset {
  id: string;
  name: string;
  storage_path: string;
  mime_type: string | null;
  size_bytes: number | null;
  kind: string;
  uploaded_by: string | null;
  created_at: string;
  scan_status: "PENDING" | "CLEAN" | "INFECTED" | "SKIPPED";
}

const MAX_BYTES = 20 * 1024 * 1024; // 20 MB
const ALLOWED = new Set([
  "image/png","image/jpeg","image/webp","image/gif",
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/plain","text/csv",
]);

const formatSize = (n: number | null) => {
  if (!n) return "—";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
};

const ScanBadge = ({ s }: { s: Asset["scan_status"] }) => {
  if (s === "CLEAN") return <Badge variant="outline" className="text-[10px] gap-1"><ShieldCheck className="h-3 w-3" /> Clean</Badge>;
  if (s === "INFECTED") return <Badge variant="destructive" className="text-[10px] gap-1"><ShieldAlert className="h-3 w-3" /> Blocked</Badge>;
  return <Badge variant="outline" className="text-[10px] gap-1"><Clock className="h-3 w-3" /> Scanning</Badge>;
};

export default function SocietyFiles() {
  const { user, profile } = useAuth();
  const [assets, setAssets] = useState<Asset[]>([]);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = async () => {
    if (!profile?.society_id) return;
    const { data } = await supabase.from("society_assets")
      .select("*").eq("society_id", profile.society_id).order("created_at", { ascending: false });
    setAssets((data as any) ?? []);
  };
  useEffect(() => { load(); }, [profile?.society_id]);

  const onUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user || !profile?.society_id) return;
    if (file.size > MAX_BYTES) { toast.error("Max file size is 20 MB"); return; }
    if (file.type && !ALLOWED.has(file.type)) { toast.error(`Type not allowed: ${file.type}`); return; }
    setBusy(true);
    try {
      const path = `${profile.society_id}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
      const { error: upErr } = await supabase.storage.from("society-assets").upload(path, file, {
        contentType: file.type, upsert: false,
      });
      if (upErr) throw upErr;
      const kind = file.type.startsWith("image/") ? "IMAGE"
                 : file.type.includes("pdf") ? "DOCUMENT" : "OTHER";
      const { error: insErr } = await supabase.from("society_assets").insert({
        society_id: profile.society_id, uploaded_by: user.id,
        name: file.name, storage_path: path, mime_type: file.type, size_bytes: file.size, kind,
      });
      if (insErr) throw insErr;
      toast.success("Uploaded — scanning before download is enabled");
      load();
    } catch (err: any) {
      toast.error(err.message ?? "Upload failed");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const remove = async (a: Asset) => {
    if (!confirm(`Delete "${a.name}"?`)) return;
    await supabase.storage.from("society-assets").remove([a.storage_path]);
    await supabase.from("society_assets").delete().eq("id", a.id);
    toast.success("Removed");
    load();
  };

  const download = async (a: Asset) => {
    if (a.scan_status === "INFECTED") { toast.error("File blocked by virus scan"); return; }
    if (a.scan_status === "PENDING") { toast.error("Still scanning — try again shortly"); return; }
    const { data, error } = await supabase.storage.from("society-assets").createSignedUrl(a.storage_path, 60);
    if (error || !data) { toast.error("Could not generate link"); return; }
    window.open(data.signedUrl, "_blank", "noopener");
  };

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold flex items-center gap-2">
            <FolderOpen className="h-7 w-7 text-primary" /> Society files
          </h1>
          <p className="text-muted-foreground mt-1">Up to 20 MB. Files scanned before download is enabled.</p>
        </div>
        <div>
          <input ref={fileRef} type="file" hidden onChange={onUpload} />
          <Button onClick={() => fileRef.current?.click()} disabled={busy}>
            <Upload className="h-4 w-4 mr-2" /> {busy ? "Uploading…" : "Upload file"}
          </Button>
        </div>
      </div>

      <Card className="divide-y divide-border">
        {assets.length === 0 && <div className="text-sm text-muted-foreground text-center py-12">No files uploaded yet</div>}
        {assets.map((a) => (
          <div key={a.id} className="flex items-center gap-4 px-4 py-3">
            <div className="h-10 w-10 rounded-md bg-muted flex items-center justify-center">
              <FileIcon className="h-5 w-5 text-muted-foreground" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium truncate">{a.name}</div>
              <div className="text-xs text-muted-foreground flex gap-3 mt-0.5 items-center flex-wrap">
                <Badge variant="outline" className="text-[10px]">{a.kind}</Badge>
                <ScanBadge s={a.scan_status ?? "PENDING"} />
                <span>{formatSize(a.size_bytes)}</span>
                <span>{format(new Date(a.created_at), "PP")}</span>
              </div>
            </div>
            <Button size="sm" variant="ghost" onClick={() => download(a)} disabled={a.scan_status === "INFECTED" || a.scan_status === "PENDING"}>
              <Download className="h-4 w-4" />
            </Button>
            {a.uploaded_by === user?.id && (
              <Button size="sm" variant="ghost" onClick={() => remove(a)}>
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            )}
          </div>
        ))}
      </Card>
    </div>
  );
}
