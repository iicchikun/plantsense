import { ApiProblem } from "@/lib/api/problem";

const BY_CODE: Record<string, string> = {
  rate_limited: "You've reached the limit for now. Please try again in an hour.",
  daily_limit_reached:
    "PlantSense has used up today's free checks. Please come back tomorrow, or try the example.",
  region_unavailable:
    "Plant checks aren't available in the EU, UK or Switzerland yet. You can still try the example.",
  photo_too_large: "One of the photos is too large. Try a smaller one.",
  upload_too_large: "The photos are too large together. Try fewer photos.",
  unsupported_photo: "One of the files isn't a JPEG or PNG photo. Swap it and try again.",
  llm_refused: "We couldn't check these photos. Try different ones that show only the plant.",
};

// What a person can do next; the technical reason stays in the logs
export function errorMessage(error: Error): string {
  if (!(error instanceof ApiProblem)) {
    return "We couldn't connect. Check your internet and try again.";
  }
  return (
    BY_CODE[error.code ?? ""] ??
    "Something went wrong on our side. Your photos are still here, so please try again in a minute."
  );
}
