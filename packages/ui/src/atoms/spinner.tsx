import { Loader2Icon } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "../lib/utils";

export type SpinnerProps = Omit<ComponentProps<"span">, "children"> & {
  /** Announced to screen readers */
  label?: string;
};

// shadcn base-nova Spinner icon inside a status region that carries the label
export function Spinner({ className, label = "Loading", ...props }: SpinnerProps) {
  return (
    <span
      data-slot="spinner"
      role="status"
      className={cn("inline-flex items-center", className)}
      {...props}
    >
      <Loader2Icon className="size-5 motion-safe:animate-spin" aria-hidden />
      <span className="sr-only">{label}</span>
    </span>
  );
}
