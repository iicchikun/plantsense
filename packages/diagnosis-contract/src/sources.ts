import * as z from "zod";

const probability = () => z.number().min(0).max(1);

export const SpeciesCandidate = z
  .strictObject({
    scientific_name: z.string(),
    common_names: z.array(z.string()),
    probability: probability(),
  })
  .meta({ id: "SpeciesCandidate" });
export type SpeciesCandidate = z.infer<typeof SpeciesCandidate>;

export const DiseaseCandidate = z
  .strictObject({
    name: z.string(),
    probability: probability(),
    description: z.string().nullable(),
    treatment: z.record(z.string(), z.array(z.string())).nullable(),
  })
  .meta({ id: "DiseaseCandidate" });
export type DiseaseCandidate = z.infer<typeof DiseaseCandidate>;

// Plant.id's 1 (dry) to 3 (wet) scale for the soil moisture a species prefers
export const WateringRange = z
  .strictObject({ min: z.int().min(1).max(3), max: z.int().min(1).max(3) })
  .meta({ id: "WateringRange" });
export type WateringRange = z.infer<typeof WateringRange>;

// Care facts Plant.id holds for its top species; each may be missing
export const PlantIdCare = z
  .strictObject({
    wiki_url: z.string().nullable(),
    watering: WateringRange.nullable(),
    best_watering: z.string().nullable(),
    best_light_condition: z.string().nullable(),
    best_soil_type: z.string().nullable(),
    toxicity: z.string().nullable(),
    propagation_methods: z.array(z.string()),
  })
  .meta({ id: "PlantIdCare" });
export type PlantIdCare = z.infer<typeof PlantIdCare>;

export const PlantIdEvidence = z
  .strictObject({
    is_plant_probability: probability(),
    is_healthy_probability: probability(),
    species: z.array(SpeciesCandidate),
    diseases: z.array(DiseaseCandidate),
    care: PlantIdCare.nullish(),
  })
  .meta({ id: "PlantIdEvidence" });
export type PlantIdEvidence = z.infer<typeof PlantIdEvidence>;

// Care facts from the Perenual plant database, looked up by species name (it never sees photos)
export const PerenualCare = z
  .strictObject({
    species_id: z.int().positive(),
    common_name: z.string(),
    scientific_name: z.string(),
    watering: z.string().nullable(),
    watering_interval: z.string().nullable(),
    sunlight: z.array(z.string()),
    care_level: z.string().nullable(),
    indoor: z.boolean().nullable(),
    poisonous_to_pets: z.boolean().nullable(),
    poisonous_to_humans: z.boolean().nullable(),
    description: z.string().nullable(),
  })
  .meta({ id: "PerenualCare" });
export type PerenualCare = z.infer<typeof PerenualCare>;

export const PlantNetEvidence = z
  .strictObject({
    species: z.array(SpeciesCandidate),
  })
  .meta({ id: "PlantNetEvidence" });
export type PlantNetEvidence = z.infer<typeof PlantNetEvidence>;

// A specialist that was not configured or did not answer never fails the diagnosis
export const NotRunStatus = z.enum(["skipped", "failed"]).meta({ id: "NotRunStatus" });
export type NotRunStatus = z.infer<typeof NotRunStatus>;

export const SpecialistNotRun = z
  .strictObject({
    status: NotRunStatus,
    reason: z.string(),
  })
  .meta({ id: "SpecialistNotRun" });
export type SpecialistNotRun = z.infer<typeof SpecialistNotRun>;

export const PlantIdOutcome = z
  .discriminatedUnion("status", [
    z.strictObject({ status: z.literal("ok"), data: PlantIdEvidence }).meta({ id: "PlantIdOk" }),
    SpecialistNotRun,
  ])
  .meta({ id: "PlantIdOutcome" });
export type PlantIdOutcome = z.infer<typeof PlantIdOutcome>;

export const PlantNetOutcome = z
  .discriminatedUnion("status", [
    z.strictObject({ status: z.literal("ok"), data: PlantNetEvidence }).meta({ id: "PlantNetOk" }),
    SpecialistNotRun,
  ])
  .meta({ id: "PlantNetOutcome" });
export type PlantNetOutcome = z.infer<typeof PlantNetOutcome>;

export const PerenualOutcome = z
  .discriminatedUnion("status", [
    z.strictObject({ status: z.literal("ok"), data: PerenualCare }).meta({ id: "PerenualOk" }),
    SpecialistNotRun,
  ])
  .meta({ id: "PerenualOutcome" });
export type PerenualOutcome = z.infer<typeof PerenualOutcome>;

export const SpecialistSources = z
  .strictObject({
    plant_id: PlantIdOutcome,
    plantnet: PlantNetOutcome,
    perenual: PerenualOutcome.nullish(),
  })
  .meta({ id: "SpecialistSources" });
export type SpecialistSources = z.infer<typeof SpecialistSources>;
