export function formatPKR(value: number | string | null | undefined): string {
  const n = typeof value === "string" ? Number(value) : (value ?? 0);
  if (!isFinite(n as number)) return "₨ 0";
  return "₨ " + new Intl.NumberFormat("en-PK", { maximumFractionDigits: 0 }).format(n as number);
}

export function currentFiscalYear(d = new Date()): string {
  // Pakistan fiscal year: July - June
  const y = d.getFullYear();
  const m = d.getMonth();
  return m >= 6 ? `${y}-${y + 1}` : `${y - 1}-${y}`;
}
