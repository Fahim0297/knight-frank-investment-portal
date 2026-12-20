"use server";

import { APIError } from "better-auth/api";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { db } from "@/db";
import { sessions } from "@/db/schema";
import { auth } from "@/lib/auth/auth";
import { recordAuditEvent } from "@/lib/auth/audit";
import { getActiveLock, recordFailedSignIn } from "@/lib/auth/login-throttle";
import { passwordSchema, PASSWORD_MAX_LENGTH } from "@/lib/auth/password-policy";
import { getRequestInfo } from "@/lib/auth/request-info";
import { requireUser } from "@/lib/auth/session";
import { SIGN_IN_MESSAGES } from "@/lib/auth/sign-in";

const currentPasswordWrong = (attemptsLeft: number) =>
  `Your current password is incorrect. ${attemptsLeft === 1 ? "1 attempt" : `${attemptsLeft} attempts`} left before changes are paused for 15 minutes.`;

export type ChangePasswordState = {
  status?: "success" | "error";
  message?: string;
  fieldErrors?: Partial<Record<"currentPassword" | "newPassword" | "confirmPassword", string>>;
};

const changePasswordInput = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password.").max(PASSWORD_MAX_LENGTH),
    newPassword: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((v) => v.newPassword === v.confirmPassword, { path: ["confirmPassword"], message: "The new passwords do not match." })
  .refine((v) => v.newPassword !== v.currentPassword, {
    path: ["newPassword"],
    message: "Choose a password different from your current one.",
  });

export async function changePasswordAction(_previous: ChangePasswordState, formData: FormData): Promise<ChangePasswordState> {
  const { user } = await requireUser();
  const requestHeaders = await headers();
  const request = getRequestInfo(requestHeaders);

  const parsed = changePasswordInput.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const fieldErrors: ChangePasswordState["fieldErrors"] = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0] as keyof NonNullable<ChangePasswordState["fieldErrors"]>;
      fieldErrors[field] ??= issue.message;
    }
    return { status: "error", fieldErrors };
  }

  // Wrong current passwords count towards the sign-in lockout
  if (await getActiveLock(user.email, request.ipAddress)) return { status: "error", message: SIGN_IN_MESSAGES.locked };

  try {
    await auth.api.changePassword({
      body: { currentPassword: parsed.data.currentPassword, newPassword: parsed.data.newPassword, revokeOtherSessions: true },
      headers: requestHeaders,
    });
  } catch (error) {
    const code = error instanceof APIError ? (error.body as { code?: string } | undefined)?.code : undefined;
    if (code === "INVALID_PASSWORD") {
      const { lockedNow, attemptsLeft } = await recordFailedSignIn(user.email, request.ipAddress);
      if (lockedNow) return { status: "error", message: SIGN_IN_MESSAGES.locked };
      return { status: "error", fieldErrors: { currentPassword: currentPasswordWrong(attemptsLeft) } };
    }
    if (code === "PASSWORD_COMPROMISED")
      return {
        status: "error",
        fieldErrors: { newPassword: "This password has appeared in a data breach. Please choose another." },
      };
    console.error("Change password error:", error instanceof Error ? error.message : "unknown error");
    return { status: "error", message: "Your password could not be changed. Please try again." };
  }

  await recordAuditEvent({ eventType: "password_changed", userId: user.id, request });
  revalidatePath("/account");
  return { status: "success", message: "Password changed. Any other devices have been signed out." };
}

export async function revokeSessionAction(formData: FormData) {
  const { user, session: current } = await requireUser();
  const sessionId = z.string().uuid().safeParse(formData.get("sessionId"));
  if (!sessionId.success || sessionId.data === current.id) return;

  // Token looked up server-side, scoped to this user's sessions; it never reaches the browser
  const [target] = await db
    .select({ token: sessions.token })
    .from(sessions)
    .where(and(eq(sessions.id, sessionId.data), eq(sessions.userId, user.id)))
    .limit(1);
  if (!target) return;

  const requestHeaders = await headers();
  await auth.api.revokeSession({ body: { token: target.token }, headers: requestHeaders });
  await recordAuditEvent({ eventType: "sessions_revoked", userId: user.id, request: getRequestInfo(requestHeaders), details: { count: 1 } });
  revalidatePath("/account");
}

export async function revokeOtherSessionsAction() {
  const { user } = await requireUser();
  const requestHeaders = await headers();
  await auth.api.revokeOtherSessions({ headers: requestHeaders });
  await recordAuditEvent({ eventType: "sessions_revoked", userId: user.id, request: getRequestInfo(requestHeaders), details: { scope: "others" } });
  revalidatePath("/account");
}
