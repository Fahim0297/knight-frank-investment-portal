// Throttle rules without database access. Per email: 5 failures in 15 minutes locks it for
// 15 minutes. Per IP: limit 20, since an office can share one address.
import { createHash } from "node:crypto";

export const THROTTLE_WINDOW_MS = 15 * 60 * 1000;
export const LOCK_DURATION_MS = 15 * 60 * 1000;
export const EMAIL_FAILURE_LIMIT = 5;
export const IP_FAILURE_LIMIT = 20;

export type ThrottleState = { failedAttempts: number; windowStartedAt: Date; lockedUntil: Date | null };

export const throttleKey = (kind: "email" | "ip", value: string) =>
  createHash("sha256").update(`${kind}:${value.trim().toLowerCase()}`).digest("hex");

export function nextStateAfterFailure(previous: ThrottleState | undefined, now: Date, limit: number): ThrottleState {
  const windowExpired = !previous || now.getTime() - previous.windowStartedAt.getTime() > THROTTLE_WINDOW_MS;
  const failedAttempts = windowExpired ? 1 : previous.failedAttempts + 1;
  const windowStartedAt = windowExpired ? now : previous.windowStartedAt;
  const lockedUntil =
    failedAttempts >= limit ? new Date(now.getTime() + LOCK_DURATION_MS) : windowExpired ? null : (previous?.lockedUntil ?? null);
  return { failedAttempts, windowStartedAt, lockedUntil };
}

export const isLocked = (state: Pick<ThrottleState, "lockedUntil"> | undefined, now: Date) =>
  !!state?.lockedUntil && state.lockedUntil.getTime() > now.getTime();
