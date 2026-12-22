import { describe, expect, it } from "vitest";
import { refinePrompts, similarQuestion } from "@/lib/assistant/describe";
import { interpret, type Lexicon } from "@/lib/assistant/interpret";
import { NO_FILTERS } from "@/lib/portal/listing-filters";

const lexicon: Lexicon = {
  regions: [
    { id: "asia", name: "Asia" },
    { id: "europe", name: "Europe" },
    { id: "uk", name: "UK" },
    { id: "usa", name: "USA" },
    { id: "middle-east", name: "Middle East" },
    { id: "africa", name: "Africa" },
  ],
  countries: [
    { code: "AE", name: "United Arab Emirates", regionId: "middle-east" },
    { code: "SA", name: "Saudi Arabia", regionId: "middle-east" },
    { code: "SG", name: "Singapore", regionId: "asia" },
    { code: "ZA", name: "South Africa", regionId: "africa" },
    { code: "BR", name: "Brazil", regionId: "rest-of-world" },
    { code: "GB", name: "United Kingdom", regionId: "uk" },
  ],
  cities: [
    { name: "Dubai", countryCode: "AE", regionId: "middle-east" },
    { name: "Riyadh", countryCode: "SA", regionId: "middle-east" },
    { name: "London", countryCode: "GB", regionId: "uk" },
    { name: "Reading", countryCode: "GB", regionId: "uk" },
    { name: "Singapore", countryCode: "SG", regionId: "asia" },
    { name: "São Paulo", countryCode: "BR", regionId: "rest-of-world" },
  ],
  assetClasses: [],
  table: {
    GBP: { code: "GBP", symbol: "£", unitsPerGbp: 1 },
    EUR: { code: "EUR", symbol: "€", unitsPerGbp: 1.2 },
    AED: { code: "AED", symbol: "AED", unitsPerGbp: 4.6 },
    USD: { code: "USD", symbol: "$", unitsPerGbp: 1.25 },
  },
  defaultCurrency: "GBP",
};
const ask = (q: string, previous = null as Parameters<typeof interpret>[2]) => interpret(q, lexicon, previous);

describe("the brief's example questions", () => {
  it("Show me all logistics assets in Europe yielding above 6.5%.", () => {
    const r = ask("Show me all logistics assets in Europe yielding above 6.5%.");
    expect(r.mode).toBe("search");
    expect(r.view).toMatchObject({ regionId: "europe", countryCode: null, asset: "industrial" });
    expect(r.view.filters).toEqual({ ...NO_FILTERS, yieldMin: 6.5 });
  });

  it("What hotels are available in the Middle East below AED 500 million?", () => {
    const r = ask("What hotels are available in the Middle East below AED 500 million?");
    expect(r.view).toMatchObject({ regionId: "middle-east", asset: "hotels" });
    expect(r.view.filters.priceMax).toBe(Math.round(500e6 / 4.6));
    expect(r.view.filters.priceMin).toBeNull();
    expect(r.currencyHint).toBe("AED");
  });

  it("Compare the three highest-yielding office assets in the UK.", () => {
    const r = ask("Compare the three highest-yielding office assets in the UK.");
    expect(r.mode).toBe("compare");
    expect(r.limit).toBe(3);
    expect(r.view).toMatchObject({ regionId: "uk", asset: "offices" });
    expect(r.view.filters.sort).toBe("yield-desc");
  });

  it("Show me income-producing logistics investments in Europe between €50m and €150m, above 6%, excluding leasehold.", () => {
    const r = ask("Show me income-producing logistics investments in Europe between €50m and €150m, above 6%, excluding leasehold.");
    expect(r.view).toMatchObject({ regionId: "europe", asset: "industrial" });
    expect(r.view.filters).toMatchObject({
      priceMin: Math.round(50e6 / 1.2),
      priceMax: Math.round(150e6 / 1.2),
      yieldMin: 6,
      incomeMin: 1,
      tenure: ["freehold"],
    });
    expect(r.currencyHint).toBe("EUR");
  });
});

