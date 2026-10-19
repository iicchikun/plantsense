import { describe, expect, it } from "vitest";
import {
  DiagnoseRequest,
  DiagnoseResponse,
  Diagnosis,
  EncodedPhoto,
  SpecialistSources,
} from "./index.js";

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

describe("diagnose request", () => {
  const photo = { media_type: "image/jpeg", data: "/9j/4AAQ" };

  it("takes one to three base64 photos", () => {
    expect(DiagnoseRequest.safeParse({ images: [photo] }).success).toBe(true);
    expect(DiagnoseRequest.safeParse({ images: [] }).success).toBe(false);
    expect(DiagnoseRequest.safeParse({ images: Array(4).fill(photo) }).success).toBe(false);
  });

  it("rejects other image types and non-base64 data", () => {
    expect(EncodedPhoto.safeParse({ ...photo, media_type: "image/gif" }).success).toBe(false);
    expect(EncodedPhoto.safeParse({ ...photo, data: "not base64!" }).success).toBe(false);
  });
});

describe("care guide", () => {
  const care = {
    light: "Bright, indirect light",
    water: "When the top 5 cm of soil is dry",
    soil: "Chunky, well-draining aroid mix",
    climate: "18–27 °C, humid",
    toxicity: {
      pets: "toxic",
      people: "mildly_toxic",
      note: "Calcium oxalate in leaves and stems",
    },
    tips: ["Wipe the leaves monthly"],
  };

  it("is optional so older producers stay valid", () => {
    expect(Diagnosis.safeParse(diagnosis).success).toBe(true);
    expect(Diagnosis.safeParse({ ...diagnosis, care }).success).toBe(true);
  });

  it("accepts null for optional fields, as Pydantic sends them", () => {
    const fromPython = { ...diagnosis, plant: { ...diagnosis.plant, about: null }, care: null };
    expect(Diagnosis.safeParse(fromPython).success).toBe(true);
  });

  it("rejects an unknown toxicity level", () => {
    const bad = { ...care, toxicity: { ...care.toxicity, pets: "deadly" } };
    expect(Diagnosis.safeParse({ ...diagnosis, care: bad }).success).toBe(false);
  });
});

describe("perenual", () => {
  const skipped = { status: "skipped", reason: "No API key configured" };
  const care = {
    species_id: 2193,
    common_name: "Swiss cheese plant",
    scientific_name: "Monstera deliciosa",
    watering: "Average",
    watering_interval: "7-10 days",
    sunlight: ["part shade"],
    care_level: "Medium",
    indoor: true,
    poisonous_to_pets: true,
    poisonous_to_humans: true,
    description: null,
  };

  it("is optional, so older producers stay valid", () => {
    expect(SpecialistSources.safeParse({ plant_id: skipped, plantnet: skipped }).success).toBe(
      true,
    );
    const withNull = { plant_id: skipped, plantnet: skipped, perenual: null };
    expect(SpecialistSources.safeParse(withNull).success).toBe(true);
  });

  it("carries care facts when it ran", () => {
    const sources = {
      plant_id: skipped,
      plantnet: skipped,
      perenual: { status: "ok", data: care },
    };
    expect(SpecialistSources.safeParse(sources).success).toBe(true);
  });
});
