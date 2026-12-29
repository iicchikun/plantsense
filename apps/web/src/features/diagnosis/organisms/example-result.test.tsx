import { DiagnoseResponse } from "@repo/diagnosis-contract";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import example from "../data/example-diagnosis.json";
import { ExampleResult } from "./example-result";

describe("ExampleResult", () => {
  it("saves an answer that still fits the contract", () => {
    expect(DiagnoseResponse.safeParse(example).success).toBe(true);
  });

  it("says it is an example and lets people check their own plant", async () => {
    const onClose = vi.fn();
    render(<ExampleResult onClose={onClose} />);
    expect(screen.getByText("This is an example.")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Tomato" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Add a better photo" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Check your own plant" }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});
