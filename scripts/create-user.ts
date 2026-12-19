/**
 * Creates an account (there is no public sign-up).
 *
 *   npm run users:create -- person@example.com "Full Name" investor "Company Name"
 *
 * Role is "investor" or "admin". You are asked for the password; nothing you type is shown or saved.
 */
import { config } from "dotenv";
config({ path: ".env.local", quiet: true });

import { createUser, findUserByEmail, loadServerModules, promptHidden } from "./lib/user-admin";

async function main() {
  const [email, name, role = "investor", company] = process.argv.slice(2);
  if (!email || !name || (role !== "investor" && role !== "admin"))
    throw new Error('Usage: npm run users:create -- person@example.com "Full Name" investor|admin "Company"');
  const m = await loadServerModules();
  if (await findUserByEmail(m, email)) throw new Error(`An account already exists for ${email}`);

  const [password, confirm] = await promptHidden([`Password for ${email}: `, "Type it again: "]);
  if (password !== confirm) throw new Error("The passwords do not match. Nothing was created.");

  await createUser(m, { email, name, role, company, password });
  console.log(`Created ${email} (${role}).`);
  process.exit(0);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
