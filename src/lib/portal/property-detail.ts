import "server-only";
import { and, asc, desc, eq, ne, sql } from "drizzle-orm";
import { cache } from "react";
import { db } from "@/db";
import {
  enquiries,
  imDownloads,
  interestRegistrations,
  ndaAgreements,
  properties,
  propertyDataNotes,
  propertyHighlights,
  propertyImages,
  propertyListings,
} from "@/db/schema";
import { type ListingSummary, listingSummaryColumns } from "./queries";

/** A published listing with everything its detail page shows, or null. */
export const getPropertyDetail = cache(async (slug: string) => {
  if (!/^[a-z0-9-]{1,120}$/.test(slug)) return null;
  const [row] = await db
    .select({
      listing: listingSummaryColumns,
      id: properties.id,
      address: properties.address,
      postcode: properties.postcode,
      latitude: properties.latitude,
      longitude: properties.longitude,
      saleMethod: properties.saleMethod,
      isKnightFrankSale: properties.isKnightFrankSale,
      statedPricePerSqFt: properties.statedPricePerSqFt,
      sizeNote: properties.sizeNote,
      roomCount: properties.roomCount,
      unitCount: properties.unitCount,
      tenureNote: properties.tenureNote,
      occupancy: properties.occupancy,
      tenants: properties.tenants,
      waultYears: properties.waultYears,
      waultToBreakYears: properties.waultToBreakYears,
      sourceDocument: properties.sourceDocument,
      sourcePage: properties.sourcePage,
      countryCode: propertyListings.countryCode,
    })
    .from(propertyListings)
    .innerJoin(properties, eq(properties.referenceCode, propertyListings.referenceCode))
    .where(eq(propertyListings.slug, slug));
  if (!row) return null;

  const [images, highlights, notes] = await Promise.all([
    db
      .select({ fileName: propertyImages.fileName, altText: propertyImages.altText })
      .from(propertyImages)
      .where(eq(propertyImages.propertyId, row.id))
      .orderBy(asc(propertyImages.displayOrder)),
    db
      .select({ text: propertyHighlights.text })
      .from(propertyHighlights)
      .where(eq(propertyHighlights.propertyId, row.id))
      .orderBy(asc(propertyHighlights.displayOrder)),
    db
      .select({ fieldName: propertyDataNotes.fieldName, issue: propertyDataNotes.issue, actionTaken: propertyDataNotes.actionTaken })
      .from(propertyDataNotes)
      .where(eq(propertyDataNotes.propertyId, row.id)),
  ]);
  return { ...row, images, highlights: highlights.map((h) => h.text), notes };
});

export type PropertyDetail = NonNullable<Awaited<ReturnType<typeof getPropertyDetail>>>;

/** Same asset class, nearest geography first, then closest in price. */
export async function getSimilarListings(detail: PropertyDetail, limit = 3): Promise<ListingSummary[]> {
  const l = propertyListings;
  const price = detail.listing.askingPriceGbp ?? 0;
  return db
    .select(listingSummaryColumns)
    .from(l)
    .where(and(eq(l.assetClassId, detail.listing.assetClassId), ne(l.referenceCode, detail.listing.referenceCode)))
    .orderBy(
      desc(sql`${l.countryCode} = ${detail.countryCode}`),
      desc(sql`${l.regionId} = ${detail.listing.regionId}`),
      sql`abs(coalesce(${l.askingPriceGbp}, 0) - ${price})`,
    )
    .limit(limit);
}

/** The investor's NDA, downloads and latest enquiry for one property. */
export async function getInvestorState(userId: string, propertyId: string) {
  const [[interest], [nda], [downloads], [enquiry]] = await Promise.all([
    db
      .select({ registeredAt: interestRegistrations.registeredAt })
      .from(interestRegistrations)
      .where(and(eq(interestRegistrations.userId, userId), eq(interestRegistrations.propertyId, propertyId))),
    db
      .select({ agreedAt: ndaAgreements.agreedAt, signedName: ndaAgreements.signedName })
      .from(ndaAgreements)
      .where(and(eq(ndaAgreements.userId, userId), eq(ndaAgreements.propertyId, propertyId))),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(imDownloads)
      .where(and(eq(imDownloads.userId, userId), eq(imDownloads.propertyId, propertyId))),
    db
      .select({ createdAt: enquiries.createdAt, topic: enquiries.topic })
      .from(enquiries)
      .where(and(eq(enquiries.userId, userId), eq(enquiries.propertyId, propertyId)))
      .orderBy(desc(enquiries.createdAt))
      .limit(1),
  ]);
  return { interest: interest ?? null, nda: nda ?? null, downloads: downloads.count, lastEnquiry: enquiry ?? null };
}
