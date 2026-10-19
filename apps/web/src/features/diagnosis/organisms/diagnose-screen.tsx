"use client";

import { Button, Spinner } from "@repo/ui/atoms";
import { useDiagnosis } from "../hooks/use-diagnosis";
import { usePhotos } from "../hooks/use-photos";
import { DiagnosisResult } from "./diagnosis-result";
import { PhotoPicker } from "./photo-picker";

export function DiagnoseScreen() {
  const { photos, error, add, remove, clear, isFull } = usePhotos();
  const diagnosis = useDiagnosis();

  const startOver = () => {
    clear();
    diagnosis.reset();
  };

  return (
    <div className="flex flex-col gap-6">
      <PhotoPicker
        photos={photos}
        error={error}
        isFull={isFull}
        disabled={diagnosis.isPending || diagnosis.isSuccess}
        onAdd={(files) => void add(files)}
        onRemove={remove}
      />

      {!diagnosis.isSuccess && (
        <Button
          size="lg"
          disabled={photos.length === 0 || diagnosis.isPending}
          onClick={() => diagnosis.mutate(photos.map((p) => p.blob))}
        >
          {diagnosis.isPending ? <Spinner label="Checking your plant" /> : "Check my plant"}
        </Button>
      )}

      <div aria-live="polite" className="flex flex-col gap-6">
        {diagnosis.isPending && (
          <p className="text-center text-sm text-muted-foreground">
            Looking closely. This usually takes 10 to 30 seconds.
          </p>
        )}
        {diagnosis.isError && (
          <p role="alert" className="rounded-md bg-muted p-3 text-sm text-destructive">
            {diagnosis.error.message}
          </p>
        )}
        {diagnosis.isSuccess && <DiagnosisResult result={diagnosis.data} />}
      </div>

      {diagnosis.isSuccess && (
        <Button variant="outline" size="lg" onClick={startOver}>
          Check another plant
        </Button>
      )}
    </div>
  );
}
