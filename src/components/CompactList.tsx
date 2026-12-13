import { Children, type ReactNode } from "react";
import { MoreDetails } from "@/components/MoreDetails";
import { splitVisibleItems } from "@/lib/visible-items";

export function CompactList({ children }: { children: ReactNode }) {
  const { visible, remaining } = splitVisibleItems(Children.toArray(children));
  return (
    <div className="space-y-3">
      {visible}
      {remaining.length > 0 && <MoreDetails>{remaining}</MoreDetails>}
    </div>
  );
}
