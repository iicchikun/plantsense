import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Badge } from "./badge";

describe("Badge", () => {
  it("renders its text and accepts an accessible role", () => {
    render(
      <Badge role="status" variant="success">
        Healthy
      </Badge>,
    );
    expect(screen.getByRole("status").textContent).toBe("Healthy");
  });
});
