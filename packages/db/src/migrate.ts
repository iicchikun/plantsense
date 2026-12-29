import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

// Same path from src/ and dist/
const migrationsFolder = new URL("../migrations", import.meta.url).pathname;

// For test setup; same journal as drizzle-kit migrate
export async function migrateDb(url: string) {
  const client = postgres(url, { max: 1, onnotice: () => {} });
  try {
    await migrate(drizzle({ client }), { migrationsFolder });
  } finally {
    await client.end();
  }
}
