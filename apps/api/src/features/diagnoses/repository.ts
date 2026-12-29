import { schema, type Db } from "@repo/db";
import { lt, sql } from "drizzle-orm";

const { dailyChecks } = schema;

// One atomic upsert: no row comes back once that UTC day has used its limit
export async function takeDailyCheck(db: Db, limit: number, now = new Date()): Promise<boolean> {
  const rows = await db
    .insert(dailyChecks)
    .values({ day: now.toISOString().slice(0, 10), count: 1 })
    .onConflictDoUpdate({
      target: dailyChecks.day,
      set: { count: sql`${dailyChecks.count} + 1` },
      setWhere: lt(dailyChecks.count, limit),
    })
    .returning({ count: dailyChecks.count });
  return rows.length > 0;
}
