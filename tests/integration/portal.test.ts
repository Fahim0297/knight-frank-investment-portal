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

  beforeAll(async () => {
    await prepareTestDatabase();
    q = await import("@/lib/portal/queries");
    summaries = await import("@/lib/portal/summaries");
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
    const logistics = await q.getListings({ regionId: "middle-east", countryCode: null, asset: "industrial" });
    expect(logistics.length).toBeGreaterThan(0);
    const hotels = await q.getListings({ regionId: "europe", countryCode: null, asset: "hotels" });
    expect(hotels.length).toBeGreaterThan(0);
    expect(hotels.every((l) => l.assetClass === "Hotels")).toBe(true);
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
