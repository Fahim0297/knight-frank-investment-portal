import "server-only";
import {
  and,
  asc,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  lte,
  sql,
  type SQL,
} from "drizzle-orm";
import { cache } from "react";
import { db } from "@/db";
import {
  assetClasses,
  countries,
  currencies,
  propertyListings,
  regions,
} from "@/db/schema";
import type { ExplorerReference, ExplorerView } from "./explorer-params";
import {
  type ListingFilters,
  NO_FILTERS,
  PAGE_SIZE,
  type Sort,
} from "./listing-filters";
import type { CurrencyTable } from "./money";
import type { ListingCell } from "./summaries";

// Reference data and listing counts are small; each is read once per request.

export const getReference = cache(async () => {
  const [regionRows, countryRows, assetRows] = await Promise.all([
    db.select().from(regions).orderBy(asc(regions.displayOrder)),
    db.select().from(countries).orderBy(asc(countries.name)),
    db.select().from(assetClasses).orderBy(asc(assetClasses.displayOrder)),
  ]);
  return {
    regions: regionRows,
    countries: countryRows,
    assetClasses: assetRows,
  };
});

export type Reference = Awaited<ReturnType<typeof getReference>>;

export const explorerReference = (ref: Reference): ExplorerReference => ({
  regionIds: ref.regions.map((r) => r.id),
  countries: ref.countries.map((c) => ({ code: c.code, regionId: c.regionId })),
  assetClassIds: ref.assetClasses.map((a) => a.id),
});

export const getCurrencyTable = cache(async (): Promise<CurrencyTable> => {
  const rows = await db
    .select({
      code: currencies.code,
      symbol: currencies.symbol,
      unitsPerGbp: currencies.unitsPerGbp,
    })
    .from(currencies);
  return Object.fromEntries(rows.map((r) => [r.code, r]));
});

/** When the stored exchange rates were taken. */
export const getRatesDate = cache(async (): Promise<Date> => {
  const [row] = await db
    .select({
      latest: sql<Date>`max(${currencies.rateAsOf})`.mapWith(
        currencies.rateAsOf,
      ),
    })
    .from(currencies);
  return row.latest;
});

/** Conditions for the listing filters; region, country and asset class are handled by the caller. */
export function filterConditions(f: ListingFilters): SQL[] {
  const l = propertyListings;
  const where: SQL[] = [];
  if (f.q) {
    // Asset-class names are left out: "Industrial, Logistics & Data Centres" would match every warehouse for "data centre"
    const haystack = sql`concat_ws(' ', ${l.name}, ${l.city}, ${l.area}, ${l.country}, ${l.region}, ${l.propertyType}, ${l.summary})`;
    for (const word of f.q.split(" ").slice(0, 6)) {
      const spellings = spellingVariants(word).map(
        (w) => sql`${haystack} ilike ${`%${escapeLike(w)}%`}`,
      );
      where.push(
        spellings.length > 1
          ? sql`(${sql.join(spellings, sql` or `)})`
          : spellings[0],
      );
    }
  }
  if (f.cities.length) where.push(inArray(l.city, f.cities));
  if (f.priceMin !== null) where.push(gte(l.askingPriceGbp, f.priceMin));
  if (f.priceMax !== null) where.push(lte(l.askingPriceGbp, f.priceMax));
  if (f.yieldMin !== null) where.push(gte(l.netInitialYieldPct, f.yieldMin));
  if (f.yieldMax !== null) where.push(lte(l.netInitialYieldPct, f.yieldMax));
  if (f.incomeMin !== null) where.push(gte(l.annualIncomeGbp, f.incomeMin));
  if (f.sizeMin !== null) where.push(gte(l.sizeSqFt, f.sizeMin));
  if (f.sizeMax !== null) where.push(lte(l.sizeSqFt, f.sizeMax));
  if (f.tenure.length) where.push(inArray(l.tenure, f.tenure));
  return where;
}

/** British and American spellings of -re/-er words, so "centre" also finds "Data Center". */
export function spellingVariants(word: string): string[] {
  if (word.length < 5) return [word];
  if (/re$/i.test(word)) return [word, word.replace(/re$/i, "er")];
  if (/er$/i.test(word)) return [word, word.replace(/er$/i, "re")];
  return [word];
}

/** Escapes LIKE wildcards so a search for "50%" or "a_b" matches those characters literally. */
export const escapeLike = (text: string) =>
  text.replace(/[\\%_]/g, (c) => `\\${c}`);

function geographyConditions(view: ExplorerView): SQL[] {
  const where: SQL[] = [];
  if (view.regionId) where.push(eq(propertyListings.regionId, view.regionId));
  if (view.countryCode)
    where.push(eq(propertyListings.countryCode, view.countryCode));
  if (view.asset && view.asset !== "all")
    where.push(eq(propertyListings.assetClassId, view.asset));
  return where;
}

/**
 * Listing counts and price ranges for every (region, country, asset class) that has listings,
 * optionally narrowed by the listing filters so the explorer's counts match the results.
 */
export const getListingCells = cache(
  async (filters: ListingFilters = NO_FILTERS): Promise<ListingCell[]> => {
    const l = propertyListings;
    const rows = await db
      .select({
        regionId: l.regionId,
        countryCode: l.countryCode,
        assetClassId: l.assetClassId,
        listings: sql<number>`count(*)::int`,
        minGbp: sql<string | null>`min(${l.askingPriceGbp})`,
        maxGbp: sql<string | null>`max(${l.askingPriceGbp})`,
        minLocal: sql<string | null>`min(${l.askingPrice})`,
        maxLocal: sql<string | null>`max(${l.askingPrice})`,
        currencies: sql<string[]>`array_agg(distinct ${l.currencyCode})`,
        allSample: sql<boolean>`bool_and(${l.isSampleData})`,
      })
      .from(l)
      .where(and(...filterConditions(filters)))
      .groupBy(l.regionId, l.countryCode, l.assetClassId);
    const num = (v: string | null) => (v == null ? null : Number(v));
    return rows.map((r) => ({
      ...r,
      minGbp: num(r.minGbp),
      maxGbp: num(r.maxGbp),
      minLocal: num(r.minLocal),
      maxLocal: num(r.maxLocal),
    }));
  },
);

