import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema.js";

// Serverless-friendly: few connections, none outliving a suspended Neon compute, and no
// prepared statements, which Neon's transaction-mode pooler can't keep
export function createDb(url: string) {
  const client = postgres(url, { max: 2, idle_timeout: 20, prepare: false });
  return { db: drizzle({ client, schema }), close: () => client.end() };
}

export type Db = ReturnType<typeof createDb>["db"];
