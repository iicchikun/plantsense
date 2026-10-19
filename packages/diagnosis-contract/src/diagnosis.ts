import * as z from "zod";

export const Likelihood = z.enum(["low", "medium", "high"]).meta({ id: "Likelihood" });
export type Likelihood = z.infer<typeof Likelihood>;

export const HealthVerdict = z
  .enum(["healthy", "unhealthy", "uncertain"])
  .meta({ id: "HealthVerdict" });
export type HealthVerdict = z.infer<typeof HealthVerdict>;

export const SpecialistAgreement = z
  .enum(["agrees", "disagrees", "not_reported"])
  .meta({ id: "SpecialistAgreement" });
export type SpecialistAgreement = z.infer<typeof SpecialistAgreement>;

export const Urgency = z.enum(["now", "this_week", "ongoing"]).meta({ id: "Urgency" });
export type Urgency = z.infer<typeof Urgency>;

export const PlantIdentity = z
  .strictObject({
    common_name: z.string(),
    scientific_name: z.string(),
    confidence: Likelihood,
  })
  .meta({ id: "PlantIdentity" });
export type PlantIdentity = z.infer<typeof PlantIdentity>;

export const Issue = z
  .strictObject({
    name: z.string(),
    likelihood: Likelihood,
    evidence: z.string().describe("What in the photos points to this issue."),
    specialist_agreement: SpecialistAgreement,
  })
  .meta({ id: "Issue" });
export type Issue = z.infer<typeof Issue>;

export const CareAction = z
  .strictObject({ step: z.string(), urgency: Urgency })
  .meta({ id: "CareAction" });
export type CareAction = z.infer<typeof CareAction>;

// Claude fills this through structured output, so it avoids numeric and length constraints
export const Diagnosis = z
  .strictObject({
    is_plant: z.boolean(),
    plant: PlantIdentity,
    health: HealthVerdict,
    summary: z.string().describe("Two or three plain-language sentences for a home gardener."),
    issues: z.array(Issue),
    actions: z.array(CareAction),
    retake_advice: z
      .string()
      .nullable()
      .describe("How to take a better photo, or null when the photos are good enough."),
  })
  .meta({ id: "Diagnosis" });
export type Diagnosis = z.infer<typeof Diagnosis>;
