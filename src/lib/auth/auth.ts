/**
 * Better Auth configuration: who can sign in and how sessions work.
 *
 * Every auth action runs on the server through our own server actions
 * (src/app/(auth)/actions.ts and src/app/(portal)/account/actions.ts), which
 * add throttling and audit logging. There is deliberately no public
 * /api/auth endpoint, so nothing can bypass those checks.
 */
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { admin } from "better-auth/plugins/admin";
import { adminAc, userAc } from "better-auth/plugins/admin/access";
import { haveIBeenPwned } from "better-auth/plugins/haveibeenpwned";
import { db } from "@/db";
import { accounts, sessions, users, verifications } from "@/db/schema";
import { env } from "@/lib/env";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "./password-policy";

const SEVEN_DAYS = 60 * 60 * 24 * 7;
const ONE_DAY = 60 * 60 * 24;

export const auth = betterAuth({
  appName: "Knight Frank Investment Portal",
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: [env.BETTER_AUTH_URL],
  telemetry: { enabled: false }, // send nothing about this app to third parties

  database: drizzleAdapter(db, {
    provider: "pg",
    schema: { user: users, session: sessions, account: accounts, verification: verifications },
  }),

  emailAndPassword: {
    enabled: true,
    disableSignUp: true, // invite only: accounts are created by an admin
    minPasswordLength: PASSWORD_MIN_LENGTH,
    maxPasswordLength: PASSWORD_MAX_LENGTH,
    revokeSessionsOnPasswordReset: true,
  },

  session: {
    expiresIn: SEVEN_DAYS, // signed out after 7 days
    updateAge: ONE_DAY, // expiry is extended at most once a day while in use
    // No cookie cache: every request checks the database, so ending a
    // session or suspending a user takes effect immediately.
    cookieCache: { enabled: false },
  },

  user: {
    additionalFields: {
      company: { type: "string", required: false, input: false },
    },
  },

  advanced: {
    cookiePrefix: "kf-portal",
    useSecureCookies: env.BETTER_AUTH_URL.startsWith("https://"),
    defaultCookieAttributes: { httpOnly: true, sameSite: "lax", path: "/" },
    database: { generateId: "uuid" },
    ipAddress: { ipAddressHeaders: ["x-forwarded-for", "x-real-ip"] },
  },

  plugins: [
    // Two roles. Investors get Better Auth's basic user permissions (none over
    // other accounts); admins can create users, reset passwords and suspend access.
    admin({ roles: { investor: userAc, admin: adminAc }, defaultRole: "investor", adminRoles: ["admin"] }),
    // Rejects passwords found in known data breaches. Only the first five
    // characters of the password's SHA-1 hash leave the server.
    haveIBeenPwned({ enabled: env.PASSWORD_BREACH_CHECK === "on" }),
    nextCookies(), // must stay last: writes session cookies from server actions
  ],
});

export type Session = typeof auth.$Infer.Session;
