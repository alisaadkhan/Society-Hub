import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Plus } from "lucide-react";

interface Props { onCreated?: () => void; }

export const CreateSocietyDialog = ({ onCreated }: Props) => {
  const { profile } = useAuth();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [universities, setUniversities] = useState<any[]>([]);
  const [profiles, setProfiles] = useState<any[]>([]);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [universityId, setUniversityId] = useState("");
  const [presidentId, setPresidentId] = useState("");
  const [vpId, setVpId] = useState("");

  useEffect(() => {
    if (!open) return;
    supabase.from("universities").select("id,name").order("name").then(({ data }) => setUniversities(data ?? []));
    supabase.from("profiles").select("id,name,email").order("email").limit(500).then(({ data }) => setProfiles(data ?? []));
  }, [open]);

  const reset = () => {
    setName(""); setDescription(""); setUniversityId(""); setPresidentId(""); setVpId("");
  };

  const submit = async () => {
    if (!name.trim() || !universityId || !presidentId) {
      toast.error("Name, university and president are required");
      return;
    }
    setBusy(true);
    // NOTE: no per-university quota yet — placeholder for future limit enforcement.
    const { data: soc, error } = await supabase
      .from("societies")
      .insert({
        name: name.trim(),
        description: description.trim() || null,
        university_id: universityId,
        president_id: presidentId,
        vp_id: vpId || null,
        status: "ACTIVE" as any,
      })
      .select()
      .single();
    if (error || !soc) { setBusy(false); return toast.error(error?.message ?? "Failed"); }

    // Wire president
    await supabase.from("profiles").update({ society_id: soc.id }).eq("id", presidentId);
    await supabase.from("user_roles").insert({ user_id: presidentId, role: "PRESIDENT" as any, society_id: soc.id });

    if (vpId) {
      await supabase.from("profiles").update({ society_id: soc.id }).eq("id", vpId);
      await supabase.from("user_roles").insert({ user_id: vpId, role: "VP" as any, society_id: soc.id });
    }

    await supabase.from("audit_logs").insert({
      user_id: profile?.id, user_email: profile?.email,
      action: "SOCIETY_CREATED_BY_ADMIN",
      metadata: { society_id: soc.id, name: soc.name, university_id: universityId, president_id: presidentId, vp_id: vpId || null },
    });

    toast.success(`Society "${soc.name}" created`);
    setBusy(false); setOpen(false); reset();
    onCreated?.();
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button><Plus className="h-4 w-4 mr-2" />New Society</Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>Create Society</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Name</Label>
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
          <div>
            <Label>President</Label>
            <Select value={presidentId} onValueChange={setPresidentId}>
              <SelectTrigger><SelectValue placeholder="Assign president" /></SelectTrigger>
              <SelectContent className="max-h-72">
                {profiles.map((p) => <SelectItem key={p.id} value={p.id}>{p.name ?? p.email} · {p.email}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Vice President <span className="text-muted-foreground">(optional)</span></Label>
            <Select value={vpId} onValueChange={setVpId}>
              <SelectTrigger><SelectValue placeholder="Assign VP" /></SelectTrigger>
              <SelectContent className="max-h-72">
                {profiles.filter((p) => p.id !== presidentId).map((p) => (
                  <SelectItem key={p.id} value={p.id}>{p.name ?? p.email} · {p.email}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
          <Button onClick={submit} disabled={busy}>{busy ? "Creating…" : "Create Society"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
