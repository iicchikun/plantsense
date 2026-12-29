import * as z from "zod";

const EnvFields = z.object({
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
  // Set only when a proxy you control overwrites it (x-real-ip on Vercel)
  TRUSTED_IP_HEADER: z
    .string()
    .regex(/^[a-z0-9-]+$/, { error: "Use a lowercase header name" })
    .optional(),
  // Set while Gemini runs on its free tier: refuses checks from the EU, EEA, UK and Switzerland
  // by this header (x-vercel-ip-country on Vercel)
  COUNTRY_HEADER: z
    .string()
    .regex(/^[a-z0-9-]+$/, { error: "Use a lowercase header name" })
    .optional(),
  AI_ENGINE_URL: z.url(),
  // Same value as AIE_SERVICE_TOKEN in apps/ai-engine
  AI_ENGINE_TOKEN: z.string().min(16),
  AI_ENGINE_TIMEOUT_MS: z.coerce.number().int().positive().default(100_000),
  // Holds the shared daily count; optional locally, where there is then no daily limit
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }).optional(),
  // Checks a day for all visitors together (UTC); Pl@ntNet's free 500 requests allow 250
  DAILY_CHECK_LIMIT: z.coerce.number().int().positive().default(100),
  // Deployed git SHA: /health version
  GIT_SHA: z.string().min(1).default("dev"),
});

// Behind Vercel both are needed for the limits to work, so production refuses to start without them
const Env = EnvFields.superRefine((env, ctx) => {
  if (env.NODE_ENV !== "production") return;
  for (const name of ["DATABASE_URL", "TRUSTED_IP_HEADER"] as const) {
    if (!env[name])
      ctx.addIssue({ code: "custom", path: [name], message: "Required in production" });
  }
});

export type Env = z.infer<typeof Env>;

// Empty values in .env count as unset; Vercel gives the commit SHA under its own name
export const parseEnv = (source: Record<string, string | undefined>): Env => {
  const set = Object.fromEntries(Object.entries(source).filter(([, v]) => v !== ""));
  return Env.parse({ GIT_SHA: set.VERCEL_GIT_COMMIT_SHA, ...set });
};

// The only place that reads process.env; fails fast at boot
export const env: Env = parseEnv(process.env);
