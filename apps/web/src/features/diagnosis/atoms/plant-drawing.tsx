import { cn } from "@repo/ui/lib/utils";

const LEAF = "M0 0C10-26 40-36 66-26C56 0 28 14 0 0Z";
const LEAVES = [
  { at: "translate(120 122)", fill: "fill-many-tongues", delay: "0s" },
  { at: "translate(120 108) scale(-1 1)", fill: "fill-saltwater-resolve", delay: "0.3s" },
  { at: "translate(120 84) scale(0.85)", fill: "fill-saltwater-resolve", delay: "0.6s" },
  { at: "translate(120 70) scale(-0.8 0.8)", fill: "fill-many-tongues", delay: "0.9s" },
  { at: "translate(120 50) rotate(-52) scale(0.62)", fill: "fill-northbound-gold", delay: "1.2s" },
];

// Decorative plate in the palette; `growing` moves only when motion is welcome
export function PlantDrawing({ className, growing }: { className?: string; growing?: boolean }) {
  return (
    <svg viewBox="0 0 240 190" className={className} aria-hidden>
      <circle cx="172" cy="58" r="40" className="fill-second-sunrise" />
      <path
        d="M120 146V48"
        className="fill-none stroke-code-canvas"
        strokeWidth="4"
        strokeLinecap="round"
      />
      {LEAVES.map(({ at, fill, delay }) => (
        <g key={at} transform={at}>
          <g
            className={cn(growing && "motion-safe:animate-grow")}
            style={growing ? { animationDelay: delay } : undefined}
          >
            <path d={LEAF} className={fill} />
            <path
              d="M4-2C24-10 42-18 58-23"
              className="fill-none stroke-tender-boundaries"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </g>
        </g>
      ))}
      <path d="M88 146H152L144 184H96Z" className="fill-quiet-guilt" />
      <rect x="82" y="138" width="76" height="13" rx="3" className="fill-quiet-guilt" />
      <path d="M86 151H154" className="stroke-second-sunrise" strokeWidth="1.5" />
      <path d="M40 185H200" className="stroke-tender-boundaries" strokeWidth="2" />
    </svg>
  );
}
