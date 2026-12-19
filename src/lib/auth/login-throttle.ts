/**
 * Slows down password guessing.
 *
 *  - Per email: 5 failed attempts within 15 minutes locks that email for 15 minutes.
 *  - Per IP address: 20 failed attempts within 15 minutes blocks that IP for 15 minutes
 *    (higher, because an office can share one IP).
 *
 * Unknown emails are counted exactly like real ones, so a lockout message
 * never reveals whether an account exists. Keys are stored as SHA-256 hashes.
 */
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

/** Returns the time the lock ends, or null if sign-in may proceed. */
export async function getActiveLock(email: string, ipAddress: string | null, now = new Date()): Promise<Date | null> {
  const keys = keysFor(email, ipAddress).map((k) => k.key);
  const rows = await db.select().from(loginThrottle).where(inArray(loginThrottle.keyHash, keys));
  const locks = rows.filter((r) => isLocked(r, now)).map((r) => r.lockedUntil!.getTime());
  return locks.length ? new Date(Math.max(...locks)) : null;
}

/** Counts a failed attempt. Returns true if this failure triggered a lock. */
export async function recordFailedSignIn(email: string, ipAddress: string | null, now = new Date()): Promise<boolean> {
  let lockedNow = false;
  await db.transaction(async (tx) => {
    for (const { key, limit } of keysFor(email, ipAddress)) {
      const [previous] = await tx.select().from(loginThrottle).where(eq(loginThrottle.keyHash, key)).for("update");
      const next = nextStateAfterFailure(previous, now, limit);
      if (isLocked(next, now) && !isLocked(previous, now)) lockedNow = true;
      await tx
        .insert(loginThrottle)
        .values({ keyHash: key, ...next, updatedAt: now })
        .onConflictDoUpdate({ target: loginThrottle.keyHash, set: { ...next, updatedAt: now } });
    }
  });
  return lockedNow;
}

/** A successful sign-in clears the email's counter. */
export async function clearFailedSignIns(email: string) {
  await db.delete(loginThrottle).where(eq(loginThrottle.keyHash, throttleKey("email", email)));
}
