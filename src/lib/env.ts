import { z } from "zod";

// Validated at start-up so a missing or weak setting fails loudly.
const schema = z.object({
  DATABASE_URL: z.string().url(),
  BETTER_AUTH_SECRET: z
    .string()
    .min(32, "BETTER_AUTH_SECRET must be at least 32 characters. Generate one with: openssl rand -base64 32"),
  BETTER_AUTH_URL: z.string().url(),
  // "off" only for automated tests without internet access
  PASSWORD_BREACH_CHECK: z.enum(["on", "off"]).default("on"),
});

export const env = schema.parse(process.env);
