import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import { KeyRound, Copy, Plus, Ban } from "lucide-react";
import { format } from "date-fns";

const ALL_SCOPES = ["read:events", "read:members", "read:budgets"] as const;

export default function ApiKeys() {
  const [keys, setKeys] = useState<any[]>([]);
  const [name, setName] = useState("");
  const [scopes, setScopes] = useState<string[]>(["read:events"]);
  const [issued, setIssued] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const { data } = await supabase.from("api_keys")
      .select("*").order("created_at", { ascending: false });
    setKeys(data ?? []);
  };
  useEffect(() => { load(); }, []);

  const create = async () => {
    if (!name.trim() || scopes.length === 0) return;
    setBusy(true);
    const { data, error } = await supabase.functions.invoke("manage-api-keys", {
      body: { action: "create", name: name.trim(), scopes },
    });
    setBusy(false);
    if (error) return toast.error(error.message);
    if ((data as any)?.key) {
      setIssued((data as any).key);
      setName("");
      load();
    }
  };

  const revoke = async (id: string) => {
    if (!confirm("Revoke this key? Any integrations using it will stop working.")) return;
    const { error } = await supabase.functions.invoke("manage-api-keys", { body: { action: "revoke", key_id: id } });
    if (error) return toast.error(error.message);
    toast.success("Revoked");
    load();
  };

  const toggleScope = (s: string) =>
    setScopes((prev) => prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold flex items-center gap-2">
          <KeyRound className="h-7 w-7 text-primary" /> API keys
        </h1>
        <p className="text-muted-foreground mt-1">Issue read-only keys for external integrations.</p>
      </div>

      {issued && (
        <Card className="p-4 border-status-success/50 bg-status-success/5">
          <div className="text-sm font-semibold mb-1">New API key — copy now, it won't be shown again</div>
          <div className="flex items-center gap-2">
            <code className="flex-1 text-xs font-mono bg-background px-3 py-2 rounded break-all">{issued}</code>
            <Button size="sm" variant="outline" onClick={() => { navigator.clipboard.writeText(issued); toast.success("Copied"); }}>
              <Copy className="h-4 w-4" />
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setIssued(null)}>Dismiss</Button>
          </div>
        </Card>
      )}

      <Card className="p-5 space-y-4">
        <div className="font-semibold">Create new key</div>
        <div>
          <Label>Name</Label>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Newsletter integration" />
        </div>
        <div>
          <Label>Scopes</Label>
          <div className="flex gap-4 mt-2 flex-wrap">
            {ALL_SCOPES.map((s) => (
              <label key={s} className="flex items-center gap-2 cursor-pointer">
                <Checkbox checked={scopes.includes(s)} onCheckedChange={() => toggleScope(s)} />
                <span className="text-sm font-mono">{s}</span>
              </label>
            ))}
          </div>
        </div>
        <Button onClick={create} disabled={busy || !name.trim() || scopes.length === 0}>
          <Plus className="h-4 w-4 mr-2" /> Create key
        </Button>
      </Card>

      <Card className="divide-y divide-border">
        {keys.length === 0 && <div className="text-sm text-muted-foreground text-center py-8">No keys yet</div>}
        {keys.map((k) => (
          <div key={k.id} className="flex items-center gap-4 px-4 py-3">
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium">{k.name}</div>
              <div className="text-xs text-muted-foreground flex gap-2 mt-0.5">
                <code className="font-mono">{k.key_prefix}…</code>
                <span>· created {format(new Date(k.created_at), "PP")}</span>
                {k.last_used_at && <span>· last used {format(new Date(k.last_used_at), "PP")}</span>}
              </div>
              <div className="flex gap-1 mt-1">
                {k.scopes?.map((s: string) => <Badge key={s} variant="outline" className="text-[10px]">{s}</Badge>)}
              </div>
            </div>
            {k.revoked_at ? (
              <Badge variant="outline" className="border-destructive text-destructive">Revoked</Badge>
            ) : (
              <Button size="sm" variant="ghost" onClick={() => revoke(k.id)}>
                <Ban className="h-4 w-4 mr-1" /> Revoke
              </Button>
            )}
          </div>
        ))}
      </Card>

      <Card className="p-4 text-xs text-muted-foreground">
        <div className="font-semibold text-foreground mb-1">How to use</div>
        <code className="block bg-background p-2 rounded font-mono mt-2 overflow-x-auto">
          curl -H "X-API-Key: YOUR_KEY" https://{import.meta.env.VITE_SUPABASE_PROJECT_ID}.functions.supabase.co/public-api/events
        </code>
      </Card>
    </div>
  );
}
