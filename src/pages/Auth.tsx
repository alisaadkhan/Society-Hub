import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const cleanupAuthState = () => {
  Object.keys(localStorage).forEach((k) => {
    if (k.startsWith("supabase.auth.") || k.includes("sb-")) localStorage.removeItem(k);
  });
};

export default function AuthPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) navigate("/", { replace: true });
    });
  }, [navigate]);

  const logLogin = async (userEmail: string, userId: string) => {
    try {
      await supabase.functions.invoke("log-login", { body: { email: userEmail, user_id: userId } });
    } catch { /* non-fatal */ }
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      cleanupAuthState();
      try { await supabase.auth.signOut({ scope: "global" }); } catch {}
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      if (data.user) await logLogin(email, data.user.id);
      toast.success("Signed in");
      window.location.href = "/";
    } catch (err: any) {
      toast.error(err.message ?? "Sign in failed");
    } finally {
      setLoading(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      cleanupAuthState();
      const { error } = await supabase.auth.signUp({
        email, password,
        options: {
          emailRedirectTo: `${window.location.origin}/`,
          data: { name },
        },
      });
      if (error) throw error;
      toast.success("Account created. Signing you in.");
      const { error: e2 } = await supabase.auth.signInWithPassword({ email, password });
      if (e2) throw e2;
      window.location.href = "/";
    } catch (err: any) {
      toast.error(err.message ?? "Sign up failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen grid lg:grid-cols-2 bg-background">
      <div className="hidden lg:flex flex-col justify-between p-12 border-r border-border">
        <div>
          <div className="font-display text-2xl font-semibold">SocietyOS</div>
          <div className="text-sm text-muted-foreground mt-1">Society management for universities</div>
        </div>
        <div className="space-y-6 max-w-md">
          <h1 className="font-display text-3xl font-semibold leading-tight">
            Run your university societies without the spreadsheets.
          </h1>
          <p className="text-muted-foreground">
            Track members, approve budgets in PKR, schedule events, and keep an audit trail.
            Built for presidents, accountants, and the people who actually do the work.
          </p>
          <ul className="space-y-2 text-sm text-foreground">
            <li>— Role-based dashboards for nine society roles</li>
            <li>— Budget review with line-item negotiation</li>
            <li>— PDF and XLSX exports for fiscal reports</li>
            <li>— Login geo-tracking and a full audit log</li>
          </ul>
        </div>
        <div className="text-xs text-muted-foreground">SocietyOS</div>
      </div>

      <div className="flex items-center justify-center p-6 bg-background">
        <Card className="w-full max-w-md p-6 surface-card">
          <div className="lg:hidden mb-4 font-display text-xl font-semibold">SocietyOS</div>
          <Tabs defaultValue="signin">
            <TabsList className="grid w-full grid-cols-2 mb-4">
              <TabsTrigger value="signin">Sign in</TabsTrigger>
              <TabsTrigger value="signup">Create account</TabsTrigger>
            </TabsList>
            <TabsContent value="signin">
              <form onSubmit={handleSignIn} className="space-y-3">
                <div>
                  <Label htmlFor="si-email">Email</Label>
                  <Input id="si-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
                <div>
                  <Label htmlFor="si-pwd">Password</Label>
                  <Input id="si-pwd" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
                </div>
                <Button type="submit" className="w-full" disabled={loading}>{loading ? "Signing in…" : "Sign in"}</Button>
              </form>
              {import.meta.env.VITE_SHOW_DEMO_CREDENTIALS === "true" && (
                <div className="mt-4 p-3 rounded-md bg-muted border border-border text-xs space-y-1">
                  <div className="font-medium text-foreground mb-1">Demo accounts (password: <code className="text-primary">Demo!2345</code>)</div>
                  <div>admin@nust.edu.pk — Super Admin</div>
                  <div>president@nust.edu.pk — President</div>
                  <div>vp@nust.edu.pk — Vice President</div>
                  <div>accountant@nust.edu.pk — Accountant</div>
                  <div>secretary@nust.edu.pk — Secretary</div>
                  <div>events@nust.edu.pk — Event Manager</div>
                  <div>media@nust.edu.pk — Media Head</div>
                  <div>intern@nust.edu.pk — Intern</div>
                  <div>member@nust.edu.pk — Member</div>
                </div>
              )}
            </TabsContent>
            <TabsContent value="signup">
              <form onSubmit={handleSignUp} className="space-y-3">
                <div>
                  <Label htmlFor="su-name">Full name</Label>
                  <Input id="su-name" required value={name} onChange={(e) => setName(e.target.value)} />
                </div>
                <div>
                  <Label htmlFor="su-email">Email</Label>
                  <Input id="su-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
                <div>
                  <Label htmlFor="su-pwd">Password</Label>
                  <Input id="su-pwd" type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
                </div>
                <Button type="submit" className="w-full" disabled={loading}>{loading ? "Creating…" : "Create account"}</Button>
              </form>
            </TabsContent>
          </Tabs>
        </Card>
      </div>
    </main>
  );
}
