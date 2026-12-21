import { describe, expect, it } from "vitest";
import { explorerHref, parseExplorerParams, type ExplorerReference } from "@/lib/portal/explorer-params";
import { NO_FILTERS } from "@/lib/portal/listing-filters";
import { convert, formatMoney, showMoney, toDisplayCurrency, type CurrencyTable } from "@/lib/portal/money";

const table: CurrencyTable = {
  GBP: { code: "GBP", symbol: "£", unitsPerGbp: 1 },
  USD: { code: "USD", symbol: "$", unitsPerGbp: 1.25 },
  AED: { code: "AED", symbol: "AED", unitsPerGbp: 4.6 },
  JPY: { code: "JPY", symbol: "¥", unitsPerGbp: 200 },
};

describe("money", () => {
  it("converts through GBP", () => {
    expect(convert(100, "GBP", "USD", table)).toBe(125);
    expect(convert(125, "USD", "AED", table)).toBeCloseTo(460);
    expect(convert(42, "AED", "AED", table)).toBe(42);
  });
  it("formats compact amounts in property-marketing style", () => {
    expect(formatMoney(115_000_000, "GBP", table)).toBe("£115m");
    expect(formatMoney(1_330_000, "GBP", table)).toBe("£1.33m");
    expect(formatMoney(12_520_000, "GBP", table)).toBe("£12.5m");
    expect(formatMoney(1_250_000_000, "AED", table)).toBe("AED 1.25bn");
    expect(formatMoney(38_000_000_000, "JPY", table)).toBe("¥38bn");
    expect(formatMoney(460_000, "GBP", table)).toBe("£460k");
  });
  it("shows local currency when the investor prefers it", () => {
    expect(showMoney(1_000_000, "AED", "LOCAL", table)).toBe("AED 1m");
    expect(showMoney(4_600_000, "AED", "GBP", table)).toBe("£1m");
    expect(showMoney(null, "GBP", "GBP", table)).toBeNull();
  });
  it("maps a stored preference to a display choice", () => {
    expect(toDisplayCurrency(null)).toBe("LOCAL");
    expect(toDisplayCurrency("USD")).toBe("USD");
    expect(toDisplayCurrency("XYZ")).toBe("GBP");
  });
});

const ref: ExplorerReference = {
  regionIds: ["uk", "europe", "middle-east"],
  countries: [
    { code: "GB", regionId: "uk" },
    { code: "DE", regionId: "europe" },
    { code: "AE", regionId: "middle-east" },
  ],
  assetClassIds: ["industrial", "hotels", "offices"],
};

describe("opportunity addresses", () => {
  it("reads a valid view", () => {
    expect(parseExplorerParams({ region: "middle-east", country: "ae", asset: "industrial" }, ref)).toEqual({
      regionId: "middle-east",
      countryCode: "AE",
      asset: "industrial",
      filters: NO_FILTERS,
    });
  });
  it("drops unknown or inconsistent values", () => {
    expect(parseExplorerParams({ region: "mars", country: "DE", asset: "castles" }, ref)).toEqual({
      regionId: "europe",
      countryCode: "DE",
      asset: null,
      filters: NO_FILTERS,
    });
    expect(parseExplorerParams({ region: "europe", country: "AE" }, ref)).toEqual({
      regionId: "europe",
      countryCode: null,
      asset: null,
      filters: NO_FILTERS,
    });
  });
  it("treats no region as all regions, and accepts 'all' assets", () => {
    expect(parseExplorerParams({ asset: "all" }, ref)).toEqual({ regionId: null, countryCode: null, asset: "all", filters: NO_FILTERS });
  });
  it("goes from Middle East logistics to Europe hotels in two changes", () => {
    const start = parseExplorerParams({ region: "middle-east", country: "AE", asset: "industrial" }, ref);
    const europe = explorerHref(start, { regionId: "europe" }, ref);
    expect(europe).toBe("/opportunities?region=europe&asset=industrial");
    const view = parseExplorerParams(Object.fromEntries(new URL(europe, "http://x").searchParams), ref);
    expect(explorerHref(view, { asset: "hotels" })).toBe("/opportunities?region=europe&asset=hotels");
  });
});

import { priceRange, rollup, type ListingCell } from "@/lib/portal/summaries";

const cell = (c: Partial<ListingCell>): ListingCell => ({
  regionId: "middle-east",
  countryCode: "AE",
  assetClassId: "industrial",
  listings: 1,
  minGbp: 1_000_000,
  maxGbp: 1_000_000,
  minLocal: 4_600_000,
  maxLocal: 4_600_000,
  currencies: ["AED"],
  allSample: true,
  ...c,
});

describe("region summaries", () => {
  it("adds up counts and keeps the widest price range", () => {
    const r = rollup([cell({ listings: 2, minGbp: 2e6, maxGbp: 5e6 }), cell({ listings: 3, minGbp: 1e6, maxGbp: 3e6 })]);
    expect(r.listings).toBe(5);
    expect(priceRange(r, "GBP", table)).toBe("£1m – £5m");
  });
  it("shows local currency only when a group shares one", () => {
    const aed = rollup([cell({ minLocal: 4.6e6, maxLocal: 9.2e6, maxGbp: 2e6 })]);
    expect(priceRange(aed, "LOCAL", table)).toBe("AED 4.6m – AED 9.2m");
    const mixed = rollup([cell({}), cell({ currencies: ["USD"], countryCode: "US" })]);
    expect(priceRange(mixed, "LOCAL", table)).toBe("£1m");
  });
  it("flags groups made only of sample data", () => {
    expect(rollup([cell({}), cell({ allSample: false })]).allSample).toBe(false);
  });
});
