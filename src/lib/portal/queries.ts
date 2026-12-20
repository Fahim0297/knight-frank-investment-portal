import "server-only";
import { and, asc, eq, sql, type SQL } from "drizzle-orm";
import { cache } from "react";
import { db } from "@/db";
import { assetClasses, countries, currencies, propertyListings, regions } from "@/db/schema";
import type { ExplorerReference, ExplorerView } from "./explorer-params";
import type { CurrencyTable } from "./money";
import type { ListingCell } from "./summaries";

// Reference data and listing counts are small; each is read once per request.

export const getReference = cache(async () => {
  const [regionRows, countryRows, assetRows] = await Promise.all([
    db.select().from(regions).orderBy(asc(regions.displayOrder)),
    db.select().from(countries).orderBy(asc(countries.name)),
    db.select().from(assetClasses).orderBy(asc(assetClasses.displayOrder)),
  ]);
  return { regions: regionRows, countries: countryRows, assetClasses: assetRows };
});

export type Reference = Awaited<ReturnType<typeof getReference>>;

export const explorerReference = (ref: Reference): ExplorerReference => ({
  regionIds: ref.regions.map((r) => r.id),
  countries: ref.countries.map((c) => ({ code: c.code, regionId: c.regionId })),
  assetClassIds: ref.assetClasses.map((a) => a.id),
});

export const getCurrencyTable = cache(async (): Promise<CurrencyTable> => {
  const rows = await db
    .select({ code: currencies.code, symbol: currencies.symbol, unitsPerGbp: currencies.unitsPerGbp })
    .from(currencies);
  return Object.fromEntries(rows.map((r) => [r.code, r]));
});

/** When the stored exchange rates were taken. */
export const getRatesDate = cache(async (): Promise<Date> => {
  const [row] = await db.select({ latest: sql<Date>`max(${currencies.rateAsOf})`.mapWith(currencies.rateAsOf) }).from(currencies);
  return row.latest;
});

/** Listing counts and price ranges for every (region, country, asset class) that has listings. */
export const getListingCells = cache(async (): Promise<ListingCell[]> => {
  const rows = await db.execute<{
    region_id: string;
    country_code: string;
    asset_class_id: string;
    listings: number;
    min_gbp: string | null;
    max_gbp: string | null;
    min_local: string | null;
    max_local: string | null;
    currencies: string[];
    all_sample: boolean;
  }>(sql`
    select region_id, country_code, asset_class_id,
           count(*)::int as listings,
           min(asking_price_gbp) as min_gbp, max(asking_price_gbp) as max_gbp,
           min(asking_price) as min_local, max(asking_price) as max_local,
           array_agg(distinct currency_code) as currencies,
           bool_and(is_sample_data) as all_sample
    from property_listings
    group by region_id, country_code, asset_class_id`);
  const num = (v: string | null) => (v == null ? null : Number(v));
  return rows.map((r) => ({
    regionId: r.region_id,
    countryCode: r.country_code,
    assetClassId: r.asset_class_id,
    listings: r.listings,
    minGbp: num(r.min_gbp),
    maxGbp: num(r.max_gbp),
    minLocal: num(r.min_local),
    maxLocal: num(r.max_local),
    currencies: r.currencies,
    allSample: r.all_sample,
  }));
});

/** Each region's cities, busiest first. */
export const getRegionCities = cache(async (): Promise<Map<string, string[]>> => {
  const rows = await db.execute<{ region_id: string; city: string }>(sql`
    select region_id, city
    from property_listings
    group by region_id, city
    order by region_id, count(*) desc, coalesce(sum(asking_price_gbp), 0) desc, city`);
  const byRegion = new Map<string, string[]>();
  for (const { region_id, city } of rows) byRegion.set(region_id, [...(byRegion.get(region_id) ?? []), city]);
  return byRegion;
});

/** Listings for a chosen view, largest first. Step 4 replaces this with full cards and filters. */
export async function getListings(view: ExplorerView) {
  const where: SQL[] = [];
  if (view.regionId) where.push(eq(propertyListings.regionId, view.regionId));
  if (view.countryCode) where.push(eq(propertyListings.countryCode, view.countryCode));
  if (view.asset && view.asset !== "all") where.push(eq(propertyListings.assetClassId, view.asset));
  return db
    .select({
      referenceCode: propertyListings.referenceCode,
      slug: propertyListings.slug,
      name: propertyListings.name,
      city: propertyListings.city,
      country: propertyListings.country,
      assetClass: propertyListings.assetClass,
      propertyType: propertyListings.propertyType,
      currencyCode: propertyListings.currencyCode,
      askingPrice: propertyListings.askingPrice,
      netInitialYieldPct: propertyListings.netInitialYieldPct,
      isSampleData: propertyListings.isSampleData,
    })
    .from(propertyListings)
    .where(where.length ? and(...where) : undefined)
    .orderBy(sql`${propertyListings.askingPriceGbp} desc nulls last`, asc(propertyListings.name));
}
