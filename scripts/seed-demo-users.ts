// Creates the demo investor and admin. Existing accounts are left untouched
// unless --reset is passed, which restores the passwords from .env.local.
import { config } from "dotenv";
config({ path: ".env.local", quiet: true });

import { createUser, findUserByEmail, loadServerModules, resetPassword } from "./lib/user-admin";

const DEMO_USERS = [
  { email: "investor.demo@example.com", name: "Demo Investor", role: "investor" as const, company: "Demo Capital Partners", envVar: "DEMO_INVESTOR_PASSWORD" },
  { email: "admin.demo@example.com", name: "Demo Administrator", role: "admin" as const, company: "Knight Frank (demo)", envVar: "DEMO_ADMIN_PASSWORD" },
];

async function main() {
  const reset = process.argv.includes("--reset");
  const m = await loadServerModules();

  for (const demo of DEMO_USERS) {
    const existing = await findUserByEmail(m, demo.email);
    if (existing && !reset) {
      console.log(`${demo.email} already exists; password unchanged`);
      continue;
    }
    const password = process.env[demo.envVar];
    if (!password) throw new Error(`${demo.envVar} is not set in .env.local`);
    if (existing) {
      await resetPassword(m, existing.id, demo.email, password);
      console.log(`${demo.email}: password reset to the value in .env.local`);
    } else {
      await createUser(m, { ...demo, password });
      console.log(`Created ${demo.email} (${demo.role})`);
    }
  }
  process.exit(0);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
