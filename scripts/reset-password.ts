/**
 * Admin password reset, until email reset is added.
 * Sets a new password, signs the user out on every device and clears any lockout.
 *
 *   npm run users:reset-password -- person@example.com
 *
 * You are asked for the new password twice; nothing you type is shown or saved.
 */
import { config } from "dotenv";
config({ path: ".env.local", quiet: true });

import { findUserByEmail, loadServerModules, promptHidden, resetPassword } from "./lib/user-admin";

async function main() {
  const email = process.argv[2];
  if (!email) throw new Error("Usage: npm run users:reset-password -- person@example.com");
  const m = await loadServerModules();
  const user = await findUserByEmail(m, email);
  if (!user) throw new Error(`No account found for ${email}`);

  const [password, confirm] = await promptHidden([`New password for ${user.email}: `, "Type it again: "]);
  if (password !== confirm) throw new Error("The passwords do not match. Nothing was changed.");

  await resetPassword(m, user.id, user.email, password);
  console.log(`Password reset for ${user.email}. They have been signed out on all devices.`);
  process.exit(0);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
