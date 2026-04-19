import { cn } from "@/lib/utils";

const MAP: Record<string, { label: string; cls: string }> = {
  PENDING_APPROVAL: { label: "Pending Approval", cls: "bg-status-pending/15 text-status-pending border-status-pending/40" },
  ACTIVE:           { label: "Active",           cls: "bg-status-active/15 text-status-active border-status-active/40" },
  SUSPENDED:        { label: "Suspended",        cls: "bg-status-rejected/15 text-status-rejected border-status-rejected/40" },
  PENDING:          { label: "Pending",          cls: "bg-status-pending/15 text-status-pending border-status-pending/40" },
  APPROVED:         { label: "Approved",         cls: "bg-status-active/15 text-status-active border-status-active/40" },
  REJECTED:         { label: "Rejected",         cls: "bg-status-rejected/15 text-status-rejected border-status-rejected/40" },
  DRAFT:            { label: "Draft",            cls: "bg-muted text-muted-foreground border-border" },
  EXECUTIVE_REVIEW: { label: "Executive Review", cls: "bg-status-review/15 text-status-review border-status-review/40" },
  PENDING_ADMIN:    { label: "Pending Admin",    cls: "bg-status-pending/15 text-status-pending border-status-pending/40" },
  PROPOSED:         { label: "Proposed",         cls: "bg-status-review/15 text-status-review border-status-review/40" },
  COMPLETED:        { label: "Completed",        cls: "bg-status-active/15 text-status-active border-status-active/40" },
  CANCELLED:        { label: "Cancelled",        cls: "bg-status-rejected/15 text-status-rejected border-status-rejected/40" },
  TODO:             { label: "To Do",            cls: "bg-muted text-muted-foreground border-border" },
  IN_PROGRESS:      { label: "In Progress",      cls: "bg-status-review/15 text-status-review border-status-review/40" },
  DONE:             { label: "Done",             cls: "bg-status-active/15 text-status-active border-status-active/40" },
  LOW:              { label: "Low",              cls: "bg-muted text-muted-foreground border-border" },
  MEDIUM:           { label: "Medium",           cls: "bg-status-pending/15 text-status-pending border-status-pending/40" },
  HIGH:             { label: "High",             cls: "bg-status-rejected/15 text-status-rejected border-status-rejected/40" },
};

export const StatusBadge = ({ status, className }: { status: string; className?: string }) => {
  const cfg = MAP[status] ?? { label: status, cls: "bg-muted text-muted-foreground border-border" };
  return (
    <span className={cn("inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium", cfg.cls, className)}>
      {cfg.label}
    </span>
  );
};
