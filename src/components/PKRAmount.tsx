import { formatPKR } from "@/lib/format";
import { cn } from "@/lib/utils";

interface Props {
  value: number | string | null | undefined;
  className?: string;
  emphasis?: boolean;
}

export const PKRAmount = ({ value, className, emphasis }: Props) => (
  <span className={cn("tabular-nums", emphasis && "font-semibold text-foreground", className)}>
    {formatPKR(value)}
  </span>
);
