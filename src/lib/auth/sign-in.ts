// Sign-in with throttling and audit logging, kept outside the server action so it can be tested.
import { APIError } from "better-auth/api";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { users } from "@/db/schema";
import { auth } from "./auth";
import { recordAuditEvent } from "./audit";
import { clearFailedSignIns, getActiveLock, recordFailedSignIn } from "./login-throttle";
import { emailSchema, PASSWORD_MAX_LENGTH } from "./password-policy";
import { getRequestInfo } from "./request-info";

export const SIGN_IN_MESSAGES = {
  invalid: "Email or password is incorrect.",
  locked: "Too many failed attempts. Please wait 15 minutes and try again.",
  suspended: "This account is suspended. Please contact your Knight Frank relationship manager.",
  unavailable: "Sign-in is temporarily unavailable. Please try again shortly.",
} as const;

/** Same wording whether or not the email exists, so it reveals nothing about accounts. */
export function invalidWithAttemptsLeft(attemptsLeft: number) {
  const attempts = attemptsLeft === 1 ? "1 attempt" : `${attemptsLeft} attempts`;
  return `${SIGN_IN_MESSAGES.invalid} ${attempts} left before sign-in is paused for 15 minutes.`;
}

export type SignInResult =
  | { ok: true; userId: string }
  | { ok: false; reason: keyof typeof SIGN_IN_MESSAGES | "validation"; message: string };

const signInInput = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password.").max(PASSWORD_MAX_LENGTH, SIGN_IN_MESSAGES.invalid),
});

async function findUserId(email: string) {
  const [row] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  return row?.id ?? null;
}

export async function signInWithPassword(raw: { email: unknown; password: unknown }, headers: Headers): Promise<SignInResult> {
  const parsed = signInInput.safeParse(raw);
  if (!parsed.success) return { ok: false, reason: "validation", message: parsed.error.issues[0].message };
  const { email, password } = parsed.data;
  const request = getRequestInfo(headers);

  if (await getActiveLock(email, request.ipAddress)) {
    await recordAuditEvent({ eventType: "sign_in_blocked", userId: await findUserId(email), request });
    return { ok: false, reason: "locked", message: SIGN_IN_MESSAGES.locked };
  }

  try {
    const result = await auth.api.signInEmail({ body: { email, password, rememberMe: true }, headers });
    await clearFailedSignIns(email);
    await recordAuditEvent({ eventType: "sign_in_succeeded", userId: result.user.id, request });
    return { ok: true, userId: result.user.id };
  } catch (error) {
    if (!(error instanceof APIError)) {
      console.error("Sign-in error:", error instanceof Error ? error.message : "unknown error");
      return { ok: false, reason: "unavailable", message: SIGN_IN_MESSAGES.unavailable };
    }
    const userId = await findUserId(email);
    const code = (error.body as { code?: string } | undefined)?.code;

    if (code === "BANNED_USER") {
      await recordAuditEvent({ eventType: "sign_in_failed", userId, request, details: { reason: "suspended" } });
      return { ok: false, reason: "suspended", message: SIGN_IN_MESSAGES.suspended };
    }

    const { lockedNow, attemptsLeft } = await recordFailedSignIn(email, request.ipAddress);
    await recordAuditEvent({
      eventType: lockedNow ? "sign_in_blocked" : "sign_in_failed",
      userId,
      request,
      details: { reason: userId ? "wrong_password" : "unknown_email", ...(lockedNow ? { locked: true } : {}) },
    });
    return lockedNow
      ? { ok: false, reason: "locked", message: SIGN_IN_MESSAGES.locked }
      : { ok: false, reason: "invalid", message: invalidWithAttemptsLeft(attemptsLeft) };
  }
}
