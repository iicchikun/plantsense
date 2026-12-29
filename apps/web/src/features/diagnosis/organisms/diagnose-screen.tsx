"use client";

import { Button, Spinner } from "@repo/ui/atoms";
import { cn } from "@repo/ui/lib/utils";
import Link from "next/link";
import { useState } from "react";
import { useDiagnosis } from "../hooks/use-diagnosis";
import { usePhotos } from "../hooks/use-photos";
import { errorMessage } from "../lib/error-message";
import { PlantDrawing } from "../atoms/plant-drawing";
import { WaitStatus } from "../molecules/wait-status";
import { DiagnosisResult } from "./diagnosis-result";
import { ExampleResult } from "./example-result";
import { PhotoPicker } from "./photo-picker";

export function DiagnoseScreen() {
  const { photos, error, add, remove, clear, isFull } = usePhotos();
  const diagnosis = useDiagnosis();
  const [retakeAdvice, setRetakeAdvice] = useState<string | null>(null);
  const [showExample, setShowExample] = useState(false);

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

  if (showExample) return <ExampleResult onClose={() => setShowExample(false)} />;

  if (diagnosis.isSuccess) {
    return (
      <div className="flex flex-col gap-6">
        <DiagnosisResult
          result={diagnosis.data}
          photoUrls={photos.map((p) => p.previewUrl)}
          onRetake={retake}
        />
        <Button variant="outline" size="lg" className="lg:self-center" onClick={startOver}>
          Check another plant
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 lg:my-auto lg:grid lg:grid-cols-2 lg:items-center lg:gap-14">
      <div
        className={cn(
          "flex flex-col items-center gap-2 text-center",
          // Phones need the room once there are photos; wide screens have it
          photos.length > 0 && "hidden lg:flex",
        )}
      >
        <PlantDrawing className="h-39 lg:h-72" growing={diagnosis.isPending} />
        <p className="font-serif text-3xl leading-tight font-medium text-balance lg:text-4xl">
          What is your plant telling you?
        </p>
        <p className="text-balance text-muted-foreground">
          Add a photo to learn its name, how it&apos;s doing and how to care for it.
        </p>
      </div>
      <div className="flex flex-col gap-6">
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
          {(photos.length === 0 || diagnosis.isError) && (
            <Button variant="outline" size="lg" onClick={() => setShowExample(true)}>
              Try an example
            </Button>
          )}
          {diagnosis.isPending ? (
            <WaitStatus onCancel={diagnosis.cancel} />
          ) : (
            <p className="text-center text-xs text-muted-foreground">
              Your photos go to Google&apos;s AI, which may use them to improve its products, and to
              Pl@ntNet. Please leave people out of the picture.{" "}
              <Link href="/privacy" className="font-medium underline underline-offset-4">
                Privacy
              </Link>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
