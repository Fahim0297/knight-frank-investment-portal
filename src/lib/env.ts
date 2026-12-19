import { z } from "zod";

/**
 * Server settings, checked once at start-up so a missing or weak value fails
 * loudly instead of quietly weakening security. Values come from .env.local
 * on your machine and from encrypted environment variables on Vercel.
 */
const schema = z.object({
  DATABASE_URL: z.string().url(),
  BETTER_AUTH_SECRET: z
    .string()
    .min(32, "BETTER_AUTH_SECRET must be at least 32 characters. Generate one with: openssl rand -base64 32"),
  BETTER_AUTH_URL: z.string().url(),
  // Set to "off" only for automated tests that run without internet access.
  PASSWORD_BREACH_CHECK: z.enum(["on", "off"]).default("on"),
});

export const env = schema.parse(process.env);
