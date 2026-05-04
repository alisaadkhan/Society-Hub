import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { Plus } from "lucide-react";

interface Props { onCreated?: () => void; }

const randomPwd = () => {
  // 12-char readable password using cryptographically secure RNG
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const arr = new Uint8Array(10);
  crypto.getRandomValues(arr);
  return Array.from(arr).map((b) => chars[b % chars.length]).join("") + "!2";
};

export const CreateSocietyDialog = ({ onCreated }: Props) => {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [universities, setUniversities] = useState<{ id: string; name: string }[]>([]);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [universityId, setUniversityId] = useState("");

  const [pName, setPName] = useState("");
  const [pEmail, setPEmail] = useState("");
  const [pPwd, setPPwd] = useState(randomPwd());

  const [includeVp, setIncludeVp] = useState(false);
  const [vName, setVName] = useState("");
  const [vEmail, setVEmail] = useState("");
  const [vPwd, setVPwd] = useState(randomPwd());

  useEffect(() => {
    if (!open) return;
    supabase.from("universities").select("id,name").order("name")
      .then(({ data }) => setUniversities(data ?? []));
  }, [open]);

  const reset = () => {
    setName(""); setDescription(""); setUniversityId("");
    setPName(""); setPEmail(""); setPPwd(randomPwd());
    setIncludeVp(false); setVName(""); setVEmail(""); setVPwd(randomPwd());
  };

  const submit = async () => {
    if (!name.trim() || !universityId) return toast.error("Name and university are required");
    if (!pName.trim() || !pEmail.trim() || pPwd.length < 8) {
      return toast.error("President name, email, and an 8+ char password are required");
    }
    if (includeVp && (!vName.trim() || !vEmail.trim() || vPwd.length < 8)) {
      return toast.error("VP name, email, and an 8+ char password are required");
    }
    setBusy(true);
    const { data, error } = await supabase.functions.invoke("admin-create-society", {
      body: {
        name: name.trim(),
        description: description.trim() || null,
        university_id: universityId,
        president: { name: pName.trim(), email: pEmail.trim(), password: pPwd },
        vp: includeVp ? { name: vName.trim(), email: vEmail.trim(), password: vPwd } : null,
      },
    });
    setBusy(false);
    if (error || (data as any)?.error) {
      return toast.error((data as any)?.error ?? error?.message ?? "Failed to create society");
    }
    toast.success(`Society "${name}" created. Share credentials with leadership.`);
    setOpen(false); reset(); onCreated?.();
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) reset(); }}>
      <DialogTrigger asChild>
        <Button><Plus className="h-4 w-4 mr-2" />New Society</Button>
      </DialogTrigger>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Create Society</DialogTitle></DialogHeader>

        <div className="space-y-4">
          <div className="grid gap-3">
            <div>
              <Label>Society name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Robotics Society" />
            </div>
            <div>
              <Label>Description</Label>
              <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} />
            </div>
            <div>
              <Label>University</Label>
              <Select value={universityId} onValueChange={setUniversityId}>
                <SelectTrigger><SelectValue placeholder="Select university" /></SelectTrigger>
                <SelectContent>
                  {universities.map((u) => <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="border-t border-border pt-4 space-y-3">
            <div className="text-sm font-medium">President account</div>
            <div className="grid grid-cols-2 gap-2">
              <div><Label className="text-xs">Full name</Label><Input value={pName} onChange={(e) => setPName(e.target.value)} /></div>
              <div><Label className="text-xs">Email</Label><Input type="email" value={pEmail} onChange={(e) => setPEmail(e.target.value)} /></div>
            </div>
            <div>
              <Label className="text-xs">Initial password</Label>
              <div className="flex gap-2">
                <Input value={pPwd} onChange={(e) => setPPwd(e.target.value)} />
                <Button type="button" variant="outline" size="sm" onClick={() => setPPwd(randomPwd())}>Regen</Button>
              </div>
            </div>
          </div>

          <div className="border-t border-border pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-sm font-medium">Vice President account</div>
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Switch checked={includeVp} onCheckedChange={setIncludeVp} />
                {includeVp ? "Included" : "Optional"}
              </div>
            </div>
            {includeVp && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <div><Label className="text-xs">Full name</Label><Input value={vName} onChange={(e) => setVName(e.target.value)} /></div>
                  <div><Label className="text-xs">Email</Label><Input type="email" value={vEmail} onChange={(e) => setVEmail(e.target.value)} /></div>
                </div>
                <div>
                  <Label className="text-xs">Initial password</Label>
                  <div className="flex gap-2">
                    <Input value={vPwd} onChange={(e) => setVPwd(e.target.value)} />
                    <Button type="button" variant="outline" size="sm" onClick={() => setVPwd(randomPwd())}>Regen</Button>
                  </div>
                </div>
              </>
            )}
          </div>

          <p className="text-xs text-muted-foreground">
            Accounts are provisioned via a secure backend function. If an email already exists, the existing account is reused and the password is not changed.
          </p>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
          <Button onClick={submit} disabled={busy}>{busy ? "Creating…" : "Create Society"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