/** Each region's cities, busiest first. */
export const getRegionCities = cache(
  async (): Promise<Map<string, string[]>> => {
    const rows = await db.execute<{ region_id: string; city: string }>(sql`
    select region_id, city
    from property_listings
    group by region_id, city
    order by region_id, count(*) desc, coalesce(sum(asking_price_gbp), 0) desc, city`);
    const byRegion = new Map<string, string[]>();
    for (const { region_id, city } of rows)
      byRegion.set(region_id, [...(byRegion.get(region_id) ?? []), city]);
    return byRegion;
  },
);

const SORT_ORDER: Record<Sort, SQL[]> = {
  "price-desc": [sql`${propertyListings.askingPriceGbp} desc nulls last`],
  "price-asc": [sql`${propertyListings.askingPriceGbp} asc nulls last`],
  "yield-desc": [sql`${propertyListings.netInitialYieldPct} desc nulls last`],
  "income-desc": [sql`${propertyListings.annualIncomeGbp} desc nulls last`],
  "size-desc": [sql`${propertyListings.sizeSqFt} desc nulls last`],
};

/** One page of listings for a view, with the total that match. */
export async function getListingPage(view: ExplorerView) {
  const f = view.filters ?? NO_FILTERS;
  const l = propertyListings;
  const where = and(...geographyConditions(view), ...filterConditions(f));
  const [{ total }] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(l)
    .where(where);
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(f.page, pageCount);
  const items = await db
    .select(listingSummaryColumns)
    .from(l)
    .where(where)
    .orderBy(...SORT_ORDER[f.sort], asc(l.name))
    .limit(PAGE_SIZE)
    .offset((page - 1) * PAGE_SIZE);
  return { items, total, page, pageCount };
}

/**
 * The most recently published listings with photography, for the home page.
 * Knight Frank's own instructions come first among listings published together, and the
 * row shows different asset classes where it can.
 */
export async function getNewToMarket(count = 3) {
  const l = propertyListings;
  const candidates = await db
    .select(listingSummaryColumns)
    .from(l)
    .where(isNotNull(l.coverImageFile))
    .orderBy(desc(l.publishedAt), desc(l.isKnightFrankSale), sql`${l.netInitialYieldPct} desc nulls last`, asc(l.name))
    .limit(24);
  const picked = candidates.filter((c, i) => candidates.findIndex((o) => o.assetClassId === c.assetClassId) === i).slice(0, count);
  return [...picked, ...candidates.filter((c) => !picked.includes(c))].slice(0, count);
}

/** Columns a listing card needs. */
export const listingSummaryColumns = {
  referenceCode: propertyListings.referenceCode,
  slug: propertyListings.slug,
  name: propertyListings.name,
  city: propertyListings.city,
  area: propertyListings.area,
  country: propertyListings.country,
  regionId: propertyListings.regionId,
  assetClassId: propertyListings.assetClassId,
  assetClass: propertyListings.assetClass,
  propertyType: propertyListings.propertyType,
  priceBasis: propertyListings.priceBasis,
  currencyCode: propertyListings.currencyCode,
  askingPrice: propertyListings.askingPrice,
  netInitialYieldPct: propertyListings.netInitialYieldPct,
  annualIncome: propertyListings.annualIncome,
  incomeBasis: propertyListings.incomeBasis,
  sizeSqFt: propertyListings.sizeSqFt,
  sizeSqM: propertyListings.sizeSqM,
  tenure: propertyListings.tenure,
  summary: propertyListings.summary,
  coverImageFile: propertyListings.coverImageFile,
  coverImageAlt: propertyListings.coverImageAlt,
  isSampleData: propertyListings.isSampleData,
  askingPriceGbp: propertyListings.askingPriceGbp,
  waultYears: propertyListings.waultYears,
};

export type ListingSummary = Awaited<
  ReturnType<typeof getListingPage>
>["items"][number];

/**
 * Cities and tenures within the chosen geography and asset class, for the filter panel.
 * Each count applies the other active filters, so it shows what ticking that box would add.
 */
export async function getFilterChoices(view: ExplorerView) {
  const f = view.filters ?? NO_FILTERS;
  const l = propertyListings;
  const geography = geographyConditions(view);
  const [allCities, cityCounts, tenures] = await Promise.all([
    db
      .selectDistinct({ city: l.city })
      .from(l)
      .where(and(...geography)),
    db
      .select({ city: l.city, listings: sql<number>`count(*)::int` })
      .from(l)
      .where(and(...geography, ...filterConditions({ ...f, cities: [] })))
      .groupBy(l.city),
    db
      .select({ tenure: l.tenure, listings: sql<number>`count(*)::int` })
      .from(l)
      .where(
        and(
          ...geography,
          ...filterConditions({ ...f, tenure: [] }),
          isNotNull(l.tenure),
        ),
      )
      .groupBy(l.tenure),
  ]);
  const counts = new Map(cityCounts.map((c) => [c.city, c.listings]));
  const cities = allCities
    .map(({ city }) => ({ city, listings: counts.get(city) ?? 0 }))
    .sort((a, b) => b.listings - a.listings || a.city.localeCompare(b.city));
  return {
    cities,
    tenures: new Map(tenures.map((t) => [t.tenure!, t.listings])),
  };
}
