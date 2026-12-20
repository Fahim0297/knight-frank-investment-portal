// Database side of sign-in throttling. Limits and rules are in login-throttle-rules.ts.
import { eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { loginThrottle } from "@/db/schema";

import {
  EMAIL_FAILURE_LIMIT,
  IP_FAILURE_LIMIT,
  isLocked,
  nextStateAfterFailure,
  throttleKey,
} from "./login-throttle-rules";

export * from "./login-throttle-rules";

function keysFor(email: string, ipAddress: string | null) {
  const keys = [{ key: throttleKey("email", email), limit: EMAIL_FAILURE_LIMIT }];
  if (ipAddress) keys.push({ key: throttleKey("ip", ipAddress), limit: IP_FAILURE_LIMIT });
  return keys;
}

/** When the current lock ends, or null if not locked. */
export async function getActiveLock(email: string, ipAddress: string | null, now = new Date()): Promise<Date | null> {
  const keys = keysFor(email, ipAddress).map((k) => k.key);
  const rows = await db.select().from(loginThrottle).where(inArray(loginThrottle.keyHash, keys));
  const locks = rows.filter((r) => isLocked(r, now)).map((r) => r.lockedUntil!.getTime());
  return locks.length ? new Date(Math.max(...locks)) : null;
}

/** Whether this failure started a lock, and how many attempts remain before one. */
export async function recordFailedSignIn(
  email: string,
  ipAddress: string | null,
  now = new Date(),
): Promise<{ lockedNow: boolean; attemptsLeft: number }> {
  let lockedNow = false;
  let attemptsLeft = Number.POSITIVE_INFINITY;
  await db.transaction(async (tx) => {
    for (const { key, limit } of keysFor(email, ipAddress)) {
      const [previous] = await tx.select().from(loginThrottle).where(eq(loginThrottle.keyHash, key)).for("update");
      const next = nextStateAfterFailure(previous, now, limit);
      if (isLocked(next, now) && !isLocked(previous, now)) lockedNow = true;
      attemptsLeft = Math.min(attemptsLeft, Math.max(0, limit - next.failedAttempts));
      await tx
        .insert(loginThrottle)
        .values({ keyHash: key, ...next, updatedAt: now })
        .onConflictDoUpdate({ target: loginThrottle.keyHash, set: { ...next, updatedAt: now } });
    }
  });
  return { lockedNow, attemptsLeft };
}

export async function clearFailedSignIns(email: string) {
  await db.delete(loginThrottle).where(eq(loginThrottle.keyHash, throttleKey("email", email)));
}
