/**
 * End-to-end checks of sign-in security against a real Postgres database.
 * Runs only when TEST_DATABASE_URL points at a disposable test database;
 * it is skipped otherwise, so it can never touch the real data.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const TEST_DB = process.env.TEST_DATABASE_URL;

describe.skipIf(!TEST_DB)("sign-in security (database)", () => {
  const password = "quiet harbour lantern 42";
  const run = randomUUID().slice(0, 8);
  const email = `tester-${run}@example.com`;
  const ip = "203.0.113.10";
  const headersFrom = (ipAddress = ip) => new Headers({ "x-forwarded-for": ipAddress, "user-agent": "vitest" });

  // Loaded after the environment is pointed at the test database
  let m: {
    signIn: typeof import("@/lib/auth/sign-in");
    auth: typeof import("@/lib/auth/auth")["auth"];
    db: typeof import("@/db")["db"];
    schema: typeof import("@/db/schema");
    sql: typeof import("drizzle-orm")["sql"];
    eq: typeof import("drizzle-orm")["eq"];
  };
  let userId: string;

  beforeAll(async () => {
    Object.assign(process.env, {
      DATABASE_URL: TEST_DB,
      BETTER_AUTH_SECRET: "test-secret-for-automated-tests-only-0123456789",
      BETTER_AUTH_URL: "http://localhost:3000",
      PASSWORD_BREACH_CHECK: "off",
    });
    const { migrate } = await import("drizzle-orm/postgres-js/migrator");
    const { db } = await import("@/db");
    await migrate(db, { migrationsFolder: "drizzle" });
    const { sql, eq } = await import("drizzle-orm");
    m = {
      signIn: await import("@/lib/auth/sign-in"),
      auth: (await import("@/lib/auth/auth")).auth,
      db,
      schema: await import("@/db/schema"),
      sql,
      eq,
    };
    const created = await m.auth.api.createUser({ body: { email, name: "Test Investor", password, role: "investor" } });
    userId = created.user.id;
  });

  afterAll(async () => {
    if (!m) return;
    await m.db.delete(m.schema.users).where(m.eq(m.schema.users.id, userId));
    await m.db.execute(m.sql`delete from login_throttle`);
  });

  const auditFor = async (id: string) =>
    (await m.db.select().from(m.schema.auditEvents).where(m.eq(m.schema.auditEvents.userId, id))).map((e) => e.eventType);

  it("stores only a hash of the password", async () => {
    const [account] = await m.db.select().from(m.schema.accounts).where(m.eq(m.schema.accounts.userId, userId));
    expect(account.password).toBeTruthy();
    expect(account.password).not.toContain(password);
    expect(account.password!.length).toBeGreaterThan(100);
  });

  it("signs in with the right password and records it", async () => {
    const result = await m.signIn.signInWithPassword({ email: email.toUpperCase(), password }, headersFrom());
    expect(result.ok).toBe(true);
    const sessions = await m.db.select().from(m.schema.sessions).where(m.eq(m.schema.sessions.userId, userId));
    expect(sessions.length).toBe(1);
    expect(sessions[0].ipAddress).toBe(ip);
    expect(await auditFor(userId)).toContain("sign_in_succeeded");
  });

  it("gives the same message for a wrong password and an unknown email", async () => {
    const wrong = await m.signIn.signInWithPassword({ email, password: "not the password at all" }, headersFrom("203.0.113.11"));
    const unknown = await m.signIn.signInWithPassword(
      { email: `nobody-${run}@example.com`, password: "not the password at all" },
      headersFrom("203.0.113.12"),
    );
    expect(wrong).toEqual({ ok: false, reason: "invalid", message: m.signIn.SIGN_IN_MESSAGES.invalid });
    expect(unknown).toEqual(wrong);
  });

  it("locks the account after five failures, even for the right password", async () => {
    // One failure already recorded above; four more reach the limit of five.
    const results = [];
    for (let i = 0; i < 4; i++)
      results.push(await m.signIn.signInWithPassword({ email, password: `wrong guess number ${i}` }, headersFrom("203.0.113.13")));
    expect(results.at(-1)).toEqual({ ok: false, reason: "locked", message: m.signIn.SIGN_IN_MESSAGES.locked });

    const correct = await m.signIn.signInWithPassword({ email, password }, headersFrom("203.0.113.14"));
    expect(correct).toEqual({ ok: false, reason: "locked", message: m.signIn.SIGN_IN_MESSAGES.locked });
    expect(await auditFor(userId)).toContain("sign_in_blocked");
  });

  it("locks unknown emails the same way, so lockouts reveal nothing", async () => {
    const ghost = `ghost-${run}@example.com`;
    let last;
    for (let i = 0; i < 5; i++) last = await m.signIn.signInWithPassword({ email: ghost, password: `guess ${i} for ghost` }, headersFrom("203.0.113.15"));
    expect(last).toEqual({ ok: false, reason: "locked", message: m.signIn.SIGN_IN_MESSAGES.locked });
  });

  it("stores throttle keys as hashes, never emails or IPs", async () => {
    const rows = await m.db.select().from(m.schema.loginThrottle);
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(row.keyHash).toMatch(/^[0-9a-f]{64}$/);
      expect(row.keyHash).not.toContain("@");
    }
  });

  it("refuses suspended users", async () => {
    await m.db.execute(m.sql`delete from login_throttle`);
    await m.db.update(m.schema.users).set({ banned: true }).where(m.eq(m.schema.users.id, userId));
    const result = await m.signIn.signInWithPassword({ email, password }, headersFrom("203.0.113.16"));
    expect(result.ok === false && result.reason).toBe("suspended");
    await m.db.update(m.schema.users).set({ banned: false }).where(m.eq(m.schema.users.id, userId));
  });

  it("keeps the audit log append-only", async () => {
    await expect(m.db.execute(m.sql`delete from audit_events where user_id = ${userId}`)).rejects.toThrow();
    await expect(m.db.execute(m.sql`update audit_events set details = '{}'::jsonb where user_id = ${userId}`)).rejects.toThrow();
  });
});
