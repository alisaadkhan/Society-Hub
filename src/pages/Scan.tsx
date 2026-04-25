import { useEffect, useRef, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { Html5Qrcode } from "html5-qrcode";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { CheckCircle2, XCircle, ScanLine, ArrowLeft } from "lucide-react";

type Result = { ok: boolean; message: string };

export default function Scan() {
  const [params] = useSearchParams();
  const tokenFromUrl = params.get("token");
  const containerRef = useRef<HTMLDivElement>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const [continuous, setContinuous] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const lastSubmittedRef = useRef<string | null>(null);

  const submit = async (token: string) => {
    if (lastSubmittedRef.current === token) return;
    lastSubmittedRef.current = token;
    setTimeout(() => { if (lastSubmittedRef.current === token) lastSubmittedRef.current = null; }, 3000);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        setResult({ ok: false, message: "Please log in to check in." });
        return;
      }
      const res = await fetch(`https://${import.meta.env.VITE_SUPABASE_PROJECT_ID}.functions.supabase.co/mark-attendance`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ qr_token: token }),
      });
      const j = await res.json();
      if (!res.ok) setResult({ ok: false, message: j.error ?? "Failed" });
      else if (j.already) setResult({ ok: true, message: `Already checked in for "${j.event}"` });
      else setResult({ ok: true, message: `Checked in to "${j.event}"` });
    } catch (e) {
      setResult({ ok: false, message: String(e) });
    }
  };

  useEffect(() => {
    if (tokenFromUrl) submit(tokenFromUrl);
  }, [tokenFromUrl]);

  const start = async () => {
    if (!containerRef.current) return;
    const id = "qr-region";
    if (!document.getElementById(id)) {
      const el = document.createElement("div");
      el.id = id;
      containerRef.current.appendChild(el);
    }
    const scanner = new Html5Qrcode(id);
    scannerRef.current = scanner;
    setScanning(true); setResult(null);
    try {
      await scanner.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        async (decoded) => {
          await submit(decoded);
          if (!continuous) await stop();
        },
        () => { /* ignore per-frame errors */ },
      );
    } catch (e: any) {
      setScanning(false);
      setResult({ ok: false, message: e?.message ?? "Camera error" });
    }
  };

  const stop = async () => {
    try { await scannerRef.current?.stop(); await scannerRef.current?.clear(); } catch (e) { /* ignore */ }
    scannerRef.current = null;
    setScanning(false);
  };

  useEffect(() => () => { stop(); }, []);

  return (
    <div className="min-h-screen p-4 max-w-md mx-auto space-y-4">
      <Link to="/" className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4 mr-1" />Back</Link>
      <div>
        <h1 className="font-display text-3xl font-bold">Check-in</h1>
        <p className="text-muted-foreground text-sm mt-1">Scan an event QR code to check in.</p>
      </div>

      <Card className="surface-card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Switch id="continuous" checked={continuous} onCheckedChange={setContinuous} />
            <Label htmlFor="continuous" className="text-sm">Continuous scan</Label>
          </div>
          {!scanning ? (
            <Button onClick={start}><ScanLine className="h-4 w-4 mr-2" />Start camera</Button>
          ) : (
            <Button variant="outline" onClick={stop}>Stop</Button>
          )}
        </div>
        <div ref={containerRef} className="rounded-lg overflow-hidden bg-black/40 min-h-[260px] flex items-center justify-center">
          {!scanning && <div className="text-sm text-muted-foreground p-6 text-center">Camera will appear here</div>}
        </div>
      </Card>

      {result && (
        <Card className={`surface-card p-5 flex items-center gap-3 ${result.ok ? "border-status-active/40" : "border-status-rejected/40"}`}>
          {result.ok ? <CheckCircle2 className="h-8 w-8 text-status-active" /> : <XCircle className="h-8 w-8 text-status-rejected" />}
          <div className="font-medium">{result.message}</div>
        </Card>
      )}
    </div>
  );
}
