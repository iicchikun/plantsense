"use client";

import { Button, Spinner } from "@repo/ui/atoms";
import { useState } from "react";
import { useDiagnosis } from "../hooks/use-diagnosis";
import { usePhotos } from "../hooks/use-photos";
import { errorMessage } from "../lib/error-message";
import { PlantDrawing } from "../atoms/plant-drawing";
import { WaitStatus } from "../molecules/wait-status";
import { DiagnosisResult } from "./diagnosis-result";
import { PhotoPicker } from "./photo-picker";

export function DiagnoseScreen() {
  const { photos, error, add, remove, clear, isFull } = usePhotos();
  const diagnosis = useDiagnosis();
  const [retakeAdvice, setRetakeAdvice] = useState<string | null>(null);

  // Keeps the photos, so a better one adds to them instead of starting over
  const retake = () => {
    setRetakeAdvice(diagnosis.data?.diagnosis.retake_advice ?? null);
    diagnosis.reset();
  };

  const startOver = () => {
    clear();
    setRetakeAdvice(null);
    diagnosis.reset();
  };

  if (diagnosis.isSuccess) {
    return (
      <div className="flex flex-col gap-6">
        <DiagnosisResult
          result={diagnosis.data}
          photoUrls={photos.map((p) => p.previewUrl)}
          onRetake={retake}
        />
        <Button variant="outline" size="lg" onClick={startOver}>
          Check another plant
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {photos.length === 0 && (
        <div className="flex flex-col items-center gap-2 text-center">
          <PlantDrawing className="h-48" />
          <p className="font-serif text-3xl leading-tight font-medium text-balance">
            What is your plant telling you?
          </p>
          <p className="text-muted-foreground">
            Take a photo to learn its name, how it&apos;s doing and how to care for it.
          </p>
        </div>
      )}
      {retakeAdvice && (
        <p className="rounded-md bg-muted p-3 text-sm">
          <span className="font-medium">What would help: </span>
          {retakeAdvice}
          {isFull && " Remove a photo to make room."}
        </p>
      )}
      <PhotoPicker
        photos={photos}
        error={error}
        isFull={isFull}
        disabled={diagnosis.isPending}
        onAdd={(files) => void add(files)}
        onRemove={remove}
      />

      {diagnosis.isError && (
        <p role="alert" className="rounded-md bg-muted p-3 text-sm text-destructive">
          {errorMessage(diagnosis.error)}
        </p>
      )}

      <div className="flex flex-col gap-2">
        {photos.length > 0 && (
          <Button
            size="lg"
            disabled={diagnosis.isPending}
            onClick={() => diagnosis.mutate(photos.map((p) => p.blob))}
          >
            {diagnosis.isPending && <Spinner label="Checking your plant" />}
            {!diagnosis.isPending && (diagnosis.isError ? "Try again" : "Check my plant")}
          </Button>
        )}
        {diagnosis.isPending ? (
          <WaitStatus onCancel={diagnosis.cancel} />
        ) : (
          <p className="text-center text-xs text-muted-foreground">
            Your photos are sent to outside AI and plant identification services to be checked.
            PlantSense doesn&apos;t keep them. Please leave people out of the picture.
          </p>
        )}
      </div>
    </div>
  );
}
