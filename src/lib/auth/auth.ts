// Better Auth configuration. No /api/auth route is mounted: every auth call goes
// through our server actions, so throttling and audit logging cannot be bypassed.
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
  telemetry: { enabled: false },

  database: drizzleAdapter(db, {
    provider: "pg",
    schema: { user: users, session: sessions, account: accounts, verification: verifications },
  }),

  emailAndPassword: {
    enabled: true,
    disableSignUp: true, // invite only
    minPasswordLength: PASSWORD_MIN_LENGTH,
    maxPasswordLength: PASSWORD_MAX_LENGTH,
    revokeSessionsOnPasswordReset: true,
  },

  session: {
    expiresIn: SEVEN_DAYS,
    updateAge: ONE_DAY, // extend expiry at most once a day
    // Off so revoked sessions and suspended users are refused on the very next request.
    cookieCache: { enabled: false },
  },

  user: {
    additionalFields: {
      company: { type: "string", required: false, input: false },
      preferredCurrency: { type: "string", required: false, input: false, defaultValue: "GBP" },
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
    // Investors get no permissions over other accounts.
    admin({ roles: { investor: userAc, admin: adminAc }, defaultRole: "investor", adminRoles: ["admin"] }),
    // k-anonymity lookup: only the first five characters of the SHA-1 hash are sent.
    haveIBeenPwned({ enabled: env.PASSWORD_BREACH_CHECK === "on" }),
    nextCookies(), // must be last
  ],
});

export type Session = typeof auth.$Infer.Session;
