import type { DiagnoseRequest } from "@repo/diagnosis-contract";
import { describe, expect, it } from "vitest";
import { createApp } from "../../app.js";
import type { AiEngine } from "../../clients/ai-engine.js";
import { DomainError } from "../../http/problem.js";
import { diagnoseResponse, jpeg, JPEG_BYTES } from "../../test/fixtures.js";

const env = {
  NODE_ENV: "test" as const,
  WEB_ORIGINS: ["http://localhost:3400"],
  TRUSTED_IP_HEADER: "fly-client-ip",
};

function setup(
  diagnose: AiEngine["diagnose"] = () => Promise.resolve(diagnoseResponse()),
  takeDailyCheck?: () => Promise<boolean>,
) {
  const calls: DiagnoseRequest[] = [];
  const aiEngine: AiEngine = {
    diagnose: (body) => {
      calls.push(body);
      return diagnose(body);
    },
  };
  return { app: createApp({ env, aiEngine, ...(takeDailyCheck && { takeDailyCheck }) }), calls };
}

let ip = 0;
const post = (app: ReturnType<typeof setup>["app"], files: File[], from = `10.0.0.${++ip}`) => {
  const form = new FormData();
  for (const f of files) form.append("images", f);
  return app.request("/v1/diagnoses", {
    method: "POST",
    body: form,
    headers: { "fly-client-ip": from },
  });
};

describe("POST /v1/diagnoses", () => {
  it("sends sniffed, base64 photos to the ai-engine and returns its answer", async () => {
    const { app, calls } = setup();
    const res = await post(app, [jpeg(), jpeg("b.jpg")]);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(diagnoseResponse());
    expect(calls[0]!.images).toEqual([
      { media_type: "image/jpeg", data: Buffer.from(JPEG_BYTES).toString("base64") },
      { media_type: "image/jpeg", data: Buffer.from(JPEG_BYTES).toString("base64") },
    ]);
  });

  it("rejects no photos and more than three with 422", async () => {
    const { app, calls } = setup();
    expect((await post(app, [])).status).toBe(422);
    expect((await post(app, [jpeg(), jpeg(), jpeg(), jpeg()])).status).toBe(422);
    expect(calls).toHaveLength(0);
  });

  it("rejects a file that only claims to be a JPEG with 415", async () => {
    const { app } = setup();
    const fake = new File(["<svg onload=alert(1)>"], "x.jpg", { type: "image/jpeg" });
    const res = await post(app, [fake]);
    expect(res.status).toBe(415);
    expect(await res.json()).toMatchObject({ code: "unsupported_photo" });
  });

  it("rejects a photo over 4 MB with 413", async () => {
    const big = new Uint8Array(4 * 1024 * 1024 + 1);
    big.set(JPEG_BYTES);
    const res = await post(setup().app, [jpeg("big.jpg", big)]);
    expect(res.status).toBe(413);
  });

  it("limits each address to 20 checks an hour", async () => {
    const { app } = setup();
    for (let i = 0; i < 20; i++) expect((await post(app, [jpeg()], "10.9.9.9")).status).toBe(200);
    const res = await post(app, [jpeg()], "10.9.9.9");
    expect(res.status).toBe(429);
    expect(Number(res.headers.get("retry-after"))).toBeGreaterThan(0);
    expect((await post(app, [jpeg()], "10.9.9.10")).status).toBe(200);
  });

  it("refuses visitors the free Gemini tier may not serve, only while COUNTRY_HEADER is set", async () => {
    const { calls, app: open } = setup();
    const gated = createApp({
      env: { ...env, COUNTRY_HEADER: "x-vercel-ip-country" },
      aiEngine: { diagnose: () => Promise.resolve(diagnoseResponse()) },
    });
    const from = (app: typeof open, country: string) => {
      const body = new FormData();
      body.append("images", jpeg());
      const headers = { "fly-client-ip": `10.1.0.${++ip}`, "x-vercel-ip-country": country };
      return app.request("/v1/diagnoses", { method: "POST", body, headers });
    };
    const refused = await from(gated, "DE");
    expect(refused.status).toBe(451);
    expect(await refused.json()).toMatchObject({ code: "region_unavailable" });
    expect((await from(gated, "ID")).status).toBe(200);
    expect((await from(open, "DE")).status).toBe(200);
    expect(calls).toHaveLength(1);
  });

  it("refuses with 429 and spends nothing once today's checks are used up", async () => {
    const { app, calls } = setup(undefined, () => Promise.resolve(false));
    const res = await post(app, [jpeg()]);
    expect(res.status).toBe(429);
    expect(await res.json()).toMatchObject({ code: "daily_limit_reached" });
    expect(calls).toHaveLength(0);
  });

  it("refuses while the counter can't be read, so the limit always holds", async () => {
    const { app, calls } = setup(undefined, () => Promise.reject(new Error("db down")));
    expect((await post(app, [jpeg()])).status).toBe(500);
    expect(calls).toHaveLength(0);
  });

  it("does not count an upload it rejects", async () => {
    let taken = 0;
    const { app } = setup(undefined, () => Promise.resolve(Boolean(++taken)));
    await post(app, [new File(["not a photo"], "x.jpg", { type: "image/jpeg" })]);
    expect(taken).toBe(0);
  });

  it("passes ai-engine errors through as problem+json", async () => {
    const { app } = setup(() =>
      Promise.reject(new DomainError(422, "llm_refused", "These photos could not be analysed")),
    );
    const res = await post(app, [jpeg()]);
    expect(res.status).toBe(422);
    expect(res.headers.get("content-type")).toBe("application/problem+json");
    expect(await res.json()).toMatchObject({ code: "llm_refused" });
  });
});
