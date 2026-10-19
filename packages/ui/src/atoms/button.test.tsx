import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Button } from "./button";

describe("Button", () => {
  it("is a button users can press", async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Check my plant</Button>);
    await userEvent.click(screen.getByRole("button", { name: "Check my plant" }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("does not fire when disabled", async () => {
    const onClick = vi.fn();
    render(
      <Button disabled onClick={onClick}>
        Check my plant
      </Button>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Check my plant" }));
    expect(onClick).not.toHaveBeenCalled();
  });
});
