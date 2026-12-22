import "server-only";
import { and, count, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { properties, propertyListings, shortlistItems } from "@/db/schema";
import { listingSummaryColumns } from "./queries";

export const SHORTLIST_LIMIT = 50;
export const COMPARE_LIMIT = 4;

/** Slugs of the investor's shortlisted properties, for marking cards. */
export async function getShortlistedSlugs(userId: string) {
  const rows = await db
    .select({ slug: properties.slug })
    .from(shortlistItems)
    .innerJoin(properties, eq(properties.id, shortlistItems.propertyId))
    .where(eq(shortlistItems.userId, userId));
  return new Set(rows.map((r) => r.slug));
}

export async function shortlistCount(userId: string) {
  const [row] = await db.select({ n: count() }).from(shortlistItems).where(eq(shortlistItems.userId, userId));
  return row.n;
}

/** The shortlist with everything a card and the comparison need, most recently added first. Archived listings drop out. */
export async function getShortlist(userId: string) {
  return db
    .select({
      ...listingSummaryColumns,
      annualIncomeGbp: propertyListings.annualIncomeGbp,
      occupancy: properties.occupancy,
      tenants: properties.tenants,
      addedAt: shortlistItems.addedAt,
    })
    .from(shortlistItems)
    .innerJoin(properties, eq(properties.id, shortlistItems.propertyId))
    .innerJoin(propertyListings, eq(propertyListings.referenceCode, properties.referenceCode))
    .where(eq(shortlistItems.userId, userId))
    .orderBy(desc(shortlistItems.addedAt));
}
export type ShortlistEntry = Awaited<ReturnType<typeof getShortlist>>[number];

/** Adds a property; false when the shortlist is already full. Adding twice is harmless. */
export async function addToShortlist(userId: string, propertyId: string) {
  if ((await shortlistCount(userId)) >= SHORTLIST_LIMIT) return false;
  await db.insert(shortlistItems).values({ userId, propertyId }).onConflictDoNothing();
  return true;
}

export async function removeFromShortlist(userId: string, propertyId: string) {
  await db.delete(shortlistItems).where(and(eq(shortlistItems.userId, userId), eq(shortlistItems.propertyId, propertyId)));
}

/** Which shortlisted properties to compare: those asked for, or the most recent ones. */
export function chooseForComparison(entries: { slug: string }[], requested: string[]) {
  const wanted = new Set(requested);
  const chosen = requested.length ? entries.filter((e) => wanted.has(e.slug)) : entries;
  return chosen.slice(0, COMPARE_LIMIT).map((e) => e.slug);
}

