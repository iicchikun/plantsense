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

export const PlantIdEvidence = z
  .strictObject({
    is_plant_probability: probability(),
    is_healthy_probability: probability().nullable(),
    species: z.array(SpeciesCandidate),
    diseases: z.array(DiseaseCandidate),
  })
  .meta({ id: "PlantIdEvidence" });
export type PlantIdEvidence = z.infer<typeof PlantIdEvidence>;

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

export const SpecialistSources = z
  .strictObject({
    plant_id: PlantIdOutcome,
    plantnet: PlantNetOutcome,
  })
  .meta({ id: "SpecialistSources" });
export type SpecialistSources = z.infer<typeof SpecialistSources>;
