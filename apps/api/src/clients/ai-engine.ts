import { DiagnoseResponse, type DiagnoseRequest } from "@repo/diagnosis-contract";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import * as z from "zod";
import { DomainError } from "../http/problem.js";

const AiEngineError = z.object({ code: z.string(), message: z.string() });

// Statuses the ai-engine returns with a safe message; anything else is our bug or its outage
const PASS_THROUGH = new Set([422, 502, 503, 504]);

export interface AiEngineConfig {
  url: string;
  token: string;
  timeoutMs: number;
}

export type AiEngine = { diagnose: (body: DiagnoseRequest) => Promise<DiagnoseResponse> };

async function toDomainError(res: Response): Promise<DomainError> {
  const parsed = AiEngineError.safeParse(await res.json().catch(() => null));
  if (parsed.success && PASS_THROUGH.has(res.status)) {
    return new DomainError(
      res.status as ContentfulStatusCode,
      parsed.data.code,
      parsed.data.message,
    );
  }
  return new DomainError(502, "diagnosis_failed", "The diagnosis service failed");
}

// No retry: a repeat would bill the plant APIs and the LLM twice
export function createAiEngine({ url, token, timeoutMs }: AiEngineConfig): AiEngine {
  return {
    async diagnose(body) {
      let res: Response;
      try {
        res = await fetch(new URL("/v1/diagnoses", url), {
          method: "POST",
          headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (err) {
        if (err instanceof DOMException && err.name === "TimeoutError") {
          throw new DomainError(504, "diagnosis_timeout", "The diagnosis took too long");
        }
        throw new DomainError(503, "diagnosis_unavailable", "The diagnosis service is unavailable");
      }
      if (!res.ok) throw await toDomainError(res);
      const parsed = DiagnoseResponse.safeParse(await res.json());
      if (!parsed.success) {
        throw new DomainError(502, "diagnosis_invalid", "The diagnosis came back malformed");
      }
      return parsed.data;
    },
  };
}
