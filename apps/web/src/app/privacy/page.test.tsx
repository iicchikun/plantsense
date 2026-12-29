import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { publicEnv } from "@/lib/public-env";
import PrivacyPage from "./page";

vi.mock("@/lib/public-env", () => ({ publicEnv: { NEXT_PUBLIC_PRIVACY_EMAIL: undefined } }));

beforeEach(() => {
  // The header's theme button asks for the system theme; jsdom has none
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("PrivacyPage", () => {
  it("names everyone who receives the photos", () => {
    render(<PrivacyPage />);
    for (const name of ["Google (Gemini API)", "Pl@ntNet", "Vercel"]) {
      expect(screen.queryByText(name)).not.toBeNull();
    }
  });

  it("shows the contact address only when one is set", () => {
    const { unmount } = render(<PrivacyPage />);
    expect(screen.queryByText(/Write to/)).toBeNull();
    unmount();
    vi.mocked(publicEnv).NEXT_PUBLIC_PRIVACY_EMAIL = "hello@example.com";
    render(<PrivacyPage />);
    const contact = screen.getByRole("link", { name: "hello@example.com" });
    expect(contact.getAttribute("href")).toBe("mailto:hello@example.com");
  });
});
