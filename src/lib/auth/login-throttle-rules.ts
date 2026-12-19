/**
 * The pure throttle rules (no database), so they can be tested on their own.
 * See login-throttle.ts for how they are applied.
 */
import { createHash } from "node:crypto";

export const THROTTLE_WINDOW_MS = 15 * 60 * 1000;
export const LOCK_DURATION_MS = 15 * 60 * 1000;
export const EMAIL_FAILURE_LIMIT = 5;
export const IP_FAILURE_LIMIT = 20;

export type ThrottleState = { failedAttempts: number; windowStartedAt: Date; lockedUntil: Date | null };

export const throttleKey = (kind: "email" | "ip", value: string) =>
  createHash("sha256").update(`${kind}:${value.trim().toLowerCase()}`).digest("hex");

/** Pure rule: the counter after one more failure. */
export function nextStateAfterFailure(previous: ThrottleState | undefined, now: Date, limit: number): ThrottleState {
  const windowExpired = !previous || now.getTime() - previous.windowStartedAt.getTime() > THROTTLE_WINDOW_MS;
  const failedAttempts = windowExpired ? 1 : previous.failedAttempts + 1;
  const windowStartedAt = windowExpired ? now : previous.windowStartedAt;
  const lockedUntil =
    failedAttempts >= limit ? new Date(now.getTime() + LOCK_DURATION_MS) : windowExpired ? null : (previous?.lockedUntil ?? null);
  return { failedAttempts, windowStartedAt, lockedUntil };
}

/** Pure rule: is a counter currently locked? */
export const isLocked = (state: Pick<ThrottleState, "lockedUntil"> | undefined, now: Date) =>
  !!state?.lockedUntil && state.lockedUntil.getTime() > now.getTime();
