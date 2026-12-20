// Shared setup for database tests: points the app at TEST_DATABASE_URL, applies the
// migrations and loads reference and listing data (the seed is idempotent).
import { execFileSync } from "node:child_process";

export const TEST_DB = process.env.TEST_DATABASE_URL;

export async function prepareTestDatabase() {
  if (!TEST_DB) throw new Error("TEST_DATABASE_URL is not set");
  Object.assign(process.env, {
    DATABASE_URL: TEST_DB,
    BETTER_AUTH_SECRET: "test-secret-for-automated-tests-only-0123456789",
    BETTER_AUTH_URL: "http://localhost:3000",
    PASSWORD_BREACH_CHECK: "off",
  });
  const { migrate } = await import("drizzle-orm/postgres-js/migrator");
  const { db } = await import("@/db");
  await migrate(db, { migrationsFolder: "drizzle" });
  execFileSync("npx", ["tsx", "scripts/seed.ts"], { env: { ...process.env, DATABASE_URL: TEST_DB }, stdio: "ignore" });
  return db;
}
