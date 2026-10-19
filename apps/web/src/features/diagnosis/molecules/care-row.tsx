import type { ReactNode } from "react";

type CareRowProps = { icon: ReactNode; label: string; children: ReactNode };

export function CareRow({ icon, label, children }: CareRowProps) {
  return (
    <div className="flex gap-3">
      <span className="mt-0.5 text-primary [&_svg]:size-5" aria-hidden>
        {icon}
      </span>
      <div className="flex flex-col gap-0.5">
        <dt className="text-sm font-medium">{label}</dt>
        <dd className="text-sm text-muted-foreground">{children}</dd>
      </div>
    </div>
  );
}
