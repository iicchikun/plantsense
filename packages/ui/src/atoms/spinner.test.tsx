import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Spinner } from "./spinner";

describe("Spinner", () => {
  it("announces its label as a status", () => {
    render(<Spinner label="Checking your plant" />);
    expect(screen.getByRole("status").textContent).toBe("Checking your plant");
  });
});
