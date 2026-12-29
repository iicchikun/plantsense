import { ChevronDownIcon } from "@repo/ui/icons";
import type { ReactNode } from "react";

type DisclosureProps = { icon?: ReactNode; title: ReactNode; children: ReactNode };

export function Disclosure({ icon, title, children }: DisclosureProps) {
  return (
    <details className="group border-b last:border-b-0">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-3 py-2 font-medium [&::-webkit-details-marker]:hidden">
        {icon}
        <span className="flex-1">{title}</span>
        <ChevronDownIcon
          className="size-5 shrink-0 text-muted-foreground group-open:rotate-180"
          aria-hidden
        />
      </summary>
      <div className="px-3 pb-4 text-sm">{children}</div>
    </details>
  );
}
