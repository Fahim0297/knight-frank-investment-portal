import { z } from "zod";

const optional = <T extends z.ZodType>(type: T) => z.preprocess((v) => (v === "" ? undefined : v), type.optional());
const isLocalHost = (url: URL) => ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);

// Validated at start-up so a missing or weak setting fails loudly.
const schema = z
  .object({
    DATABASE_URL: z.string().url(),
    BETTER_AUTH_SECRET: z
      .string()
      .min(32, "BETTER_AUTH_SECRET must be at least 32 characters. Generate one with: openssl rand -base64 32"),
    BETTER_AUTH_URL: z.string().url(),
    // "off" only for automated tests without internet access
    PASSWORD_BREACH_CHECK: z.enum(["on", "off"]).default("on"),
    // Optional open language model for the assistant; without one it uses the built-in rules
    ASSISTANT_LLM_URL: optional(
      z
        .string()
        .url()
        .refine((v) => new URL(v).protocol === "https:" || isLocalHost(new URL(v)), "ASSISTANT_LLM_URL must use https unless it is a local server"),
    ),
    ASSISTANT_LLM_MODELS: z
      .string()
      .default("")
      .transform((v) =>
        v
          .split(",")
          .map((m) => m.trim())
          .filter(Boolean),
      ),
    ASSISTANT_LLM_API_KEY: optional(z.string()),
    ASSISTANT_LLM_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60000).default(8000),
  })
  .refine((e) => !e.ASSISTANT_LLM_URL || e.ASSISTANT_LLM_MODELS.length > 0, {
    message: "ASSISTANT_LLM_MODELS must name at least one model when ASSISTANT_LLM_URL is set",
    path: ["ASSISTANT_LLM_MODELS"],
  });

export const env = schema.parse(process.env);
