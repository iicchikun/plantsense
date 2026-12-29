import { migrateDb } from "@repo/db";
import { testDatabaseUrl } from "./db.js";

export default () => migrateDb(testDatabaseUrl);
