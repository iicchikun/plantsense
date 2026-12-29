// Matches app/icon.svg
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <rect width="64" height="64" rx="14" className="fill-quiet-guilt" />
      <path
        d="M32 54V26"
        className="fill-none stroke-tender-boundaries"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path d="M32 36C14 36 9 24 10 13c13 0 22 8 22 23z" className="fill-second-sunrise" />
      <path d="M32 30C32 16 41 9 54 9c0 13-8 21-22 21z" className="fill-northbound-gold" />
    </svg>
  );
}
