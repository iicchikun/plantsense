import { defineConfig } from "drizzle-kit";

// Local Postgres unless DATABASE_URL_DIRECT is given; Neon needs its direct (unpooled) URL here
const url = process.env.DATABASE_URL_DIRECT ?? "postgres://app:app@localhost:5462/plantsense";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schema.ts",
  out: "./migrations",
  dbCredentials: { url },
  strict: true,
  verbose: true,
});
