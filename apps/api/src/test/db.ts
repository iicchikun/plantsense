// The one place tests get their database; never the dev or production one
export const testDatabaseUrl =
  process.env.TEST_DATABASE_URL ?? "postgres://app:app@localhost:5462/plantsense_test";

if (!new URL(testDatabaseUrl).pathname.endsWith("_test")) {
  throw new Error("TEST_DATABASE_URL must point at a *_test database");
}
