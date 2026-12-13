import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";

export function MoreDetails({
  children,
  label = "Ver más",
}: {
  children: ReactNode;
  label?: string;
}) {
  return (
    <details className="more-details group border-t border-border py-4">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-foreground">
        {label}
        <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" />
      </summary>
      <div className="space-y-6 pt-5">{children}</div>
    </details>
  );
}
