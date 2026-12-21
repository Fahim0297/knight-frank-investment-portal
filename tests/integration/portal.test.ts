// Region counts and listing queries against a seeded Postgres database. Skipped unless
// TEST_DATABASE_URL points at a disposable database.
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { prepareTestDatabase, TEST_DB } from "../support/test-database";
const readJson = (file: string) => JSON.parse(readFileSync(file, "utf8"));

/** Listings per region, counted straight from the data files. */
function expectedRegionCounts() {
  const regionOf = new Map<string, string>(
    readJson("data/reference/countries.json").map((c: { code: string; region_id: string }) => [c.code, c.region_id]),
  );
  const counts = new Map<string, number>();
  const add = (region: string) => counts.set(region, (counts.get(region) ?? 0) + 1);
  const source = readJson("data/source/uk-private-office-oct-2024.json");
  for (const l of source.listings ?? source) if (l.include) add(regionOf.get(l.country_code ?? "GB")!);
  const sample = readJson("data/sample/illustrative-listings.json");
  for (const l of sample.listings) add(regionOf.get(l.country_code)!);
  return counts;
}

describe.skipIf(!TEST_DB)("portal data (database)", () => {
  let q: typeof import("@/lib/portal/queries");
  let summaries: typeof import("@/lib/portal/summaries");
  let filtersModule: typeof import("@/lib/portal/listing-filters");

  beforeAll(async () => {
    await prepareTestDatabase();
    q = await import("@/lib/portal/queries");
    summaries = await import("@/lib/portal/summaries");
    filtersModule = await import("@/lib/portal/listing-filters");
  }, 120_000);

  it("counts every region's listings as the data files do", async () => {
    const cells = await q.getListingCells();
    const expected = expectedRegionCounts();
    const { regions } = await q.getReference();
    expect(regions.map((r) => r.id)).toEqual(["asia", "australia", "europe", "uk", "usa", "africa", "middle-east", "rest-of-world"]);
    for (const r of regions) {
      expect(summaries.rollup(cells.filter((c) => c.regionId === r.id)).listings, r.name).toBe(expected.get(r.id) ?? 0);
    }
  });

  it("marks only the UK as Knight Frank data", async () => {
    const cells = await q.getListingCells();
    const sampleByRegion = (id: string) => summaries.rollup(cells.filter((c) => c.regionId === id)).allSample;
    expect(sampleByRegion("uk")).toBe(false);
    expect(sampleByRegion("middle-east")).toBe(true);
  });

  it("answers the brief's example: Middle East logistics, then Europe hotels", async () => {
    const logistics = await q.getListingPage({ regionId: "middle-east", countryCode: null, asset: "industrial" });
    expect(logistics.total).toBeGreaterThan(0);
    const hotels = await q.getListingPage({ regionId: "europe", countryCode: null, asset: "hotels" });
    expect(hotels.total).toBeGreaterThan(0);
    expect(hotels.items.every((l) => l.assetClassId === "hotels" && l.regionId === "europe")).toBe(true);
  });

  const everything = async (params: Record<string, string | string[]>) => {
    const filters = { ...filtersModule.parseListingFilters(params), page: 1 };
    const view = { regionId: null, countryCode: null, asset: "all", filters };
    const first = await q.getListingPage(view);
    const rest = await Promise.all(
      Array.from({ length: first.pageCount - 1 }, (_, i) => q.getListingPage({ ...view, filters: { ...filters, page: i + 2 } })),
    );
    return { total: first.total, items: [first, ...rest].flatMap((p) => p.items) };
  };

  it("filters by yield, price, income, size and tenure", async () => {
    const r = await everything({ yield_min: "6", price_max: "100000000", tenure: "freehold", size_min: "10000" });
    expect(r.total).toBe(r.items.length);
    expect(r.total).toBeGreaterThan(0);
    for (const l of r.items) {
      expect(l.netInitialYieldPct).toBeGreaterThanOrEqual(6);
      expect(l.tenure).toBe("freehold");
      expect(l.sizeSqFt).toBeGreaterThanOrEqual(10_000);
    }
    const income = await everything({ income_min: "1000000" });
    const { db } = await import("@/db");
    const { sql } = await import("drizzle-orm");
    const [{ n }] = await db.execute<{ n: number }>(sql`select count(*)::int as n from property_listings where annual_income_gbp >= 1000000`);
    expect(income.total).toBe(n);
  });

  it("compares prices in GBP whatever the listing's currency", async () => {
    const r = await everything({ price_min: "50000000" });
    expect(r.items.some((l) => l.currencyCode !== "GBP")).toBe(true);
    const { db } = await import("@/db");
    const { sql } = await import("drizzle-orm");
    const [{ n }] = await db.execute<{ n: number }>(sql`select count(*)::int as n from property_listings where asking_price_gbp >= 50000000`);
    expect(r.total).toBe(n);
  });

  it("searches every word, and treats % and _ as plain characters", async () => {
    const r = await everything({ q: "data centre" });
    expect(r.total).toBeGreaterThan(0);
    const matches = (l: { name: string; summary: string | null; propertyType: string }) =>
      `${l.name} ${l.summary} ${l.propertyType}`.toLowerCase();
    expect(r.items.some((l) => matches(l).includes("data"))).toBe(true);
    expect(r.total).toBe(5);
    expect(r.items.map((l) => l.name)).toContain("Ashburn Data Center Campus");
    expect(q.spellingVariants("center")).toEqual(["center", "centre"]);
    expect((await everything({ q: "%" })).total).toBeLessThan(10);
    expect((await everything({ q: "_" })).total).toBe(0);
    expect(q.escapeLike("50%_a\\b")).toBe("50\\%\\_a\\\\b");
  });

  it("filters by city and pages through results", async () => {
    const london = await everything({ city: "London" });
    expect(london.total).toBeGreaterThan(0);
    expect(london.items.every((l) => l.city === "London")).toBe(true);
    const all = await everything({});
    expect(all.total).toBe(102);
    expect(new Set(all.items.map((l) => l.referenceCode)).size).toBe(102);
  });

  it("narrows the explorer's counts with the same filters", async () => {
    const filters = filtersModule.parseListingFilters({ yield_min: "7" });
    const cells = await q.getListingCells(filters);
    const page = await q.getListingPage({ regionId: null, countryCode: null, asset: "all", filters });
    expect(summaries.rollup(cells).listings).toBe(page.total);
  });

  it("gives every listed country a map code", async () => {
    const { countries } = await q.getReference();
    const listed = new Set((await q.getListingCells()).map((c) => c.countryCode));
    expect(countries.filter((c) => listed.has(c.code) && !c.numericCode)).toEqual([]);
  });

  it("only accepts known currencies as a display preference", async () => {
    const { db } = await import("@/db");
    const { sql } = await import("drizzle-orm");
    await expect(
      db.execute(sql`insert into users (id, name, email, email_verified, preferred_currency) values (gen_random_uuid(), 'x', ${`fk-${Date.now()}@example.com`}, false, 'XYZ')`),
    ).rejects.toThrow();
  });
});
