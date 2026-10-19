import { MAX_PHOTOS } from "@repo/diagnosis-contract";
import { buttonVariants } from "@repo/ui/atoms";
import { CameraIcon, ImagesIcon } from "@repo/ui/icons";
import { cn } from "@repo/ui/lib/utils";
import type { ChangeEvent, ReactNode } from "react";
import type { Photo } from "../hooks/use-photos";
import { PhotoThumb } from "../molecules/photo-thumb";

type PhotoPickerProps = {
  photos: readonly Photo[];
  error: string | null;
  isFull: boolean;
  disabled: boolean;
  onAdd: (files: FileList | null) => void;
  onRemove: (id: string) => void;
};

// iOS converts HEIC to JPEG when HEIC is not listed
const ACCEPT = "image/jpeg,image/png";

// A label wraps each input so the whole pill is the tap target
function PickButton({
  label,
  icon,
  capture,
  disabled,
  onAdd,
}: {
  label: string;
  icon: ReactNode;
  capture?: "environment";
  disabled: boolean;
  onAdd: (files: FileList | null) => void;
}) {
  const onChange = (e: ChangeEvent<HTMLInputElement>) => {
    onAdd(e.currentTarget.files);
    e.currentTarget.value = "";
  };
  return (
    <label
      className={cn(
        buttonVariants({ variant: "outline", size: "lg" }),
        "flex-1 cursor-pointer has-disabled:pointer-events-none has-disabled:opacity-50 has-focus-visible:ring-3 has-focus-visible:ring-ring/40",
      )}
    >
      {icon}
      {label}
      <input
        type="file"
        accept={ACCEPT}
        multiple={!capture}
        capture={capture}
        disabled={disabled}
        onChange={onChange}
        className="sr-only"
      />
    </label>
  );
}

export function PhotoPicker({
  photos,
  error,
  isFull,
  disabled,
  onAdd,
  onRemove,
}: PhotoPickerProps) {
  return (
    <section aria-labelledby="photos-heading" className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between">
        <h2 id="photos-heading" className="font-medium">
          Your photos
        </h2>
        <span className="text-sm text-muted-foreground">
          {photos.length} of {MAX_PHOTOS}
        </span>
      </div>
      {photos.length > 0 ? (
        <ul className="grid grid-cols-3 gap-2">
          {photos.map((photo, i) => (
            <PhotoThumb
              key={photo.id}
              src={photo.previewUrl}
              index={i}
              onRemove={() => onRemove(photo.id)}
              disabled={disabled}
            />
          ))}
        </ul>
      ) : (
        <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
          Add a close-up of the problem and one of the whole plant, in daylight if you can.
        </p>
      )}
      <div className="flex gap-2">
        <PickButton
          label="Take photo"
          icon={<CameraIcon aria-hidden />}
          capture="environment"
          disabled={disabled || isFull}
          onAdd={onAdd}
        />
        <PickButton
          label="Choose"
          icon={<ImagesIcon aria-hidden />}
          disabled={disabled || isFull}
          onAdd={onAdd}
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
