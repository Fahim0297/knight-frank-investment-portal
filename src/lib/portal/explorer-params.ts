// Turns /opportunities?region=…&country=…&asset=… into a validated view, and back into links.
// Unknown or inconsistent values are dropped rather than shown as errors.

export type ExplorerReference = {
  regionIds: string[];
  countries: { code: string; regionId: string }[];
  assetClassIds: string[];
};

export type ExplorerView = {
  regionId: string | null; // null = all regions
  countryCode: string | null; // null = all countries
  asset: string | null; // null = region page (no asset class chosen yet); "all" = every asset class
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
  return { regionId, countryCode, asset };
}

/** Builds a link from the current view with some parts changed. Changing region clears a country from another region. */
export function explorerHref(
  view: ExplorerView,
  change: Partial<ExplorerView>,
  ref?: Pick<ExplorerReference, "countries">,
): string {
  const next = { ...view, ...change };
  if ("regionId" in change && !("countryCode" in change) && next.countryCode) {
    const country = ref?.countries.find((c) => c.code === next.countryCode);
    if (!country || country.regionId !== next.regionId) next.countryCode = null;
  }
  const query = new URLSearchParams();
  if (next.regionId) query.set("region", next.regionId);
  if (next.countryCode) query.set("country", next.countryCode);
  if (next.asset) query.set("asset", next.asset);
  const qs = query.toString();
  return qs ? `/opportunities?${qs}` : "/opportunities";
}
