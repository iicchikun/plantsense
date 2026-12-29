import { MAX_PHOTOS } from "@repo/diagnosis-contract";
import { buttonVariants } from "@repo/ui/atoms";
import { CameraIcon, ImagesIcon } from "@repo/ui/icons";
import { cn } from "@repo/ui/lib/utils";
import { useState, type ChangeEvent, type DragEvent, type ReactNode } from "react";
import type { Photo } from "../hooks/use-photos";
import { PhotoThumb } from "../molecules/photo-thumb";
import { PhotoTips } from "../molecules/photo-tips";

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
  primary = false,
  className,
  disabled,
  onAdd,
}: {
  label: string;
  icon: ReactNode;
  capture?: "environment";
  primary?: boolean;
  className?: string;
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
        buttonVariants({ variant: primary ? "primary" : "outline", size: "lg" }),
        "flex-1 cursor-pointer has-disabled:pointer-events-none has-disabled:opacity-50 has-focus-visible:ring-3 has-focus-visible:ring-ring/70",
        className,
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
  const [isDropping, setIsDropping] = useState(false);
  const isEmpty = photos.length === 0;
  const canAdd = !disabled && !isFull;

  const onDrop = (e: DragEvent) => {
    // Without this the browser would leave the page and open the file
    e.preventDefault();
    setIsDropping(false);
    if (canAdd) onAdd(e.dataTransfer.files);
  };

  return (
    <section
      aria-labelledby="photos-heading"
      className={cn(
        "flex flex-col gap-3 lg:rounded-lg lg:border-2 lg:border-dashed lg:p-5",
        isDropping && canAdd && "lg:border-primary lg:bg-muted",
      )}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDropping(true);
      }}
      onDragLeave={() => setIsDropping(false)}
      onDrop={onDrop}
    >
      <div className="flex items-baseline justify-between">
        <h2 id="photos-heading" className="font-serif text-xl font-medium">
          Your photos
        </h2>
        <span className="text-sm text-muted-foreground">
          {photos.length} of {MAX_PHOTOS}
        </span>
      </div>
      {!isEmpty ? (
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
        <PhotoTips />
      )}
      <div className="flex gap-2">
        <PickButton
          label="Take photo"
          icon={<CameraIcon aria-hidden />}
          capture="environment"
          primary={isEmpty}
          className="pointer-fine:hidden"
          disabled={!canAdd}
          onAdd={onAdd}
        />
        <PickButton
          label="Choose"
          icon={<ImagesIcon aria-hidden />}
          className={cn(
            isEmpty &&
              "pointer-fine:border-transparent pointer-fine:bg-primary pointer-fine:text-primary-foreground pointer-fine:hover:bg-primary-hover",
          )}
          disabled={!canAdd}
          onAdd={onAdd}
        />
      </div>
      {canAdd && (
        <p className="hidden text-center text-sm text-muted-foreground lg:pointer-fine:block">
          or drop photos here
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
