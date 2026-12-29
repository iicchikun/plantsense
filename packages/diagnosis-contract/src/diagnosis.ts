import * as z from "zod";

export const Likelihood = z.enum(["low", "medium", "high"]).meta({ id: "Likelihood" });
export type Likelihood = z.infer<typeof Likelihood>;

export const PhotoQuality = z.enum(["good", "limited", "poor"]).meta({ id: "PhotoQuality" });
export type PhotoQuality = z.infer<typeof PhotoQuality>;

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
    about: z
      .string()
      .nullish()
      .describe("One or two sentences on what this plant is and where it comes from."),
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

export const Toxicity = z
  .enum(["non_toxic", "mildly_toxic", "toxic", "unknown"])
  .meta({ id: "Toxicity" });
export type Toxicity = z.infer<typeof Toxicity>;

export const ToxicityInfo = z
  .strictObject({
    pets: Toxicity,
    people: Toxicity,
    note: z.string().describe("Which parts are harmful and what happens, or why it is unknown."),
  })
  .meta({ id: "ToxicityInfo" });
export type ToxicityInfo = z.infer<typeof ToxicityInfo>;

export const CareGuide = z
  .strictObject({
    light: z.string(),
    water: z.string(),
    soil: z.string(),
    climate: z.string().describe("The temperature and humidity it likes."),
    toxicity: ToxicityInfo,
    tips: z.array(z.string()).describe("Two to four practical tips for this plant."),
  })
  .meta({ id: "CareGuide" });
export type CareGuide = z.infer<typeof CareGuide>;

// Claude fills this through structured output, so it avoids numeric and length constraints
export const Diagnosis = z
  .strictObject({
    // Early in the object, so the model judges the photos before it judges the plant
    photo_quality: PhotoQuality.describe(
      "good: leaf edges and surfaces are sharp. limited: part of the plant can be judged. poor: too blurred, dark or distant to see leaf detail.",
    ),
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
    care: CareGuide.nullish().describe(
      "How to look after this plant; omit only when is_plant is false.",
    ),
  })
  .meta({ id: "Diagnosis" });
export type Diagnosis = z.infer<typeof Diagnosis>;
