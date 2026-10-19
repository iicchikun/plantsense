import type { Problem } from "@repo/validators";

// An RFC 9457 error from apps/api, thrown from queryFns so error states can read `code`
export class ApiProblem extends Error {
  readonly status: number;
  readonly code: string | undefined;

  constructor(problem: Partial<Problem> | undefined, status: number) {
    super(problem?.title ?? `Request failed (${status})`);
    this.name = "ApiProblem";
    this.status = status;
    this.code = problem?.code;
  }
}

// Turns an openapi-fetch result into data or a thrown ApiProblem
export function unwrap<T>(result: { data?: T; error?: unknown; response: Response }): T {
  if (result.data !== undefined) return result.data;
  throw new ApiProblem(result.error as Partial<Problem> | undefined, result.response.status);
}
