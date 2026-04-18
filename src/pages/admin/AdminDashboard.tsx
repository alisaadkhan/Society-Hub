import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Building2, GitPullRequest, Wallet, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";

interface Stats { societies: number; pending: number; budgets: number; logs: number; }

export default function AdminDashboard() {
  const [stats, setStats] = useState<Stats>({ societies: 0, pending: 0, budgets: 0, logs: 0 });

  useEffect(() => {
    (async () => {
      const [a,b,c,d] = await Promise.all([
        supabase.from("societies").select("*", { count: "exact", head: true }),
        supabase.from("societies").select("*", { count: "exact", head: true }).eq("status","PENDING_APPROVAL"),
        supabase.from("budgets").select("*", { count: "exact", head: true }).eq("status","PENDING_ADMIN"),
        supabase.from("audit_logs").select("*", { count: "exact", head: true }),
      ]);
      setStats({ societies: a.count ?? 0, pending: b.count ?? 0, budgets: c.count ?? 0, logs: d.count ?? 0 });
    })();
  }, []);

  const tiles = [
    { label: "Total Societies", value: stats.societies, icon: Building2, to: "/admin/societies", color: "text-primary" },
    { label: "Pending Approvals", value: stats.pending, icon: GitPullRequest, to: "/admin/societies", color: "text-status-pending" },
    { label: "Budgets Awaiting Sanction", value: stats.budgets, icon: Wallet, to: "/admin/budgets", color: "text-accent" },
    { label: "Security Events", value: stats.logs, icon: ShieldCheck, to: "/admin/security", color: "text-status-active" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold">Admin overview</h1>
        <p className="text-muted-foreground mt-1">Cross-university oversight and approvals.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {tiles.map((t) => (
          <Link key={t.label} to={t.to}>
            <Card className="surface-card p-5 hover:border-primary/50 transition-colors">
              <div className="flex items-center justify-between mb-3">
                <div className="text-sm text-muted-foreground">{t.label}</div>
                <t.icon className={`h-5 w-5 ${t.color}`} />
              </div>
              <div className="font-display text-3xl font-bold">{t.value}</div>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
