import * as z from "zod";
import { Diagnosis } from "./diagnosis.js";
import { SpecialistSources } from "./sources.js";

export const DiagnoseResponse = z
  .strictObject({
    diagnosis: Diagnosis,
    sources: SpecialistSources,
  })
  .meta({ id: "DiagnoseResponse" });
export type DiagnoseResponse = z.infer<typeof DiagnoseResponse>;
