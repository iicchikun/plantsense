import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { Problem } from "@repo/validators";

export function problem(
  c: Context,
  status: ContentfulStatusCode,
  code: string,
  title: string,
  errors?: Problem["errors"],
) {
  const body: Problem = {
    type: `https://errors.plantsense.dev/${code}`,
    title,
    status,
    code,
    errors,
  };
  return c.body(JSON.stringify(body), status, { "content-type": "application/problem+json" });
}

// Thrown by services; mapped to problem+json in one place
export class DomainError extends Error {
  constructor(
    readonly status: ContentfulStatusCode,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "DomainError";
  }
}
