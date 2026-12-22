// Words for what the assistant understood and found. Pure, so the wording is unit-tested.
import type { ExplorerView } from "@/lib/portal/explorer-params";
import { formatSizeIn } from "@/lib/portal/format";
import { type ListingFilters, NO_FILTERS, type Sort, TENURE_LABELS } from "@/lib/portal/listing-filters";
import { convert, type CurrencyTable, formatMoney } from "@/lib/portal/money";

export type Names = {
  regions: Map<string, string>;
  countries: Map<string, string>;
  assets: Map<string, string>;
};

const ASSET_PHRASES: Record<string, [string, string]> = {
  industrial: ["logistics or industrial opportunity", "logistics and industrial opportunities"],
  offices: ["office opportunity", "office opportunities"],
  hotels: ["hotel opportunity", "hotel opportunities"],
  retail: ["retail opportunity", "retail opportunities"],
  mixed_use: ["mixed-use opportunity", "mixed-use opportunities"],
  other: ["specialist opportunity", "specialist opportunities"],
  all: ["opportunity", "opportunities"],
};

const SORT_PHRASES: Record<Sort, string> = {
  "yield-desc": "highest-yielding",
  "price-asc": "lowest-priced",
  "price-desc": "highest-priced",
  "income-desc": "highest-income",
  "size-desc": "largest",
};

export const assetPhrase = (asset: string | null, count: number) => (ASSET_PHRASES[asset ?? "all"] ?? ASSET_PHRASES.all)[count === 1 ? 0 : 1];

export const sortPhrase = (sort: Sort) => SORT_PHRASES[sort];

// Regions that read naturally with "the"
const WITH_THE = new Set(["middle-east", "uk", "usa", "rest-of-world"]);

/** "in Dubai", "in the Middle East", "across all regions". */
export function placePhrase(view: ExplorerView, names: Names): string {
  const cities = view.filters?.cities ?? [];
  if (cities.length) return `in ${joinWords(cities)}`;
  if (view.countryCode) return `in ${names.countries.get(view.countryCode) ?? view.countryCode}`;
  if (view.regionId) return `in ${WITH_THE.has(view.regionId) ? "the " : ""}${names.regions.get(view.regionId) ?? view.regionId}`;
  return "across all regions";
}

/** Short labels for each part of the search, shown as chips under the answer. */
export function criteriaChips(view: ExplorerView, names: Names, table: CurrencyTable, currency: string): string[] {
  const f: ListingFilters = view.filters ?? NO_FILTERS;
  const money = (gbp: number) => formatMoney(convert(gbp, "GBP", currency, table), currency, table);
  const size = (sqFt: number) => formatSizeIn(sqFt, view.regionId);
  const chips: string[] = [];

  chips.push(view.asset && view.asset !== "all" ? (names.assets.get(view.asset) ?? view.asset) : "All asset classes");
  const place = placePhrase(view, names).replace(/^in (the )?/, "");
  chips.push(place === "across all regions" ? "All regions" : place);
  if (f.q) chips.push(`“${f.q}”`);
  if (f.priceMin !== null && f.priceMax !== null) chips.push(`${money(f.priceMin)} – ${money(f.priceMax)}`);
  else if (f.priceMin !== null) chips.push(`From ${money(f.priceMin)}`);
  else if (f.priceMax !== null) chips.push(`Up to ${money(f.priceMax)}`);
  if (f.yieldMin !== null && f.yieldMax !== null) chips.push(`Yield ${f.yieldMin}% – ${f.yieldMax}%`);
  else if (f.yieldMin !== null) chips.push(`Yield above ${f.yieldMin}%`);
  else if (f.yieldMax !== null) chips.push(`Yield up to ${f.yieldMax}%`);
  if (f.incomeMin !== null) chips.push(f.incomeMin <= 1 ? "Income-producing" : `Income from ${money(f.incomeMin)}`);
  if (f.sizeMin !== null && f.sizeMax !== null) chips.push(`${size(f.sizeMin)} – ${size(f.sizeMax)}`);
  else if (f.sizeMin !== null) chips.push(`From ${size(f.sizeMin)}`);
  else if (f.sizeMax !== null) chips.push(`Up to ${size(f.sizeMax)}`);
  if (f.tenure.length === 1 && f.tenure[0] === "freehold") chips.push("Freehold only");
  else for (const t of f.tenure) chips.push(TENURE_LABELS[t]);
  if (f.sort !== NO_FILTERS.sort) chips.push(`${SORT_PHRASES[f.sort][0].toUpperCase()}${SORT_PHRASES[f.sort].slice(1)} first`);
  return chips;
}

export const joinWords = (words: string[]) =>
  words.length <= 1 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;

export const NUMBER_NAMES = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
export const countWords = (n: number) => (n <= 10 ? NUMBER_NAMES[n] : n.toLocaleString("en-GB"));

/** Ways to loosen a search that found nothing, most useful first. */
export const RELAXATIONS: { label: string; clear: Partial<ListingFilters> }[] = [
  { label: "the price limit", clear: { priceMin: null, priceMax: null } },
  { label: "the yield limit", clear: { yieldMin: null, yieldMax: null } },
  { label: "the income requirement", clear: { incomeMin: null } },
  { label: "the size limit", clear: { sizeMin: null, sizeMax: null } },
  { label: "the tenure requirement", clear: { tenure: [] } },
  { label: "the city", clear: { cities: [] } },
  { label: "the keyword", clear: { q: null } },
];

/** Two-significant-figure amounts, so a price band reads like a person wrote it. */
const roundNicely = (n: number) => {
  const scale = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1);
  return Math.round(n / scale) * scale;
};

/** A question asking the assistant for listings like this one: same asset class and region, a similar price. */
export function similarQuestion(
  listing: { assetClassId: string; askingPrice: number | null; currencyCode: string },
  regionName: string | null,
  table: CurrencyTable,
) {
  const asset = (ASSET_PHRASES[listing.assetClassId] ?? ASSET_PHRASES.all)[1];
  const place = regionName ? ` in ${/^(?:UK|USA|Middle East|Rest of the World)$/.test(regionName) ? "the " : ""}${regionName}` : "";
  const band =
    listing.askingPrice && listing.askingPrice > 0
      ? ` between ${formatMoney(roundNicely(listing.askingPrice * 0.5), listing.currencyCode, table)} and ${formatMoney(roundNicely(listing.askingPrice * 1.5), listing.currencyCode, table)}`
      : "";
  return `Show me ${asset}${place}${band}`;
}

/** Follow-up questions offered above a list of results, worded for the interpreter. */
export function refinePrompts(filters: ListingFilters, total: number): string[] {
  const prompts: string[] = [];
  if (total > 1) prompts.push("Compare the top three");
  if (!filters.tenure.length && filters.yieldMin === null) prompts.push("Only freehold above 6%");
  else if (!filters.tenure.length) prompts.push("Only freehold");
  else if (filters.yieldMin === null) prompts.push("Yielding above 6%");
  return prompts.slice(0, 2);
}
