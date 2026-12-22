// Registered interest, NDA agreements, memorandum and enquiries against a seeded Postgres database.
// Skipped unless TEST_DATABASE_URL points at a disposable database.
import { PDFDocument } from "pdf-lib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prepareTestDatabase, TEST_DB } from "../support/test-database";

describe.skipIf(!TEST_DB)("investor journeys (database)", () => {
  let activity: typeof import("@/lib/portal/investor-activity");
  let detailModule: typeof import("@/lib/portal/property-detail");
  let userId: string;
  const email = `journeys-${Date.now()}@example.com`;

  beforeAll(async () => {
    const db = await prepareTestDatabase();
    const { users } = await import("@/db/schema");
    [{ id: userId }] = await db.insert(users).values({ name: "Journey Tester", email, company: "Test Capital" }).returning({ id: users.id });
    activity = await import("@/lib/portal/investor-activity");
    detailModule = await import("@/lib/portal/property-detail");
  }, 120_000);

  afterAll(async () => {
    const { db } = await import("@/db");
    const { users } = await import("@/db/schema");
    const { eq } = await import("drizzle-orm");
    if (userId) await db.delete(users).where(eq(users.id, userId));
  });

  it("loads a listing with its highlights, photo and coordinates", async () => {
    const detail = await detailModule.getPropertyDetail("eq-bristol");
    expect(detail?.listing.referenceCode).toBe("KF-UK-011");
    expect(detail?.highlights.length).toBeGreaterThan(0);
    expect(detail?.images.length).toBeGreaterThan(0);
    expect(detail?.latitude).not.toBeNull();
    expect(await detailModule.getPropertyDetail("../../etc/passwd")).toBeNull();
    expect(await detailModule.getPropertyDetail("no-such-listing")).toBeNull();
  });

  it("suggests similar listings of the same asset class, never the listing itself", async () => {
    const detail = (await detailModule.getPropertyDetail("eq-bristol"))!;
    const similar = await detailModule.getSimilarListings(detail);
    expect(similar).toHaveLength(3);
    expect(similar.every((s) => s.assetClassId === detail.listing.assetClassId && s.slug !== "eq-bristol")).toBe(true);
  });

  it("records registered interest once per investor and property", async () => {
    const detail = (await detailModule.getPropertyDetail("eq-bristol"))!;
    expect((await detailModule.getInvestorState(userId, detail.id)).interest).toBeNull();
    expect(await activity.registerInterest(userId, detail.id)).toBe(true);
    expect(await activity.registerInterest(userId, detail.id)).toBe(false);
    const { interest } = await detailModule.getInvestorState(userId, detail.id);
    expect(interest?.registeredAt).toBeInstanceOf(Date);
    expect(await activity.interestLimitReached(userId)).toBe(false);
  });

  it("keeps the memorandum locked until the NDA is signed, and records one agreement", async () => {
    const detail = (await detailModule.getPropertyDetail("eq-bristol"))!;
    expect(await activity.ndaSignedAt(userId, detail.id)).toBeNull();
    const input = { userId, propertyId: detail.id, signedName: "Journey Tester", company: "Test Capital" };
    expect(await activity.signNda(input)).toBe(true);
    expect(await activity.signNda(input)).toBe(false);
    expect(await activity.ndaSignedAt(userId, detail.id)).toBeInstanceOf(Date);
    const state = await detailModule.getInvestorState(userId, detail.id);
    expect(state.nda?.signedName).toBe("Journey Tester");
  });

  it("builds a watermarked memorandum for the investor", async () => {
    const { buildMemorandum } = await import("@/lib/portal/memorandum");
    const { getCurrencyTable } = await import("@/lib/portal/queries");
    for (const slug of ["eq-bristol", (await firstSampleSlug())!]) {
      const detail = (await detailModule.getPropertyDetail(slug))!;
      const bytes = await buildMemorandum(
        detail,
        { name: "Journey Tester", company: "Test Capital", preparedAt: new Date(), ndaSignedAt: new Date() },
        await getCurrencyTable(),
      );
      const pdf = await PDFDocument.load(bytes);
      expect(pdf.getPageCount()).toBeGreaterThanOrEqual(1);
      expect(pdf.getSubject()).toBe("Prepared for Journey Tester");
      expect(pdf.getTitle()).toContain(detail.listing.name);
    }
  });

  it("stores enquiries, requires a phone number at database level and limits the rate", async () => {
    const detail = (await detailModule.getPropertyDetail("eq-bristol"))!;
    const base = { userId, propertyId: detail.id, topic: "arrange_call" as const, message: "Please call." };
    await expect(activity.createEnquiry({ ...base, contactMethod: "phone", phone: null })).rejects.toThrow();
    for (let i = 0; i < 5; i++) await activity.createEnquiry({ ...base, contactMethod: "email" });
    expect(await activity.enquiryLimitReached(userId)).toBe(true);
  });
});

async function firstSampleSlug() {
  const { db } = await import("@/db");
  const { propertyListings } = await import("@/db/schema");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select({ slug: propertyListings.slug }).from(propertyListings).where(eq(propertyListings.isSampleData, true)).limit(1);
  return row?.slug;
}
