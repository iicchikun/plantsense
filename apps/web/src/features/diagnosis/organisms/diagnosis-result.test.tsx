import type { DiagnoseResponse } from "@repo/diagnosis-contract";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DiagnosisResult } from "./diagnosis-result";

const result = (overrides: Partial<DiagnoseResponse["diagnosis"]> = {}): DiagnoseResponse => ({
  diagnosis: {
    is_plant: true,
    plant: { common_name: "Monstera", scientific_name: "Monstera deliciosa", confidence: "high" },
    health: "unhealthy",
    summary: "Lower leaves are yellowing from too much water.",
    issues: [
      {
        name: "Overwatering",
        likelihood: "high",
        evidence: "Yellow lower leaves and dark, wet soil",
        specialist_agreement: "agrees",
      },
    ],
    actions: [
      { step: "Check monthly for new spots", urgency: "ongoing" },
      { step: "Let the top 5 cm of soil dry out", urgency: "now" },
    ],
    retake_advice: "Show the underside of a yellow leaf.",
    ...overrides,
  },
  sources: {
    plant_id: { status: "skipped", reason: "No API key configured" },
    plantnet: {
      status: "ok",
      data: {
        species: [
          { scientific_name: "Monstera deliciosa", common_names: ["Ceriman"], probability: 0.87 },
        ],
      },
    },
  },
});

describe("DiagnosisResult", () => {
  it("leads with the verdict, the plant and the summary", () => {
    render(<DiagnosisResult result={result()} />);
    expect(screen.getByText("Needs attention")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: "Monstera" })).toBeTruthy();
    expect(screen.getByText(/too much water/)).toBeTruthy();
  });

  it("shows each issue with its likelihood and whether specialists agree", () => {
    render(<DiagnosisResult result={result()} />);
    const issues = screen.getByRole("region", { name: "What might be wrong" });
    expect(within(issues).getByText("Overwatering")).toBeTruthy();
    expect(within(issues).getByText("Very likely")).toBeTruthy();
    expect(within(issues).getByText("Other plant tools agree")).toBeTruthy();
  });

  it("leads with the most urgent step and lists the rest after it", () => {
    render(<DiagnosisResult result={result()} />);
    const first = screen.getByRole("region", { name: "Do this first" });
    expect(within(first).getByText("Let the top 5 cm of soil dry out")).toBeTruthy();
    const steps = within(screen.getByRole("region", { name: "Next steps" })).getAllByRole(
      "listitem",
    );
    expect(steps.map((s) => s.textContent)).toEqual(["OngoingCheck monthly for new spots"]);
    const issues = screen.getByRole("region", { name: "What might be wrong" });
    expect(first.compareDocumentPosition(issues)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("moves focus to the answer", () => {
    render(<DiagnosisResult result={result()} />);
    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 2 }));
  });

  it("leaves out sources that were not asked and never shows developer reasons", () => {
    render(<DiagnosisResult result={result()} />);
    expect(screen.queryByText("Plant.id")).toBeNull();
    expect(screen.queryByText(/API key/)).toBeNull();
    expect(screen.getByText(/Ceriman/)).toBeTruthy();
  });

  it("says plainly when a source could not be reached", () => {
    const r = result();
    const plantnet = { status: "failed" as const, reason: "PlantNet responded 500" };
    render(<DiagnosisResult result={{ ...r, sources: { ...r.sources, plantnet } }} />);
    expect(screen.getByText("Couldn't be reached this time.")).toBeTruthy();
    expect(screen.queryByText(/500/)).toBeNull();
  });

  it("says so when the photo is not a plant", () => {
    render(<DiagnosisResult result={result({ is_plant: false, issues: [], actions: [] })} />);
    expect(screen.getByRole("heading", { level: 2, name: "We couldn't see a plant" })).toBeTruthy();
  });
});

