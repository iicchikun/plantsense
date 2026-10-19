import { afterEach, describe, expect, it, vi } from "vitest";
import { DomainError } from "../http/problem.js";
import { diagnoseResponse } from "../test/fixtures.js";
import { createAiEngine } from "./ai-engine.js";

const aiEngine = createAiEngine({ url: "http://ai.test", token: "t".repeat(32), timeoutMs: 50 });
const body = { images: [{ media_type: "image/jpeg" as const, data: "/9j/4A==" }] };

const respond = (res: Response | Promise<Response>) =>
  vi.spyOn(globalThis, "fetch").mockImplementation(() => Promise.resolve(res));

afterEach(() => vi.restoreAllMocks());

async function failure(promise: Promise<unknown>) {
  const err = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(DomainError);
  return err as DomainError;
}

describe("ai-engine client", () => {
  it("posts JSON with the service token and validates the answer", async () => {
    const fetch = respond(Response.json(diagnoseResponse()));
    expect(await aiEngine.diagnose(body)).toEqual(diagnoseResponse());
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toEqual(new URL("http://ai.test/v1/diagnoses"));
    expect(new Headers(init?.headers).get("authorization")).toBe(`Bearer ${"t".repeat(32)}`);
  });

  it("passes known ai-engine errors through", async () => {
    respond(Response.json({ code: "llm_refused", message: "Nope" }, { status: 422 }));
    expect(await failure(aiEngine.diagnose(body))).toMatchObject({
      status: 422,
      code: "llm_refused",
    });
  });

  it("hides unexpected ai-engine errors behind a 502", async () => {
    respond(Response.json({ detail: "secret stack" }, { status: 500 }));
    expect(await failure(aiEngine.diagnose(body))).toMatchObject({ status: 502 });
  });

  it("rejects an answer that breaks the contract", async () => {
    respond(Response.json({ diagnosis: { health: "dying" } }));
    expect(await failure(aiEngine.diagnose(body))).toMatchObject({ code: "diagnosis_invalid" });
  });

  it("times out with a 504", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) =>
          init?.signal?.addEventListener("abort", () =>
            reject(new DOMException("The operation timed out", "TimeoutError")),
          ),
        ),
    );
    expect(await failure(aiEngine.diagnose(body))).toMatchObject({ status: 504 });
  });

  it("reports an unreachable service as 503", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("fetch failed"));
    expect(await failure(aiEngine.diagnose(body))).toMatchObject({ status: 503 });
  });
});
