import { LeafIcon, SproutIcon, SunIcon } from "@repo/ui/icons";

const TIPS = [
  { icon: LeafIcon, title: "Close-up", text: "of the problem", tone: "bg-second-sunrise" },
  { icon: SproutIcon, title: "Whole plant", text: "with its pot", tone: "bg-tender-boundaries" },
  { icon: SunIcon, title: "Daylight", text: "no flash", tone: "bg-northbound-gold" },
] as const;

export function PhotoTips() {
  return (
    <ul className="grid grid-cols-3 gap-2" aria-label="Photos that work best">
      {TIPS.map(({ icon: Icon, title, text, tone }) => (
        <li
          key={title}
          className="flex flex-col items-center gap-1 rounded-lg border bg-background px-1 py-3 text-center"
        >
          <span
            className={`mb-1 grid size-11 place-items-center rounded-full text-deep-water-prayer ${tone}`}
          >
            <Icon className="size-5" aria-hidden />
          </span>
          <span className="text-sm font-medium">{title}</span>
          <span className="text-xs text-muted-foreground">{text}</span>
        </li>
      ))}
    </ul>
  );
}
