import { createDb } from "@repo/db";
import { createApp } from "./app.js";
import { createAiEngine } from "./clients/ai-engine.js";
import type { Env } from "./env.js";
import { takeDailyCheck } from "./features/diagnoses/repository.js";

// The app from env; shared by the Node server and the Vercel entry
export function createApi(env: Env) {
  const aiEngine = createAiEngine({
    url: env.AI_ENGINE_URL,
    token: env.AI_ENGINE_TOKEN,
    timeoutMs: env.AI_ENGINE_TIMEOUT_MS,
  });
  if (!env.DATABASE_URL) return createApp({ env, aiEngine });
  const { db } = createDb(env.DATABASE_URL);
  return createApp({
    env,
    aiEngine,
    takeDailyCheck: () => takeDailyCheck(db, env.DAILY_CHECK_LIMIT),
  });
}
