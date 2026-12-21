// Listing filters as they appear in the address (/opportunities?…&yield_min=6&tenure=freehold).
// Reading is forgiving: anything unrecognised is dropped. Writing always uses one key order,
// so each filtered view has a single address.

export const TENURES = ["freehold", "long_leasehold", "leasehold"] as const;
export type Tenure = (typeof TENURES)[number];
export const TENURE_LABELS: Record<Tenure, string> = {
  freehold: "Freehold",
  long_leasehold: "Long leasehold",
  leasehold: "Leasehold",
};

export const SORTS = ["price-desc", "price-asc", "yield-desc", "income-desc", "size-desc"] as const;
export type Sort = (typeof SORTS)[number];
export const SORT_LABELS: Record<Sort, string> = {
  "price-desc": "Asking price: high to low",
  "price-asc": "Asking price: low to high",
  "yield-desc": "Yield: high to low",
  "income-desc": "Net income: high to low",
  "size-desc": "Size: largest first",
};
export const DEFAULT_SORT: Sort = "price-desc";
export const PAGE_SIZE = 24;

export type ListingFilters = {
  q: string | null;
  cities: string[];
  /** Asking price bounds in GBP. */
  priceMin: number | null;
  priceMax: number | null;
  /** Net initial yield bounds, in percent. */
  yieldMin: number | null;
  yieldMax: number | null;
  /** Minimum annual income in GBP. */
  incomeMin: number | null;
  /** Size bounds in square feet. */
  sizeMin: number | null;
  sizeMax: number | null;
  tenure: Tenure[];
  sort: Sort;
  page: number;
};

export const NO_FILTERS: ListingFilters = {
  q: null,
  cities: [],
  priceMin: null,
  priceMax: null,
  yieldMin: null,
  yieldMax: null,
  incomeMin: null,
  sizeMin: null,
  sizeMax: null,
  tenure: [],
  sort: DEFAULT_SORT,
  page: 1,
};

type Params = Record<string, string | string[] | undefined>;
const all = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v === undefined ? [] : [v]);
const first = (v: string | string[] | undefined) => all(v)[0];

function amount(v: string | string[] | undefined, max: number): number | null {
  const raw = first(v)?.trim();
  if (!raw || !/^\d+(\.\d+)?$/.test(raw)) return null;
  const n = Number(raw);
  return n > 0 && n <= max ? n : null;
}

/** Puts a pair of bounds in order. */
function bounds(min: number | null, max: number | null): [number | null, number | null] {
  return min !== null && max !== null && min > max ? [max, min] : [min, max];
}

export function parseListingFilters(params: Params): ListingFilters {
  const q = first(params.q)?.replace(/\s+/g, " ").trim().slice(0, 80) || null;
  const cities = [...new Set(all(params.city).map((c) => c.trim()).filter((c) => c && c.length <= 60))].slice(0, 20).sort();
  const tenureParams = new Set(all(params.tenure));
  const sort = (SORTS as readonly string[]).includes(first(params.sort) ?? "") ? (first(params.sort) as Sort) : DEFAULT_SORT;
  const page = Number(first(params.page));

  const [priceMin, priceMax] = bounds(amount(params.price_min, 1e13), amount(params.price_max, 1e13));
  const [yieldMin, yieldMax] = bounds(amount(params.yield_min, 50), amount(params.yield_max, 50));
  const [sizeMin, sizeMax] = bounds(amount(params.size_min, 1e8), amount(params.size_max, 1e8));
  return {
    q,
    cities,
    priceMin: priceMin && Math.round(priceMin),
    priceMax: priceMax && Math.round(priceMax),
    yieldMin,
    yieldMax,
    incomeMin: amount(params.income_min, 1e12) && Math.round(amount(params.income_min, 1e12)!),
    sizeMin: sizeMin && Math.round(sizeMin),
    sizeMax: sizeMax && Math.round(sizeMax),
    tenure: TENURES.filter((t) => tenureParams.has(t)),
    sort,
    page: Number.isInteger(page) && page >= 1 && page <= 1000 ? page : 1,
  };
}

/** Address parameters for a set of filters, defaults left out, in a fixed order. */
export function filterParams(f: ListingFilters): [string, string][] {
  const out: [string, string][] = [];
  const put = (key: string, v: number | string | null) => v !== null && out.push([key, String(v)]);
  put("q", f.q);
  for (const city of f.cities) out.push(["city", city]);
  put("price_min", f.priceMin);
  put("price_max", f.priceMax);
  put("yield_min", f.yieldMin);
  put("yield_max", f.yieldMax);
  put("income_min", f.incomeMin);
  put("size_min", f.sizeMin);
  put("size_max", f.sizeMax);
  for (const t of f.tenure) out.push(["tenure", t]);
  if (f.sort !== DEFAULT_SORT) out.push(["sort", f.sort]);
  if (f.page > 1) out.push(["page", String(f.page)]);
  return out;
}

/** True when any filter narrows the results (sorting and paging do not count). */
export const hasActiveFilters = (f: ListingFilters) =>
  filterParams({ ...f, sort: DEFAULT_SORT, page: 1 }).length > 0;
