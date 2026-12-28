import type { DiagnoseResponse } from "@repo/diagnosis-contract";
import { useMutation } from "@tanstack/react-query";
import { useRef } from "react";
import { browserApi } from "@/lib/api/browser";
import { unwrap } from "@/lib/api/problem";

const toForm = (photos: readonly Blob[]) =>
  photos.reduce((form, blob, i) => {
    form.append("images", blob, `photo-${i + 1}.jpg`);
    return form;
  }, new FormData());

async function diagnose(photos: readonly Blob[], signal: AbortSignal): Promise<DiagnoseResponse> {
  const result = await browserApi.POST("/v1/diagnoses", {
    // Sent as multipart; the generated type models binary parts as strings
    body: toForm(photos) as unknown as { images: string[] },
    signal,
  });
  return unwrap<DiagnoseResponse>(result);
}

export function useDiagnosis() {
  const controller = useRef<AbortController | null>(null);
  const mutation = useMutation({
    mutationFn: (photos: readonly Blob[]) => {
      controller.current = new AbortController();
      return diagnose(photos, controller.current.signal);
    },
  });
  const cancel = () => {
    controller.current?.abort();
    mutation.reset();
  };
  return { ...mutation, cancel };
}
