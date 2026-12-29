import type { DiagnoseResponse } from "@repo/diagnosis-contract";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Activity } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DiagnoseScreen } from "./diagnose-screen";

const post = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/browser", () => ({ browserApi: { POST: post } }));
// jsdom has no canvas
vi.mock("../lib/resize-photo", () => ({ resizePhoto: (file: Blob) => Promise.resolve(file) }));

const unsure: DiagnoseResponse = {
  diagnosis: {
    photo_quality: "good",
    is_plant: true,
    plant: { common_name: "Monstera", scientific_name: "Monstera deliciosa", confidence: "low" },
    health: "uncertain",
    summary: "The photo is too blurred to judge.",
    issues: [],
    actions: [],
    retake_advice: "Hold the phone still and use daylight.",
  },
  sources: {
    plant_id: { status: "skipped", reason: "x" },
    plantnet: { status: "skipped", reason: "x" },
  },
};
const ok = { data: unsure, response: new Response() };
const failed = (code: string, status: number) => ({
  error: { type: "x", title: "The diagnosis came back malformed", status, code },
  response: new Response(null, { status }),
});

const check = async () => {
  URL.createObjectURL = () => "blob:photo";
  URL.revokeObjectURL = () => undefined;
  render(
    <QueryClientProvider client={new QueryClient()}>
      <DiagnoseScreen />
    </QueryClientProvider>,
  );
  const file = new File(["x"], "leaf.jpg", { type: "image/jpeg" });
  await userEvent.upload(screen.getByLabelText("Choose"), file);
  await screen.findByAltText("Photo 1");
  await userEvent.click(screen.getByRole("button", { name: "Check my plant" }));
};

describe("DiagnoseScreen", () => {
  beforeEach(() => {
    post.mockReset();
  });

  it("offers the example when checks aren't available in the visitor's country", async () => {
    post.mockResolvedValue(failed("region_unavailable", 451));
    await check();
    expect((await screen.findByRole("alert")).textContent).toContain("EU, UK or Switzerland");
    expect(screen.queryByRole("button", { name: "Try an example" })).not.toBeNull();
  });

  it("keeps the photos when Next.js hides the page and shows it again", async () => {
    const revoked = vi.fn();
    URL.createObjectURL = () => "blob:photo";
    URL.revokeObjectURL = revoked;
    const page = (mode: "visible" | "hidden") => (
      <QueryClientProvider client={new QueryClient()}>
        <Activity mode={mode}>
          <DiagnoseScreen />
        </Activity>
      </QueryClientProvider>
    );
    const { rerender } = render(page("visible"));
    const file = new File(["x"], "leaf.jpg", { type: "image/jpeg" });
    await userEvent.upload(screen.getByLabelText("Choose"), file);
    await screen.findByAltText("Photo 1");
    rerender(page("hidden"));
    rerender(page("visible"));
    expect(screen.queryByAltText("Photo 1")).not.toBeNull();
    expect(revoked).not.toHaveBeenCalled();
  });

  it("shows the example without asking the api, and comes back", async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <DiagnoseScreen />
      </QueryClientProvider>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Try an example" }));
    expect(screen.getByText("This is an example.")).toBeTruthy();
    expect(post).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Check your own plant" }));
    expect(screen.getByRole("button", { name: "Try an example" })).toBeTruthy();
  });

  it("lets people add a better photo without losing the first or the advice", async () => {
    post.mockResolvedValue(ok);
    await check();
    await userEvent.click(await screen.findByRole("button", { name: "Add a better photo" }));
    expect(screen.getByAltText("Photo 1")).toBeTruthy();
    expect(screen.getByText(/Hold the phone still/)).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>("Choose").disabled).toBe(false);
  });

  it("starts empty for another plant", async () => {
    post.mockResolvedValue(ok);
    await check();
    await userEvent.click(await screen.findByRole("button", { name: "Check another plant" }));
    expect(screen.getByText("0 of 3")).toBeTruthy();
  });

  it("explains a failure in plain words and keeps the photo for a retry", async () => {
    post.mockResolvedValue(failed("diagnosis_invalid", 502));
    await check();
    expect((await screen.findByRole("alert")).textContent).toMatch(/Your photos are still here/);
    expect(screen.queryByText(/malformed/)).toBeNull();
    expect(screen.getByAltText("Photo 1")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });

  it("points at the connection when the request never got through", async () => {
    post.mockRejectedValue(new TypeError("Failed to fetch"));
    await check();
    expect((await screen.findByRole("alert")).textContent).toMatch(/Check your internet/);
  });

  it("cancels the request and goes back to the photos without an error", async () => {
    let signal: AbortSignal | undefined;
    post.mockImplementation((_path: string, init: { signal: AbortSignal }) => {
      signal = init.signal;
      return new Promise((_resolve, reject) =>
        init.signal.addEventListener("abort", () => reject(new DOMException("x", "AbortError"))),
      );
    });
    await check();
    await userEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(signal?.aborted).toBe(true);
    expect(await screen.findByRole("button", { name: "Check my plant" })).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
