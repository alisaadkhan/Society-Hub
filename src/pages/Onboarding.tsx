import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";

interface Society { id: string; name: string; }

const ROLES = ["MEMBER","INTERN","SECRETARY","EVENT_MANAGER","MEDIA_HEAD","ACCOUNTANT"];

export default function Onboarding() {
  const { user, profile, refresh } = useAuth();
  const navigate = useNavigate();
  const [societies, setSocieties] = useState<Society[]>([]);
  const [societyId, setSocietyId] = useState("");
  const [role, setRole] = useState("MEMBER");
  const [loading, setLoading] = useState(false);
  const [pending, setPending] = useState<any>(null);

  useEffect(() => {
    if (profile?.society_id) navigate("/", { replace: true });
    supabase.from("societies").select("id,name").eq("status", "ACTIVE").then(({ data }) => setSocieties(data ?? []));
    if (user) {
      supabase.from("join_requests").select("*, societies(name)").eq("user_id", user.id).eq("status","PENDING").maybeSingle()
        .then(({ data }) => setPending(data));
    }
  }, [user, profile, navigate]);

  const submit = async () => {
    if (!user || !societyId) return;
    setLoading(true);
    const { error } = await supabase.from("join_requests").insert({
      user_id: user.id, society_id: societyId, desired_role: role as any,
    });
    setLoading(false);
    if (error) return toast.error(error.message);
    toast.success("Application submitted");
    await refresh();
    const { data } = await supabase.from("join_requests").select("*, societies(name)").eq("user_id", user.id).eq("status","PENDING").maybeSingle();
    setPending(data);
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <Card className="w-full max-w-lg p-8 surface-card">
        <div className="font-display text-2xl font-bold mb-2">Join a Society</div>
        <p className="text-sm text-muted-foreground mb-6">
          Pick the society you'd like to join. The President/VP will review your request.
        </p>

        {pending ? (
          <div className="rounded-lg border border-status-pending/40 bg-status-pending/10 p-4 text-sm">
            Your application to join <b>{pending.societies?.name}</b> is pending review.
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <Label>Society</Label>
              <Select value={societyId} onValueChange={setSocietyId}>
                <SelectTrigger><SelectValue placeholder="Select a society" /></SelectTrigger>
                <SelectContent>
                  {societies.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Desired role</Label>
              <Select value={role} onValueChange={setRole}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {ROLES.map((r) => <SelectItem key={r} value={r}>{r.replace("_"," ")}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <Button className="w-full" disabled={loading || !societyId} onClick={submit}>
              {loading ? "Submitting…" : "Submit application"}
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}
