import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { THEME_SCRIPT } from "@/lib/theme";
import { ThemeToggle } from "./theme-toggle";

const deviceIsDark = (matches: boolean) =>
  vi.stubGlobal("matchMedia", () => ({
    matches,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));

describe("ThemeToggle", () => {
  beforeEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset.theme;
  });

  it("follows the device until a theme is picked, then remembers it", async () => {
    deviceIsDark(true);
    render(<ThemeToggle />);
    await userEvent.click(screen.getByRole("button", { name: "Switch to light mode" }));
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(localStorage.getItem("theme")).toBe("light");
    await userEvent.click(screen.getByRole("button", { name: "Switch to dark mode" }));
    expect(localStorage.getItem("theme")).toBe("dark");
  });

  it("applies a saved theme before the page renders and ignores junk", () => {
    const run = () => (0, eval)(THEME_SCRIPT) as unknown;
    localStorage.setItem("theme", "purple");
    run();
    expect(document.documentElement.dataset.theme).toBeUndefined();
    localStorage.setItem("theme", "dark");
    run();
    expect(document.documentElement.dataset.theme).toBe("dark");
  });
});
