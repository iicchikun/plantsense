import type { Diagnosis, Likelihood, Toxicity } from "@repo/diagnosis-contract";
import { describe, expect, it } from "vitest";
import { petAdvice } from "./labels";

const diagnosis = (confidence: Likelihood, pets?: Toxicity): Diagnosis => ({
  photo_quality: "good",
  is_plant: true,
  plant: { common_name: "Fern", scientific_name: "Nephrolepis", confidence },
  health: "healthy",
  summary: "",
  issues: [],
  actions: [],
  retake_advice: null,
  care: pets && {
    light: "",
    water: "",
    soil: "",
    climate: "",
    toxicity: { pets, people: "unknown", note: "" },
    tips: [],
  },
});

describe("petAdvice", () => {
  it("warns about toxic plants however sure the name is", () => {
    expect(petAdvice(diagnosis("low", "toxic")).text).toMatch(/Toxic to pets/);
  });

  it("only says no known risk when the plant is reasonably certain", () => {
    expect(petAdvice(diagnosis("high", "non_toxic")).text).toMatch(/No known risk/);
    expect(petAdvice(diagnosis("low", "non_toxic")).text).toMatch(/Treat it as unsafe/);
  });

  it("treats a missing care guide as unsafe", () => {
    expect(petAdvice(diagnosis("high")).text).toMatch(/Treat it as unsafe/);
  });
});
