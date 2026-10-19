import * as z from "zod";

export const MAX_PHOTOS = 3;

export const PhotoMediaType = z.enum(["image/jpeg", "image/png"]).meta({ id: "PhotoMediaType" });
export type PhotoMediaType = z.infer<typeof PhotoMediaType>;

export const EncodedPhoto = z
  .strictObject({ media_type: PhotoMediaType, data: z.base64() })
  .meta({ id: "EncodedPhoto" });
export type EncodedPhoto = z.infer<typeof EncodedPhoto>;

// What apps/api sends to apps/ai-engine once the upload is validated
export const DiagnoseRequest = z
  .strictObject({ images: z.array(EncodedPhoto).min(1).max(MAX_PHOTOS) })
  .meta({ id: "DiagnoseRequest" });
export type DiagnoseRequest = z.infer<typeof DiagnoseRequest>;