describe("other phrasings", () => {
  it("reads cities, countries, aliases and accents", () => {
    expect(ask("offices in Dubai").view).toMatchObject({ regionId: "middle-east", filters: { cities: ["Dubai"] } });
    expect(ask("logistics in KSA").view).toMatchObject({ countryCode: "SA", regionId: "middle-east" });
    expect(ask("hotels in south africa").view).toMatchObject({ countryCode: "ZA", regionId: "africa" });
    expect(ask("warehouses in Sao Paulo").view.filters.cities).toEqual(["São Paulo"]);
    expect(ask("anything in Singapore").view).toMatchObject({ countryCode: "SG" });
    expect(ask("data centres in the Gulf").view).toMatchObject({ regionId: "middle-east", asset: "industrial", filters: { q: "data centre" } });
  });

  it("does not mistake ordinary words for places", () => {
    expect(ask("show us offices for reading on the train").view.filters.cities).toEqual([]);
    expect(ask("show us offices").view.regionId).toBeNull();
    expect(ask("offices in the US").view.regionId).toBe("usa");
  });

  it("reads prices, ranges, income, size and order", () => {
    expect(ask("hotels under $100m").view.filters.priceMax).toBe(80_000_000);
    expect(ask("offices £10m+").view.filters.priceMin).toBe(10_000_000);
    expect(ask("retail between 20 and 40 million euros").view.filters).toMatchObject({ priceMin: 16_666_667, priceMax: 33_333_333 });
    expect(ask("offices with income above £2m").view.filters).toMatchObject({ incomeMin: 2_000_000, priceMin: null });
    expect(ask("logistics over 100,000 sq ft").view.filters.sizeMin).toBe(100_000);
    expect(ask("logistics under 10,000 sqm").view.filters.sizeMax).toBe(107_639);
    expect(ask("cheapest hotels in Europe").view.filters.sort).toBe("price-asc");
    expect(ask("top 5 offices in London").limit).toBe(5);
    expect(ask("yield between 5% and 7% in Europe").view.filters).toMatchObject({ yieldMin: 5, yieldMax: 7 });
    expect(ask("fully let offices, 100% let").view.filters).toMatchObject({ incomeMin: 1, yieldMin: null });
    expect(ask("how many hotels in Asia").mode).toBe("count");
  });

  it("refines the previous answer for follow-ups", () => {
    const first = ask("What hotels are available in the Middle East below AED 500 million?").view;
    const freehold = ask("only freehold", first).view;
    expect(freehold).toMatchObject({ regionId: "middle-east", asset: "hotels", filters: { tenure: ["freehold"], priceMax: first.filters.priceMax } });
    const asia = ask("what about Asia?", freehold).view;
    expect(asia).toMatchObject({ regionId: "asia", asset: "hotels", filters: { tenure: ["freehold"] } });
    const offices = ask("and offices", asia).view;
    expect(offices).toMatchObject({ regionId: "asia", asset: "offices" });
    expect(ask("show me retail in Europe", offices).refined).toBe(false);
    expect(ask("start over", offices).view).toMatchObject({ regionId: null, asset: "all", filters: NO_FILTERS });
  });

  it("compares and refines the results on screen rather than starting again", () => {
    const first = ask("Show me all logistics assets in Europe yielding above 6.5%.").view;
    const compare = ask("Compare the top three", first);
    expect(compare).toMatchObject({ mode: "compare", limit: 3, refined: true });
    expect(compare.view).toMatchObject({ regionId: "europe", asset: "industrial", filters: { yieldMin: 6.5, sort: "yield-desc" } });
    expect(ask("Only freehold above 6%", first).view).toMatchObject({ regionId: "europe", filters: { tenure: ["freehold"], yieldMin: 6 } });
  });

  it("keeps the search unchanged when asked for the closest matches", () => {
    const first = ask("hotels in Dubai under AED 10m").view;
    const widen = ask("Find the closest matches to this search", first);
    expect(widen.keywordFallback).toBe(false);
    expect(widen.view).toEqual({ ...first, filters: { ...first.filters, page: 1 } });
  });

  it("falls back to a keyword search when nothing is recognised", () => {
    const r = ask("Bayfront tower");
    expect(r.keywordFallback).toBe(true);
    expect(r.view.filters.q).toBe("bayfront tower");
  });
});

describe("questions the portal asks on the investor's behalf", () => {
  const table = lexicon.table;
  const withAssets: Lexicon = {
    ...lexicon,
    assetClasses: ["industrial", "offices", "hotels", "retail", "mixed_use", "other"].map((id) => ({ id, shortName: id })),
  };

  it("asks for similar listings in words the interpreter understands", () => {
    const q = similarQuestion({ assetClassId: "industrial", askingPrice: 85_000_000, currencyCode: "EUR" }, "Europe", table);
    expect(q).toBe("Show me logistics and industrial opportunities in Europe between €43m and €130m");
    const r = interpret(q, withAssets, null);
    expect(r.view).toMatchObject({ regionId: "europe", asset: "industrial" });
    expect(r.view.filters).toMatchObject({ priceMin: Math.round(43e6 / 1.2), priceMax: Math.round(130e6 / 1.2) });

    for (const assetClassId of ["offices", "hotels", "retail", "mixed_use", "other"]) {
      const asked = interpret(similarQuestion({ assetClassId, askingPrice: null, currencyCode: "GBP" }, "UK", table), withAssets, null);
      expect(asked.view).toMatchObject({ regionId: "uk", asset: assetClassId });
    }
  });

  it("offers follow-ups that fit the filters already applied", () => {
    expect(refinePrompts(NO_FILTERS, 10)).toEqual(["Compare the top three", "Only freehold above 6%"]);
    expect(refinePrompts({ ...NO_FILTERS, yieldMin: 7 }, 1)).toEqual(["Only freehold"]);
    expect(refinePrompts({ ...NO_FILTERS, tenure: ["freehold"] }, 4)).toEqual(["Compare the top three", "Yielding above 6%"]);
  });
});
