import {
  CareAction,
  Diagnosis,
  HealthVerdict,
  Issue,
  Likelihood,
  PlantIdentity,
  SpecialistAgreement,
  Urgency,
} from "./diagnosis.js";
import { DiagnoseRequest, EncodedPhoto, PhotoMediaType } from "./request.js";
import { DiagnoseResponse } from "./response.js";
import {
  DiseaseCandidate,
  NotRunStatus,
  PlantIdEvidence,
  PlantIdOutcome,
  PlantNetEvidence,
  PlantNetOutcome,
  SpeciesCandidate,
  SpecialistNotRun,
  SpecialistSources,
} from "./sources.js";

// Everything emitted to JSON Schema for the Python side
export const contractSchemas = {
  Likelihood,
  HealthVerdict,
  SpecialistAgreement,
  Urgency,
  PlantIdentity,
  Issue,
  CareAction,
  Diagnosis,
  SpeciesCandidate,
  DiseaseCandidate,
  PlantIdEvidence,
  PlantNetEvidence,
  NotRunStatus,
  SpecialistNotRun,
  PlantIdOutcome,
  PlantNetOutcome,
  SpecialistSources,
  PhotoMediaType,
  EncodedPhoto,
  DiagnoseRequest,
  DiagnoseResponse,
};
