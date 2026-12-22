// The shortlist against a seeded Postgres database.
// Skipped unless TEST_DATABASE_URL points at a disposable database.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { prepareTestDatabase, TEST_DB } from "../support/test-database";

vi.mock("server-only", () => ({}));

describe.skipIf(!TEST_DB)("shortlist (database)", () => {
  let shortlist: typeof import("@/lib/portal/shortlist");
  let idFor: (slug: string) => Promise<string>;
  let userId: string;
  const email = `shortlist-${Date.now()}@example.com`;

  beforeAll(async () => {
    const db = await prepareTestDatabase();
    const { users, properties } = await import("@/db/schema");
    const { eq } = await import("drizzle-orm");
    [{ id: userId }] = await db.insert(users).values({ name: "Shortlist Tester", email }).returning({ id: users.id });
    shortlist = await import("@/lib/portal/shortlist");
    idFor = async (slug) => (await db.select({ id: properties.id }).from(properties).where(eq(properties.slug, slug)))[0].id;
  }, 120_000);

  afterAll(async () => {
    const { db } = await import("@/db");
    const { users } = await import("@/db/schema");
    const { eq } = await import("drizzle-orm");
    if (userId) await db.delete(users).where(eq(users.id, userId));
  });

  it("adds, lists newest first, and removes", async () => {
    expect(await shortlist.addToShortlist(userId, await idFor("eq-bristol"))).toBe(true);
    expect(await shortlist.addToShortlist(userId, await idFor("eq-bristol"))).toBe(true); // twice is harmless
    expect(await shortlist.addToShortlist(userId, await idFor("ebro-valley-logistics-park-zaragoza"))).toBe(true);
    const entries = await shortlist.getShortlist(userId);
    expect(entries.map((e) => e.slug)).toEqual(["ebro-valley-logistics-park-zaragoza", "eq-bristol"]);
    expect(entries[0]).toMatchObject({ regionId: "europe", tenure: expect.any(String) });
    expect(await shortlist.shortlistCount(userId)).toBe(2);
    expect(await shortlist.getShortlistedSlugs(userId)).toEqual(new Set(["eq-bristol", "ebro-valley-logistics-park-zaragoza"]));

    await shortlist.removeFromShortlist(userId, await idFor("eq-bristol"));
    expect(await shortlist.getShortlistedSlugs(userId)).toEqual(new Set(["ebro-valley-logistics-park-zaragoza"]));
  });

  it("stops at the limit", async () => {
    const { db } = await import("@/db");
    const { properties } = await import("@/db/schema");
    const all = await db.select({ id: properties.id }).from(properties).limit(shortlist.SHORTLIST_LIMIT + 1);
    const results = [];
    for (const p of all) results.push(await shortlist.addToShortlist(userId, p.id));
    expect(results.filter(Boolean).length).toBeGreaterThanOrEqual(shortlist.SHORTLIST_LIMIT - 1);
    expect(results.at(-1)).toBe(false);
    expect(await shortlist.shortlistCount(userId)).toBe(shortlist.SHORTLIST_LIMIT);
  });
});

describe("choosing what to compare", () => {
  it("uses the properties asked for, in the shortlist's order, up to the limit", async () => {
    const { chooseForComparison, COMPARE_LIMIT } = await import("@/lib/portal/shortlist");
    const entries = ["a", "b", "c", "d", "e"].map((slug) => ({ slug }));
    expect(chooseForComparison(entries, [])).toEqual(["a", "b", "c", "d"].slice(0, COMPARE_LIMIT));
    expect(chooseForComparison(entries, ["e", "b", "not-shortlisted"])).toEqual(["b", "e"]);
  });
});
