import * as z from "zod";

const Env = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().default(8890),
  WEB_ORIGINS: z
    .string()
    .transform((s) =>
      s
        .split(",")
        .map((o) => o.trim())
        .filter(Boolean),
    )
    .pipe(z.array(z.url()).min(1)),
  // Set only when a proxy you control overwrites it (fly-client-ip on Fly.io)
  TRUSTED_IP_HEADER: z
    .string()
    .regex(/^[a-z0-9-]+$/, { error: "Use a lowercase header name" })
    .optional(),
  AI_ENGINE_URL: z.url(),
  // Same value as AIE_SERVICE_TOKEN in apps/ai-engine
  AI_ENGINE_TOKEN: z.string().min(16),
  AI_ENGINE_TIMEOUT_MS: z.coerce.number().int().positive().default(100_000),
  // Deployed git SHA: /health version
  GIT_SHA: z.string().min(1).default("dev"),
});

export type Env = z.infer<typeof Env>;

// Empty values in .env count as unset
export const parseEnv = (source: Record<string, string | undefined>): Env =>
  Env.parse(Object.fromEntries(Object.entries(source).filter(([, v]) => v !== "")));

// The only place that reads process.env; fails fast at boot
export const env: Env = parseEnv(process.env);
