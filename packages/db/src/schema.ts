import { date, integer, pgTable } from "drizzle-orm/pg-core";

// Plant checks per UTC day, shared by every api instance; holds no personal data
export const dailyChecks = pgTable("daily_checks", {
  day: date("day").primaryKey(),
  count: integer("count").notNull(),
});
