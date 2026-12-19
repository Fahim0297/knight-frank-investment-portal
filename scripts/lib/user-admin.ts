/**
 * Shared helpers for the user scripts. These run on an administrator's
 * machine against the database in .env.local; they are not part of the website.
 */
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { eq } from "drizzle-orm";
import { isPasswordCompromised } from "better-auth/plugins/haveibeenpwned";

export async function loadServerModules() {
  const { db } = await import("../../src/db");
  const schema = await import("../../src/db/schema");
  const { auth } = await import("../../src/lib/auth/auth");
  const { env } = await import("../../src/lib/env");
  const { passwordSchema, emailSchema } = await import("../../src/lib/auth/password-policy");
  const { recordAuditEvent } = await import("../../src/lib/auth/audit");
  const { clearFailedSignIns } = await import("../../src/lib/auth/login-throttle");
  return { db, schema, auth, env, passwordSchema, emailSchema, recordAuditEvent, clearFailedSignIns };
}
type Modules = Awaited<ReturnType<typeof loadServerModules>>;

/** Applies the same rules as the website: length, then the leaked-password check. */
export async function assertAcceptablePassword(m: Modules, password: string) {
  const parsed = m.passwordSchema.safeParse(password);
  if (!parsed.success) throw new Error(parsed.error.issues[0].message);
  if (m.env.PASSWORD_BREACH_CHECK === "on" && (await isPasswordCompromised(password)))
    throw new Error("This password appears in known data breaches. Choose another.");
}

export async function findUserByEmail(m: Modules, email: string) {
  const [user] = await m.db.select().from(m.schema.users).where(eq(m.schema.users.email, email.toLowerCase())).limit(1);
  return user ?? null;
}

export async function createUser(
  m: Modules,
  input: { email: string; name: string; password: string; role: "investor" | "admin"; company?: string },
) {
  await assertAcceptablePassword(m, input.password);
  const { user } = await m.auth.api.createUser({
    body: {
      email: input.email.toLowerCase(),
      name: input.name,
      password: input.password,
      role: input.role,
      data: { company: input.company ?? null, emailVerified: true },
    },
  });
  await m.recordAuditEvent({ eventType: "user_created", userId: user.id, details: { role: input.role, via: "script" } });
  return user;
}

/** Sets a new password, signs the user out everywhere and clears any lockout. */
export async function resetPassword(m: Modules, userId: string, email: string, password: string) {
  await assertAcceptablePassword(m, password);
  const ctx = await m.auth.$context;
  const hash = await ctx.password.hash(password);
  const credential = await ctx.internalAdapter.findCredentialAccount(userId);
  if (credential) await ctx.internalAdapter.updatePassword(userId, hash);
  else await ctx.internalAdapter.createAccount({ userId, providerId: "credential", accountId: userId, password: hash });
  await ctx.internalAdapter.deleteUserSessions(userId);
  await m.clearFailedSignIns(email);
  await m.recordAuditEvent({ eventType: "password_reset_by_admin", userId, details: { via: "script" } });
}

/**
 * Asks one or more questions without showing what is typed, using a single
 * input reader so it works in a terminal and with piped input.
 */
export function promptHidden(questions: string[]): Promise<string[]> {
  let muted = false;
  const output = new Writable({
    write(chunk, encoding, callback) {
      if (!muted) process.stdout.write(chunk, encoding);
      callback();
    },
  });
  const rl = createInterface({ input: process.stdin, output, terminal: process.stdin.isTTY ?? false });
  const answers: string[] = [];
  return new Promise((resolve, reject) => {
    const ask = () => {
      if (answers.length === questions.length) {
        rl.close();
        return resolve(answers);
      }
      muted = false;
      process.stdout.write(questions[answers.length]);
      muted = true;
    };
    rl.on("line", (line) => {
      answers.push(line);
      process.stdout.write("\n");
      ask();
    });
    rl.on("close", () => {
      if (answers.length < questions.length) reject(new Error("Input ended before all answers were given. Nothing was changed."));
    });
    ask();
  });
}
