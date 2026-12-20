// Rolls listing counts and price ranges up from (region, country, asset class) cells.
// Pure functions, so they can be unit-tested without a database.
import { type CurrencyTable, type DisplayCurrency, convert, formatMoney } from "./money";

export type ListingCell = {
  regionId: string;
  countryCode: string;
  assetClassId: string;
  listings: number;
  minGbp: number | null;
  maxGbp: number | null;
  minLocal: number | null;
  maxLocal: number | null;
  currencies: string[];
  allSample: boolean;
};

export type Rollup = {
  listings: number;
  minGbp: number | null;
  maxGbp: number | null;
  minLocal: number | null;
  maxLocal: number | null;
  currencies: string[];
  allSample: boolean;
};

const minOf = (a: number | null, b: number | null) => (a == null ? b : b == null ? a : Math.min(a, b));
const maxOf = (a: number | null, b: number | null) => (a == null ? b : b == null ? a : Math.max(a, b));

export const EMPTY_ROLLUP: Rollup = {
  listings: 0,
  minGbp: null,
  maxGbp: null,
  minLocal: null,
  maxLocal: null,
  currencies: [],
  allSample: true,
};

export function rollup(cells: ListingCell[]): Rollup {
  return cells.reduce<Rollup>((acc, c) => {
    const currencies = [...new Set([...acc.currencies, ...c.currencies])];
    const singleCurrency = currencies.length === 1;
    return {
      listings: acc.listings + c.listings,
      minGbp: minOf(acc.minGbp, c.minGbp),
      maxGbp: maxOf(acc.maxGbp, c.maxGbp),
      // Local amounts only add up while every listing shares one currency
      minLocal: singleCurrency ? minOf(acc.minLocal, c.minLocal) : null,
      maxLocal: singleCurrency ? maxOf(acc.maxLocal, c.maxLocal) : null,
      currencies,
      allSample: acc.allSample && c.allSample,
    };
  }, EMPTY_ROLLUP);
}

/** "£38.4m – £266m", in the investor's currency; mixed-currency groups fall back to GBP for "local". */
export function priceRange(r: Rollup, preference: DisplayCurrency, table: CurrencyTable): string | null {
  if (r.minGbp == null || r.maxGbp == null) return null;
  let low: number, high: number, currency: string;
  if (preference === "LOCAL" && r.currencies.length === 1 && r.minLocal != null && r.maxLocal != null) {
    [low, high, currency] = [r.minLocal, r.maxLocal, r.currencies[0]];
  } else {
    currency = preference === "LOCAL" ? "GBP" : preference;
    [low, high] = [convert(r.minGbp, "GBP", currency, table), convert(r.maxGbp, "GBP", currency, table)];
  }
  const a = formatMoney(low, currency, table);
  const b = formatMoney(high, currency, table);
  return a === b ? a : `${a} – ${b}`;
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
