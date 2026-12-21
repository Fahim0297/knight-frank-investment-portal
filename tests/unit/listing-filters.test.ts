import { describe, expect, it } from "vitest";
import { explorerHref, parseExplorerParams, type ExplorerReference } from "@/lib/portal/explorer-params";
import { filterParams, hasActiveFilters, NO_FILTERS, parseListingFilters } from "@/lib/portal/listing-filters";

const ref: ExplorerReference = {
  regionIds: ["europe", "middle-east"],
  countries: [
    { code: "DE", regionId: "europe" },
    { code: "AE", regionId: "middle-east" },
  ],
  assetClassIds: ["industrial", "hotels"],
};
const qs = (href: string) => Object.fromEntries(new URL(href, "http://x").searchParams);

describe("listing filters", () => {
  it("reads every filter from the address", () => {
    const f = parseListingFilters({
      q: "  data   centre ",
      city: ["Dubai", "Abu Dhabi", "Dubai"],
      price_min: "10000000",
      yield_min: "6",
      yield_max: "8.5",
      income_min: "500000",
      size_min: "50000",
      tenure: ["freehold", "castle"],
      sort: "yield-desc",
      page: "2",
    });
    expect(f).toEqual({
      ...NO_FILTERS,
      q: "data centre",
      cities: ["Abu Dhabi", "Dubai"],
      priceMin: 10_000_000,
      yieldMin: 6,
      yieldMax: 8.5,
      incomeMin: 500_000,
      sizeMin: 50_000,
      tenure: ["freehold"],
      sort: "yield-desc",
      page: 2,
    });
  });

  it("ignores values that are not numbers, out of range or unknown", () => {
    const f = parseListingFilters({ price_min: "-5", yield_min: "abc", size_max: "1e9", sort: "random", page: "0", income_min: "999999999999999" });
    expect(f).toEqual(NO_FILTERS);
  });

  it("swaps a minimum that is above the maximum", () => {
    const f = parseListingFilters({ yield_min: "9", yield_max: "5" });
    expect([f.yieldMin, f.yieldMax]).toEqual([5, 9]);
  });

  it("writes defaults nowhere and keys in one order", () => {
    expect(filterParams(NO_FILTERS)).toEqual([]);
    const f = parseListingFilters({ tenure: "freehold", yield_min: "6", q: "dubai" });
    expect(filterParams(f)).toEqual([
      ["q", "dubai"],
      ["yield_min", "6"],
      ["tenure", "freehold"],
    ]);
    expect(hasActiveFilters(f)).toBe(true);
    expect(hasActiveFilters({ ...NO_FILTERS, sort: "size-desc", page: 3 })).toBe(false);
  });
});

describe("filters while moving around", () => {
  const start = parseExplorerParams(
    { region: "middle-east", asset: "industrial", yield_min: "6", city: "Dubai", page: "2" },
    ref,
  );

  it("keeps filters but not cities or the page when the region changes", () => {
    expect(qs(explorerHref(start, { regionId: "europe" }, ref))).toEqual({ region: "europe", asset: "industrial", yield_min: "6" });
  });

  it("keeps cities when only the asset class changes", () => {
    expect(qs(explorerHref(start, { asset: "hotels" }))).toEqual({ region: "middle-east", asset: "hotels", city: "Dubai", yield_min: "6" });
  });

  it("drops filters on overview pages", () => {
    expect(explorerHref(start, { asset: null })).toBe("/opportunities?region=middle-east");
  });

  it("does not read filters on overview pages", () => {
    expect(parseExplorerParams({ region: "europe", yield_min: "6" }, ref).filters).toEqual(NO_FILTERS);
  });

  it("keeps the page when nothing changes", () => {
    expect(qs(explorerHref(start, {})).page).toBe("2");
  });
});
