import "server-only";
import { and, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import { enquiries, imDownloads, interestRegistrations, ndaAgreements } from "@/db/schema";
import { ENQUIRIES_PER_HOUR, INTEREST_REGISTRATIONS_PER_HOUR, NDA_TERMS_VERSION } from "./investor-rules";

/** Records a lead; registering again keeps the first date. Returns true when newly registered. */
export async function registerInterest(userId: string, propertyId: string) {
  const inserted = await db
    .insert(interestRegistrations)
    .values({ userId, propertyId })
    .onConflictDoNothing({ target: [interestRegistrations.userId, interestRegistrations.propertyId] })
    .returning({ id: interestRegistrations.id });
  return inserted.length > 0;
}

export async function interestLimitReached(userId: string) {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(interestRegistrations)
    .where(and(eq(interestRegistrations.userId, userId), gte(interestRegistrations.registeredAt, sql`now() - interval '1 hour'`)));
  return row.count >= INTEREST_REGISTRATIONS_PER_HOUR;
}

/** When the investor signed this property's NDA, or null if they have not. */
export async function ndaSignedAt(userId: string, propertyId: string): Promise<Date | null> {
  const [row] = await db
    .select({ agreedAt: ndaAgreements.agreedAt })
    .from(ndaAgreements)
    .where(and(eq(ndaAgreements.userId, userId), eq(ndaAgreements.propertyId, propertyId)));
  return row?.agreedAt ?? null;
}

/** Records the agreement; signing again keeps the first agreement. Returns true when newly signed. */
export async function signNda(input: { userId: string; propertyId: string; signedName: string; company: string | null }) {
  const inserted = await db
    .insert(ndaAgreements)
    .values({ ...input, termsVersion: NDA_TERMS_VERSION })
    .onConflictDoNothing({ target: [ndaAgreements.userId, ndaAgreements.propertyId] })
    .returning({ id: ndaAgreements.id });
  return inserted.length > 0;
}

export async function recordMemorandumDownload(userId: string, propertyId: string) {
  await db.insert(imDownloads).values({ userId, propertyId });
}

export async function enquiriesInLastHour(userId: string) {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(enquiries)
    .where(and(eq(enquiries.userId, userId), gte(enquiries.createdAt, sql`now() - interval '1 hour'`)));
  return row.count;
}

export const enquiryLimitReached = async (userId: string) => (await enquiriesInLastHour(userId)) >= ENQUIRIES_PER_HOUR;

export async function createEnquiry(input: typeof enquiries.$inferInsert) {
  const [row] = await db.insert(enquiries).values(input).returning({ id: enquiries.id, createdAt: enquiries.createdAt });
  return row;
}
