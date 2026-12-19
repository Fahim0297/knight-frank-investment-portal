/**
 * Accounts, sign-in and security records.
 *
 * users, sessions, accounts and verifications are the tables Better Auth
 * expects (field names in TypeScript must match Better Auth's; the database
 * columns are snake_case). login_throttle and audit_events are our own.
 *
 * Passwords are never stored: accounts.password holds a salted scrypt hash.
 */
import {
  boolean,
  index,
  inet,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

export const userRole = pgEnum("user_role", ["investor", "admin"]);

/** People who can sign in. Accounts are created by an admin; there is no public sign-up. */
export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(), // stored lower-case
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  company: text("company"),
  role: userRole("role").notNull().default("investor"),
  banned: boolean("banned").notNull().default(false), // true = access suspended by an admin
  banReason: text("ban_reason"),
  banExpires: timestamp("ban_expires", { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** One row per signed-in device. Deleting a row signs that device out. */
export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(), // random value held in the session cookie
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    impersonatedBy: uuid("impersonated_by"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

/** How a user signs in. For email and password, `password` is the scrypt hash. */
export const accounts = pgTable(
  "accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(), // 'credential' for email and password
    password: text("password"), // salted scrypt hash, never the password itself
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("accounts_user_idx").on(t.userId)],
);

/** Short-lived one-time values used by Better Auth. */
export const verifications = pgTable("verifications", {
  id: uuid("id").primaryKey().defaultRandom(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/**
 * Failed sign-in counters, one row per email address and per IP address.
 * Keys are SHA-256 hashes, so typed emails and IPs are not stored here in
 * plain text. Applies equally to unknown emails, which stops anyone using
 * lockouts to discover which emails have accounts.
 */
export const loginThrottle = pgTable("login_throttle", {
  keyHash: text("key_hash").primaryKey(), // sha256('email:' + email) or sha256('ip:' + ip)
  failedAttempts: integer("failed_attempts").notNull().default(0),
  windowStartedAt: timestamp("window_started_at", { withTimezone: true }).notNull().defaultNow(),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
  updatedAt: updatedAt(),
});

export const auditEventType = pgEnum("audit_event_type", [
  "sign_in_succeeded",
  "sign_in_failed",
  "sign_in_blocked",
  "signed_out",
  "password_changed",
  "password_reset_by_admin",
  "sessions_revoked",
  "user_created",
]);

/** Append-only record of security events. Never updated or deleted by the app. */
export const auditEvents = pgTable(
  "audit_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
    eventType: auditEventType("event_type").notNull(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }), // null when the email matched no account
    actorUserId: uuid("actor_user_id").references(() => users.id, { onDelete: "set null" }), // who did it, if not the user
    ipAddress: inet("ip_address"),
    userAgent: text("user_agent"),
    details: jsonb("details").$type<Record<string, unknown>>(),
  },
  (t) => [index("audit_events_user_idx").on(t.userId), index("audit_events_time_idx").on(t.occurredAt)],
);
