import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { IssueItem } from "./issue-item";

const issue = {
  name: "Spider mites",
  likelihood: "low" as const,
  evidence: "Fine webbing under the leaves",
  specialist_agreement: "not_reported" as const,
};

describe("IssueItem", () => {
  it("shows the issue, its likelihood and the evidence", () => {
    render(<IssueItem issue={issue} />);
    expect(screen.getByRole("heading", { name: "Spider mites" })).toBeTruthy();
    expect(screen.getByText("Possible")).toBeTruthy();
    expect(screen.getByText("Fine webbing under the leaves")).toBeTruthy();
  });

  it("says nothing about specialists who did not report on it", () => {
    render(<IssueItem issue={issue} />);
    expect(screen.queryByText(/Specialists/)).toBeNull();
  });
});