const care = {
  light: "Bright, indirect light",
  water: "When the top 5 cm of soil is dry",
  soil: "Chunky, well-draining mix",
  climate: "18–27 °C, likes humidity",
  toxicity: {
    pets: "toxic" as const,
    people: "mildly_toxic" as const,
    note: "Leaves irritate the mouth",
  },
  tips: ["Wipe the leaves monthly", "Give it a moss pole"],
};

const withPlantIdCare = (r: DiagnoseResponse, wiki_url: string): DiagnoseResponse => ({
  ...r,
  sources: {
    ...r.sources,
    plant_id: {
      status: "ok",
      data: {
        is_plant_probability: 0.99,
        is_healthy_probability: 0.9,
        species: [],
        diseases: [],
        care: {
          wiki_url,
          watering: null,
          best_watering: null,
          best_light_condition: null,
          best_soil_type: null,
          toxicity: null,
          propagation_methods: [],
        },
      },
    },
  },
});

describe("DiagnosisResult care guide", () => {
  it("shows the profile and care guide for a healthy plant too", () => {
    render(
      <DiagnosisResult
        result={result({
          health: "healthy",
          issues: [],
          plant: {
            common_name: "Monstera",
            scientific_name: "Monstera deliciosa",
            confidence: "high",
            about: "A climbing aroid from Central American rainforests.",
          },
          care,
        })}
      />,
    );
    expect(screen.getByText("Looks healthy")).toBeTruthy();
    expect(screen.getByText(/climbing aroid/)).toBeTruthy();
    const guide = screen.getByRole("region", { name: "How to care for it" });
    expect(within(guide).getByText("Bright, indirect light")).toBeTruthy();
    expect(within(guide).getByText("Pets: Toxic")).toBeTruthy();
    expect(within(guide).getByText("People: Mildly toxic")).toBeTruthy();
    expect(within(guide).getByText("Give it a moss pole")).toBeTruthy();
  });

  it("links to the plant's page only over https", () => {
    const { unmount } = render(
      <DiagnosisResult
        result={withPlantIdCare(result({ care }), "https://en.wikipedia.org/wiki/Monstera")}
      />,
    );
    const link = screen.getByRole("link", { name: /More about this plant/ });
    expect(link.getAttribute("href")).toBe("https://en.wikipedia.org/wiki/Monstera");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    unmount();

    render(<DiagnosisResult result={withPlantIdCare(result({ care }), "javascript:alert(1)")} />);
    expect(screen.queryByRole("link", { name: /More about this plant/ })).toBeNull();
  });

  it("leaves the care guide out when there is none", () => {
    render(<DiagnosisResult result={result()} />);
    expect(screen.queryByRole("region", { name: "How to care for it" })).toBeNull();
  });
});

describe("DiagnosisResult Perenual facts", () => {
  it("lists the care facts Perenual found", () => {
    const r = result();
    render(
      <DiagnosisResult
        result={{
          ...r,
          sources: {
            ...r.sources,
            perenual: {
              status: "ok",
              data: {
                species_id: 2193,
                common_name: "Swiss cheese plant",
                scientific_name: "Monstera deliciosa",
                watering: "Average",
                watering_interval: "7-10 days",
                sunlight: ["part shade"],
                care_level: "Medium",
                indoor: true,
                poisonous_to_pets: null,
                poisonous_to_humans: true,
                description: null,
              },
            },
          },
        }}
      />,
    );
    expect(screen.getByText("Watering: Average, every 7-10 days")).toBeTruthy();
    expect(screen.getByText("Sunlight: part shade")).toBeTruthy();
    expect(screen.getByText(/Poisonous to pets: unknown · to people: yes/)).toBeTruthy();
  });

  it("is left out when it was skipped", () => {
    const r = result();
    const perenual = { status: "skipped" as const, reason: "No confident species name" };
    render(<DiagnosisResult result={{ ...r, sources: { ...r.sources, perenual } }} />);
    expect(screen.queryByText("Perenual care database")).toBeNull();
  });
});
