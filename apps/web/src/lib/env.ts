import { createEnv } from "@t3-oss/env-nextjs";
import * as z from "zod";

// Validates every env var at build and boot; client code reads them through public-env.ts
export const env = createEnv({
  client: {
    NEXT_PUBLIC_API_URL: z.url(),
    // Contact on the privacy page; a public site must have one
    NEXT_PUBLIC_PRIVACY_EMAIL:
      process.env.VERCEL_ENV === "production" ? z.email() : z.email().optional(),
  },
  experimental__runtimeEnv: {
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
    NEXT_PUBLIC_PRIVACY_EMAIL: process.env.NEXT_PUBLIC_PRIVACY_EMAIL,
  },
  emptyStringAsUndefined: true,
});
