import { Button } from "@repo/ui/atoms";
import { XIcon } from "@repo/ui/icons";

type PhotoThumbProps = { src: string; index: number; onRemove: () => void; disabled?: boolean };

export function PhotoThumb({ src, index, onRemove, disabled }: PhotoThumbProps) {
  return (
    <li className="relative aspect-square overflow-hidden rounded-md bg-muted">
      {/* Local object URL; next/image cannot optimise it */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={`Photo ${index + 1}`} className="size-full object-cover" />
      <Button
        variant="outline"
        size="icon"
        aria-label={`Remove photo ${index + 1}`}
        className="absolute top-1.5 right-1.5 size-9 bg-background/90"
        onClick={onRemove}
        disabled={disabled}
      >
        <XIcon aria-hidden />
      </Button>
    </li>
  );
}
