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
    expect(within(issues).getByText("Specialists agree")).toBeTruthy();
  });

  it("orders steps by urgency", () => {
    render(<DiagnosisResult result={result()} />);
    const steps = within(screen.getByRole("region", { name: "What to do" })).getAllByRole(
      "listitem",
    );
    expect(steps.map((s) => s.textContent)).toEqual([
      "NowLet the top 5 cm of soil dry out",
      "OngoingCheck monthly for new spots",
    ]);
  });

  it("explains a skipped specialist and shows the other's matches", () => {
    render(<DiagnosisResult result={result()} />);
    expect(screen.getByText("Not used: No API key configured")).toBeTruthy();
    expect(screen.getByText(/Ceriman/)).toBeTruthy();
  });

  it("says so when the photo is not a plant", () => {
    render(<DiagnosisResult result={result({ is_plant: false, issues: [], actions: [] })} />);
    expect(screen.getByRole("heading", { level: 2, name: "We couldn't see a plant" })).toBeTruthy();
  });
});
