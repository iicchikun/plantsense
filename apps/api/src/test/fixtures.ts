import type { DiagnoseResponse } from "@repo/diagnosis-contract";

export const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);

export const jpeg = (name = "leaf.jpg", bytes: Uint8Array = JPEG_BYTES) =>
  new File([bytes], name, { type: "image/jpeg" });

export const diagnoseResponse = (): DiagnoseResponse => ({
  diagnosis: {
    photo_quality: "good",
    is_plant: true,
    plant: { common_name: "Monstera", scientific_name: "Monstera deliciosa", confidence: "high" },
    health: "healthy",
    summary: "Looks healthy.",
    issues: [],
    actions: [],
    retake_advice: null,
  },
  sources: {
    plant_id: { status: "skipped", reason: "No API key configured" },
    plantnet: { status: "skipped", reason: "No API key configured" },
  },
});
