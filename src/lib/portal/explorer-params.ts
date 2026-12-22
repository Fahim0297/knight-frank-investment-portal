// Turns /opportunities?region=…&country=…&asset=…&<filters> into a validated view, and back
// into links. Unknown or inconsistent values are dropped rather than shown as errors.
import { filterParams, type ListingFilters, NO_FILTERS, parseListingFilters } from "./listing-filters";

export type ExplorerReference = {
  regionIds: string[];
  countries: { code: string; regionId: string }[];
  assetClassIds: string[];
};

export type ExplorerView = {
  regionId: string | null; // null = all regions
  countryCode: string | null; // null = all countries
  asset: string | null; // null = region page (no asset class chosen yet); "all" = every asset class
  /** Only used on listing pages (when an asset class is chosen). */
  filters?: ListingFilters;
};

type Params = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim();

export function parseExplorerParams(params: Params, ref: ExplorerReference): ExplorerView {
  const regionParam = first(params.region)?.toLowerCase();
  const countryParam = first(params.country)?.toUpperCase();
  const assetParam = first(params.asset)?.toLowerCase();

  let regionId = regionParam && ref.regionIds.includes(regionParam) ? regionParam : null;
  const country = ref.countries.find((c) => c.code === countryParam);
  let countryCode: string | null = null;
  if (country && (!regionId || country.regionId === regionId)) {
    countryCode = country.code;
    regionId = country.regionId; // a country implies its region
  }
  const asset = assetParam === "all" || (assetParam && ref.assetClassIds.includes(assetParam)) ? assetParam : null;
  return { regionId, countryCode, asset, filters: asset ? parseListingFilters(params) : NO_FILTERS };
}

/** Reads a portal address such as "/opportunities?region=europe&asset=hotels"; null if it is not one. */
export function explorerParamsFromHref(href: string, ref: ExplorerReference): ExplorerView | null {
  if (!/^\/opportunities(\?|$)/.test(href) || href.length > 2000) return null;
  const params: Record<string, string[]> = {};
  for (const [key, value] of new URLSearchParams(href.split("?")[1] ?? "")) (params[key] ??= []).push(value);
  return parseExplorerParams(params, ref);
}

/**
 * Builds a link from the current view with some parts changed. Filters carry over while
 * browsing listings; a new geography clears cities, any change goes back to page 1, and
 * overview pages carry no filters. Changing region clears a country from another region.
 */
export function explorerHref(
  view: ExplorerView,
  change: Partial<ExplorerView>,
  ref?: Pick<ExplorerReference, "countries">,
): string {
  const next = { ...view, ...change };
  let filters = next.filters ?? NO_FILTERS;
  const moved = "regionId" in change || "countryCode" in change || "asset" in change;
  if ("regionId" in change || "countryCode" in change) filters = { ...filters, cities: [] };
  if (moved && !("filters" in change)) filters = { ...filters, page: 1 };
  if (!next.asset) filters = NO_FILTERS;
  if ("regionId" in change && !("countryCode" in change) && next.countryCode) {
    const country = ref?.countries.find((c) => c.code === next.countryCode);
    if (!country || country.regionId !== next.regionId) next.countryCode = null;
  }
  const query = new URLSearchParams();
  if (next.regionId) query.set("region", next.regionId);
  if (next.countryCode) query.set("country", next.countryCode);
  if (next.asset) query.set("asset", next.asset);
  for (const [key, value] of filterParams(filters)) query.append(key, value);
  const qs = query.toString();
  return qs ? `/opportunities?${qs}` : "/opportunities";
}
