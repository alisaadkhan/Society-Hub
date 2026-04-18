import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PKRAmount } from "@/components/PKRAmount";
import { toast } from "sonner";
import { FileDown, FileSpreadsheet } from "lucide-react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import { currentFiscalYear } from "@/lib/format";
import { format } from "date-fns";

export default function FiscalReports() {
  const { profile } = useAuth();
  const [society, setSociety] = useState<any>(null);
  const [rows, setRows] = useState<any[]>([]);
  const [fy, setFy] = useState(currentFiscalYear());

  useEffect(() => {
    if (!profile?.society_id) return;
    supabase.from("societies").select("*").eq("id", profile.society_id).maybeSingle().then(({ data }) => setSociety(data));
    supabase.from("transactions").select("*").eq("society_id", profile.society_id).eq("fiscal_year", fy).order("occurred_at")
      .then(({ data }) => setRows(data ?? []));
  }, [profile?.society_id, fy]);

  const credits = rows.filter((r) => r.type === "CREDIT").reduce((s, r) => s + Number(r.amount), 0);
  const debits = rows.filter((r) => r.type === "DEBIT").reduce((s, r) => s + Number(r.amount), 0);
  const net = credits - debits;

  const generatePDF = async () => {
    const doc = new jsPDF();
    doc.setFontSize(18); doc.text("Annual Fiscal Report", 14, 18);
    doc.setFontSize(11);
    doc.text(`Society: ${society?.name ?? ""}`, 14, 28);
    doc.text(`Fiscal Year: ${fy}`, 14, 34);
    doc.text(`Generated: ${format(new Date(), "PPp")}`, 14, 40);

    autoTable(doc, {
      startY: 48,
      head: [["Date","Description","Type","Amount (PKR)"]],
      body: rows.map((t) => [format(new Date(t.occurred_at), "yyyy-MM-dd"), t.description, t.type, Number(t.amount).toLocaleString("en-PK")]),
    });

    const finalY = (doc as any).lastAutoTable.finalY + 10;
    doc.text(`Total Credits: PKR ${credits.toLocaleString("en-PK")}`, 14, finalY);
    doc.text(`Total Debits:  PKR ${debits.toLocaleString("en-PK")}`, 14, finalY + 6);
    doc.setFont(undefined, "bold");
    doc.text(`Net Balance:   PKR ${net.toLocaleString("en-PK")}`, 14, finalY + 14);

    const filename = `annual-report-${society?.name?.replace(/\s+/g,"_") ?? "society"}-${fy}.pdf`;
    doc.save(filename);

    // Notify admin via audit log
    await supabase.from("audit_logs").insert({
      user_id: profile?.id, user_email: profile?.email,
      action: "ANNUAL_REPORT_GENERATED",
      metadata: { society_id: profile?.society_id, fiscal_year: fy, net, filename },
    });
    toast.success("Report generated and admin notified");
  };

  const generateXLSX = () => {
    const ws = XLSX.utils.aoa_to_sheet([
      ["Annual Fiscal Report"], [`Society: ${society?.name ?? ""}`], [`Fiscal Year: ${fy}`], [],
      ["Date","Description","Type","Amount (PKR)"],
      ...rows.map((t) => [format(new Date(t.occurred_at), "yyyy-MM-dd"), t.description, t.type, Number(t.amount)]),
      [], ["", "Total Credits", "", credits],
      ["", "Total Debits", "", debits],
      ["", "Net Balance", "", net],
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Annual Report");
    XLSX.writeFile(wb, `annual-report-${fy}.xlsx`);
    toast.success("XLSX report exported");
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold">Fiscal Reports</h1>
        <p className="text-muted-foreground mt-1">Generate read-only annual statements in PDF or XLSX.</p>
      </div>

      <Card className="surface-card p-5 space-y-4">
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">Fiscal year:</span>
          <input value={fy} onChange={(e) => setFy(e.target.value)} className="px-3 py-1 rounded-md bg-input border border-border text-sm" />
        </div>
        <div className="grid grid-cols-3 gap-4">
          <div className="rounded-lg border border-border p-4">
            <div className="text-xs text-muted-foreground mb-1">Total Credits</div>
            <PKRAmount value={credits} emphasis className="text-xl text-status-active" />
          </div>
          <div className="rounded-lg border border-border p-4">
            <div className="text-xs text-muted-foreground mb-1">Total Debits</div>
            <PKRAmount value={debits} emphasis className="text-xl text-destructive" />
          </div>
          <div className="rounded-lg border border-border p-4">
            <div className="text-xs text-muted-foreground mb-1">Net Balance</div>
            <PKRAmount value={net} emphasis className={`text-xl ${net >= 0 ? "text-status-active" : "text-destructive"}`} />
          </div>
        </div>
        <div className="flex gap-2 pt-2">
          <Button onClick={generatePDF}><FileDown className="h-4 w-4 mr-2" />Generate PDF</Button>
          <Button variant="outline" onClick={generateXLSX}><FileSpreadsheet className="h-4 w-4 mr-2" />Generate XLSX</Button>
        </div>
      </Card>
    </div>
  );
}
