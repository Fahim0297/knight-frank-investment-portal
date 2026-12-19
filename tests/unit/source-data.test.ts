import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const read = (f: string) => JSON.parse(readFileSync(path.join(__dirname, "..", "..", f), "utf8"));
const brochure = read("data/source/uk-private-office-oct-2024.json");
const sample = read("data/sample/illustrative-listings.json");
const countries: { code: string }[] = read("data/reference/countries.json");
const currencies: { code: string }[] = read("data/reference/currencies.json");

const included = brochure.listings.filter((l: { include: boolean }) => l.include);
const all = [...included, ...sample.listings];

describe("source data", () => {
  it("has unique slugs across brochure and sample listings", () => {
    const slugs = all.map((l: { slug: string }) => l.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it("gives every excluded listing a reason", () => {
    for (const l of brochure.listings.filter((l: { include: boolean }) => !l.include)) expect(l.exclusion_reason).toBeTruthy();
  });

  it("gives every brochure listing at least one photo", () => {
    for (const l of included) expect(l.images.length).toBeGreaterThan(0);
  });

  it("only uses countries and currencies that exist in the reference data", () => {
    const cc = new Set(countries.map((c) => c.code));
    const cur = new Set(currencies.map((c) => c.code));
    for (const l of all) expect(cc.has(l.country_code)).toBe(true);
    for (const l of sample.listings) expect(cur.has(l.currency_code)).toBe(true);
  });

  it("has a price for every listing not priced on application", () => {
    for (const l of all) if (l.price_basis !== "on_application") expect(l.asking_price).toBeGreaterThan(0);
  });

  it("covers every region with at least five listings", () => {
    const regionOf = new Map(read("data/reference/countries.json").map((c: { code: string; region_id: string }) => [c.code, c.region_id]));
    const counts = new Map<string, number>();
    for (const l of all) counts.set(regionOf.get(l.country_code) as string, (counts.get(regionOf.get(l.country_code) as string) ?? 0) + 1);
    expect(counts.size).toBe(8);
    for (const n of counts.values()) expect(n).toBeGreaterThanOrEqual(5);
  });
});
