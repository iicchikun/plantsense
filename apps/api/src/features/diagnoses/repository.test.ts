import { createDb, schema } from "@repo/db";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { testDatabaseUrl } from "../../test/db.js";
import { takeDailyCheck } from "./repository.js";

const { db, close } = createDb(testDatabaseUrl);
const today = new Date("2026-12-29T23:59:00Z");
const tomorrow = new Date("2026-12-30T00:00:00Z");

beforeEach(async () => {
  await db.delete(schema.dailyChecks);
});
afterAll(close);

describe("takeDailyCheck", () => {
  it("allows exactly the limit, even when checks arrive together", async () => {
    const taken = await Promise.all(Array.from({ length: 12 }, () => takeDailyCheck(db, 5, today)));
    expect(taken.filter(Boolean)).toHaveLength(5);
  });

  it("starts again on the next UTC day", async () => {
    expect(await takeDailyCheck(db, 1, today)).toBe(true);
    expect(await takeDailyCheck(db, 1, today)).toBe(false);
    expect(await takeDailyCheck(db, 1, tomorrow)).toBe(true);
  });
});
