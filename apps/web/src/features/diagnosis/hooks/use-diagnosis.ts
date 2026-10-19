import type { DiagnoseResponse } from "@repo/diagnosis-contract";
import { useMutation } from "@tanstack/react-query";
import { browserApi } from "@/lib/api/browser";
import { unwrap } from "@/lib/api/problem";

const toForm = (photos: readonly Blob[]) =>
  photos.reduce((form, blob, i) => {
    form.append("images", blob, `photo-${i + 1}.jpg`);
    return form;
  }, new FormData());

async function diagnose(photos: readonly Blob[]): Promise<DiagnoseResponse> {
  const result = await browserApi.POST("/v1/diagnoses", {
    // Sent as multipart; the generated type models binary parts as strings
    body: toForm(photos) as unknown as { images: string[] },
  });
  return unwrap<DiagnoseResponse>(result);
}

export const useDiagnosis = () => useMutation({ mutationFn: diagnose });
