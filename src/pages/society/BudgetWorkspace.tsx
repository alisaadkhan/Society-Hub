import { useEffect, useMemo, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { PKRAmount } from "@/components/PKRAmount";
import { StatusBadge } from "@/components/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { ArrowLeft, MessageSquarePlus, Send, Trash2, Plus, CheckCircle2 } from "lucide-react";
import { format } from "date-fns";

export default function BudgetWorkspace() {
  const { id } = useParams<{ id: string }>();
  const { profile, roles, user } = useAuth();
  const [budget, setBudget] = useState<any>(null);
  const [items, setItems] = useState<any[]>([]);
  const [comments, setComments] = useState<any[]>([]);
  const [activeItem, setActiveItem] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [generalDraft, setGeneralDraft] = useState("");

  const isAccountant = roles.includes("ACCOUNTANT");
  const isExecutive = roles.includes("PRESIDENT") || roles.includes("VP");
  const canEditAmounts = isAccountant && budget?.status !== "APPROVED" && budget?.status !== "PENDING_ADMIN";

  const load = async () => {
    if (!id) return;
    const [b, li, c] = await Promise.all([
      supabase.from("budgets").select("*, societies(name)").eq("id", id).maybeSingle(),
      supabase.from("budget_line_items").select("*").eq("budget_id", id).order("created_at"),
      supabase.from("budget_comments").select("*, profiles:user_id(name,email)").eq("budget_id", id).order("created_at"),
    ]);
    setBudget(b.data); setItems(li.data ?? []); setComments(c.data ?? []);
  };
  useEffect(() => { load(); }, [id]);

  const total = useMemo(() => items.reduce((s, i) => s + Number(i.amount || 0), 0), [items]);

  const addItem = async () => {
    if (!id) return;
    const { error } = await supabase.from("budget_line_items").insert({ budget_id: id, description: "New item", amount: 0, category: "General" });
    if (error) return toast.error(error.message);
    load();
  };
  const updateItem = async (lid: string, patch: any) => {
    const { error } = await supabase.from("budget_line_items").update(patch).eq("id", lid);
    if (error) return toast.error(error.message);
    await supabase.from("budgets").update({ total_amount: total }).eq("id", id!);
    load();
  };
  const deleteItem = async (lid: string) => {
    await supabase.from("budget_line_items").delete().eq("id", lid);
    load();
  };

  const recalcTotal = async () => {
    await supabase.from("budgets").update({ total_amount: total }).eq("id", id!);
  };
  useEffect(() => { if (budget && Math.abs(Number(budget.total_amount) - total) > 0.01) recalcTotal(); }, [total]); // eslint-disable-line

  const suggestChange = async (lid: string | null, type: "SUGGESTION" | "REPLY" = "SUGGESTION") => {
    const text = (lid === activeItem ? draft : generalDraft).trim();
    if (!text || !user) return;
    const { error } = await supabase.from("budget_comments").insert({
      budget_id: id, line_item_id: lid, user_id: user.id, comment: text, type,
    });
    if (error) return toast.error(error.message);
    if (isExecutive && budget.status === "DRAFT") {
      await supabase.from("budgets").update({ status: "EXECUTIVE_REVIEW" }).eq("id", id!);
    }
    if (lid === activeItem) setDraft("");
    else setGeneralDraft("");
    setActiveItem(null);
    load();
  };

  const submitToAdmin = async () => {
    const { error } = await supabase.from("budgets").update({ status: "PENDING_ADMIN", total_amount: total }).eq("id", id!);
    if (error) return toast.error(error.message);
    toast.success("Submitted to admin for sanction");
    load();
  };

  const markResolved = async (lid: string) => {
    await supabase.from("budget_line_items").update({ resolved: true }).eq("id", lid);
    if (user) {
      await supabase.from("budget_comments").insert({
        budget_id: id, line_item_id: lid, user_id: user.id, comment: "Marked as resolved.", type: "REPLY",
      });
    }
    load();
  };

  if (!budget) return <div className="text-muted-foreground">Loading…</div>;

  return (
    <div className="space-y-4">
      <Link to="/society/budgets" className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4 mr-1" /> Back to budgets
      </Link>
      <div className="flex items-end justify-between flex-wrap gap-3">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h1 className="font-display text-3xl font-bold">{budget.name}</h1>
            <StatusBadge status={budget.status} />
            <Badge variant="outline">v{budget.version}</Badge>
          </div>
          <p className="text-muted-foreground text-sm">{budget.societies?.name}</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-right">
            <div className="text-xs text-muted-foreground">Total</div>
            <PKRAmount value={total} emphasis className="text-xl" />
          </div>
          {isAccountant && (budget.status === "DRAFT" || budget.status === "EXECUTIVE_REVIEW") && (
            <Button onClick={submitToAdmin}>Submit to Admin <Send className="h-4 w-4 ml-2" /></Button>
          )}
        </div>
      </div>

      {budget.admin_remarks && (
        <Card className="surface-card p-4 border-status-review/40">
          <div className="text-xs text-muted-foreground mb-1">Admin remarks</div>
          <div className="text-sm">{budget.admin_remarks}</div>
        </Card>
      )}

      <div className="grid lg:grid-cols-2 gap-4">
        {/* Left: Line items */}
        <Card className="surface-card p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="font-semibold">Line items</div>
            {canEditAmounts && <Button size="sm" variant="outline" onClick={addItem}><Plus className="h-4 w-4 mr-1" />Add</Button>}
          </div>
          <div className="space-y-2">
            {items.map((it) => {
              const lineComments = comments.filter((c) => c.line_item_id === it.id);
              return (
                <div key={it.id} className={`rounded-lg border p-3 transition-colors ${activeItem === it.id ? "border-primary" : "border-border"}`}>
                  <div className="grid grid-cols-12 gap-2 items-center">
                    <Input className="col-span-6" defaultValue={it.description}
                      onBlur={(e) => e.target.value !== it.description && updateItem(it.id, { description: e.target.value })}
                      disabled={!canEditAmounts} />
                    <Input className="col-span-3" defaultValue={it.category ?? ""}
                      onBlur={(e) => e.target.value !== it.category && updateItem(it.id, { category: e.target.value })}
                      disabled={!canEditAmounts} />
                    <Input className="col-span-3 text-right tabular-nums" type="number" step="1" defaultValue={it.amount}
                      onBlur={(e) => Number(e.target.value) !== Number(it.amount) && updateItem(it.id, { amount: Number(e.target.value) })}
                      disabled={!canEditAmounts} />
                  </div>
                  <div className="flex items-center justify-between mt-2 text-xs">
                    <div className="flex items-center gap-2">
                      <PKRAmount value={it.amount} className="text-muted-foreground" />
                      {it.resolved && <span className="inline-flex items-center gap-1 text-status-active"><CheckCircle2 className="h-3 w-3" />Resolved</span>}
                      {lineComments.length > 0 && <span className="text-muted-foreground">· {lineComments.length} comment{lineComments.length === 1 ? "" : "s"}</span>}
                    </div>
                    <div className="flex gap-1">
                      {(isExecutive || isAccountant) && (
                        <Button size="sm" variant="ghost" className="h-7" onClick={() => { setActiveItem(it.id); setDraft(""); }}>
                          <MessageSquarePlus className="h-3.5 w-3.5 mr-1" />Suggest
                        </Button>
                      )}
                      {isAccountant && lineComments.some((c) => c.type === "SUGGESTION") && !it.resolved && (
                        <Button size="sm" variant="ghost" className="h-7 text-status-active" onClick={() => markResolved(it.id)}>
                          <CheckCircle2 className="h-3.5 w-3.5 mr-1" />Resolve
                        </Button>
                      )}
                      {canEditAmounts && (
                        <Button size="sm" variant="ghost" className="h-7 text-destructive" onClick={() => deleteItem(it.id)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>
                  {activeItem === it.id && (
                    <div className="mt-2 space-y-2">
                      <Textarea placeholder="Suggest a change to this line…" value={draft} onChange={(e) => setDraft(e.target.value)} />
                      <div className="flex justify-end gap-2">
                        <Button size="sm" variant="ghost" onClick={() => setActiveItem(null)}>Cancel</Button>
                        <Button size="sm" onClick={() => suggestChange(it.id)}>Post</Button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
            {items.length === 0 && <div className="text-sm text-muted-foreground py-6 text-center">No line items. {canEditAmounts && "Click Add to begin."}</div>}
          </div>
        </Card>

        {/* Right: Comments */}
        <Card className="surface-card p-4 flex flex-col max-h-[80vh]">
          <div className="font-semibold mb-3">Negotiation thread</div>
          <div className="flex-1 overflow-y-auto space-y-2 mb-3">
            {comments.map((c) => {
              const item = items.find((i) => i.id === c.line_item_id);
              return (
                <div key={c.id} className={`rounded-lg p-3 text-sm ${c.type === "REPLY" ? "bg-muted/40" : "bg-status-review/10 border border-status-review/30"}`}>
                  <div className="flex items-center justify-between mb-1 text-xs">
                    <div className="font-medium">{c.profiles?.name ?? c.profiles?.email}</div>
                    <div className="text-muted-foreground">{format(new Date(c.created_at), "PPp")}</div>
                  </div>
                  {item && <div className="text-xs text-muted-foreground mb-1">on: {item.description}</div>}
                  <div>{c.comment}</div>
                </div>
              );
            })}
            {comments.length === 0 && <div className="text-sm text-muted-foreground py-6 text-center">No comments yet</div>}
          </div>
          {(isExecutive || isAccountant) && (
            <div className="space-y-2 border-t border-border pt-3">
              <Textarea placeholder="Add a general comment…" value={generalDraft} onChange={(e) => setGeneralDraft(e.target.value)} />
              <Button size="sm" className="w-full" onClick={() => suggestChange(null, isExecutive ? "SUGGESTION" : "REPLY")}>
                <Send className="h-4 w-4 mr-2" />Post comment
              </Button>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
