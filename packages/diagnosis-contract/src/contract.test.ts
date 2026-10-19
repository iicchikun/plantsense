import { describe, expect, it } from "vitest";
import { DiagnoseResponse, Diagnosis, SpecialistSources } from "./index.js";

const diagnosis = {
  is_plant: true,
  plant: { common_name: "Monstera", scientific_name: "Monstera deliciosa", confidence: "high" },
  health: "unhealthy",
  summary: "Lower leaves are yellowing from overwatering.",
  issues: [
    {
      name: "Overwatering",
      likelihood: "medium",
      evidence: "Yellow lower leaves, dark wet soil",
      specialist_agreement: "agrees",
    },
  ],
  actions: [{ step: "Let the top 5 cm of soil dry out", urgency: "now" }],
  retake_advice: null,
};

describe("diagnosis contract", () => {
  it("rejects fields a model might invent", () => {
    expect(Diagnosis.safeParse({ ...diagnosis, severity: 9 }).success).toBe(false);
  });

  it("rejects an unknown health verdict", () => {
    expect(Diagnosis.safeParse({ ...diagnosis, health: "dying" }).success).toBe(false);
  });

  it("accepts a specialist that was skipped next to one that answered", () => {
    const sources = {
      plant_id: { status: "skipped", reason: "No API key configured" },
      plantnet: {
        status: "ok",
        data: {
          species: [{ scientific_name: "Monstera deliciosa", common_names: [], probability: 0.9 }],
        },
      },
    };
    expect(SpecialistSources.parse(sources)).toEqual(sources);
    expect(DiagnoseResponse.safeParse({ diagnosis, sources }).success).toBe(true);
  });

  it("rejects probabilities outside 0..1", () => {
    const species = [{ scientific_name: "x", common_names: [], probability: 1.5 }];
    const sources = {
      plant_id: { status: "failed", reason: "timeout" },
      plantnet: { status: "ok", data: { species } },
    };
    expect(SpecialistSources.safeParse(sources).success).toBe(false);
  });
});
