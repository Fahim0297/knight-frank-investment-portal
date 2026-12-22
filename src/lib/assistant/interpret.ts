// Turns an investor's question into the portal's own search criteria, without any AI service.
// Pure: everything it needs (places, cities, currencies) is passed in, so it is unit-tested directly.
import type { ExplorerView } from "@/lib/portal/explorer-params";
import { type ListingFilters, NO_FILTERS, type Sort, type Tenure } from "@/lib/portal/listing-filters";
import { convert, type CurrencyTable } from "@/lib/portal/money";

export type Lexicon = {
  regions: { id: string; name: string }[];
  countries: { code: string; name: string; regionId: string }[];
  cities: { name: string; countryCode: string; regionId: string }[];
  assetClasses: { id: string; shortName: string }[];
  table: CurrencyTable;
  /** Currency assumed for amounts typed without one. */
  defaultCurrency: string;
};

export type Mode = "search" | "compare" | "count" | "help";

export type Intent = {
  mode: Mode;
  /** How many listings the answer should feature (compare and "top N" questions). */
  limit: number | null;
  view: ExplorerView & { filters: ListingFilters };
  /** Currency the investor used for amounts, so the answer can echo it. */
  currencyHint: string | null;
  /** True when nothing in the question was recognised and the words were used as a keyword search. */
  keywordFallback: boolean;
  /** True when the question built on the previous answer rather than starting a new search. */
  refined: boolean;
};

const SQ_FT_PER_SQ_M = 10.7639;

// ---------------------------------------------------------------------------------------------
// Vocabulary

const ASSET_WORDS: { pattern: RegExp; asset: string; keyword?: string }[] = [
  { pattern: /\bdata ?cent(?:re|er)s?\b/, asset: "industrial", keyword: "data centre" },
  { pattern: /\b(?:logistics?|warehous(?:e|es|ing)|industrial|distribution|sheds?|last[- ]mile)\b/, asset: "industrial" },
  { pattern: /\b(?:offices?|workspace|office buildings?)\b/, asset: "offices" },
  { pattern: /\b(?:hotels?|hospitality|resorts?)\b/, asset: "hotels" },
  { pattern: /\bretail parks?\b/, asset: "retail", keyword: "retail park" },
  { pattern: /\b(?:retail|shops?|shopping(?: cent(?:re|er)s?)?|malls?|high street|supermarkets?)\b/, asset: "retail" },
  { pattern: /\bmixed[- ]use\b/, asset: "mixed_use" },
  { pattern: /\bcare homes?\b/, asset: "other", keyword: "care" },
  { pattern: /\b(?:schools?|education)\b/, asset: "other", keyword: "school" },
  { pattern: /\bstudent (?:housing|accommodation)\b/, asset: "other", keyword: "student" },
  { pattern: /\blife sciences?\b/, asset: "other", keyword: "life science" },
  { pattern: /\b(?:alternatives?|specialist|healthcare)\b/, asset: "other" },
];

const REGION_ALIASES: Record<string, RegExp> = {
  "rest-of-world": /\brest of (?:the )?world\b/,
  "middle-east": /\b(?:middle east(?:ern)?|the gulf|gulf|gcc|mena)\b/,
  europe: /\b(?:europe|european|continental europe)\b/,
  asia: /\b(?:asia(?:n)?|apac|asia[- ]pacific)\b/,
  africa: /\b(?:africa|african)\b/,
  australia: /\b(?:australia|australian)\b/,
  usa: /\b(?:usa|united states|america|american)\b/,
  uk: /\b(?:uk|united kingdom|britain|great britain|england|scotland|wales|british)\b/,
};

const COUNTRY_ALIASES: Record<string, RegExp> = {
  AE: /\b(?:uae|emirates|emirati)\b/,
  SA: /\b(?:ksa|saudi)\b/,
  NL: /\b(?:holland|dutch)\b/,
  DE: /\bgerman\b/,
  FR: /\bfrench\b/,
  ES: /\bspanish\b/,
  IT: /\bitalian\b/,
  IE: /\birish\b/,
  JP: /\bjapanese\b/,
  IN: /\bindian\b/,
  NZ: /\bnz\b/,
  ZA: /\bsouth african\b/,
};

// City names that are also ordinary words only count when written with a capital
const CAPITALISED_ONLY = new Set(["Reading", "Bath", "Grays", "Perth", "Warwick", "Austin", "Bedford"]);

const CURRENCY_WORDS: [RegExp, string][] = [
  [/^(?:£|gbp|pounds?|sterling)$/, "GBP"],
  [/^(?:\$|us\$|usd|dollars?|us dollars?)$/, "USD"],
  [/^(?:€|eur|euros?)$/, "EUR"],
  [/^(?:aed|dirhams?)$/, "AED"],
  [/^(?:sar|riyals?)$/, "SAR"],
  [/^(?:¥|jpy|yen)$/, "JPY"],
  [/^(?:a\$|aud)$/, "AUD"],
  [/^(?:c\$|cad)$/, "CAD"],
  [/^(?:qar)$/, "QAR"],
  [/^(?:sgd|s\$)$/, "SGD"],
  [/^(?:hkd|hk\$)$/, "HKD"],
  [/^(?:inr|rupees?)$/, "INR"],
  [/^(?:zar|rand)$/, "ZAR"],
];

const NUMBER_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };

const MIN_WORDS = /(?:above|over|more than|greater than|at least|minimum(?: of)?|min\.?|from|upwards of|in excess of|exceeding|starting at|>=?|\+)\s*$/;
const MAX_WORDS = /(?:below|under|less than|lower than|up to|maximum(?: of)?|max\.?|no more than|cheaper than|not exceeding|within|<=?)\s*$/;
const INCOME_CONTEXT =
  /\b(?:income|rent(?:al)? income|rent|noi)(?:\s+(?:of|is|at|above|over|at least|from|between|min(?:imum)?|more than|greater than|in excess of|exceeding))*\s*$/;

const STOPWORDS = new Set(
  "a an the and or of in on at to for with show me find list search give what which are there is any all available please i im i'm looking we our some can you assets asset properties property opportunities opportunity investments investment deals deal".split(
    " ",
  ),
);

// ---------------------------------------------------------------------------------------------

/** Finds and removes matches, so later steps cannot read the same words twice. */
function take(text: { value: string }, pattern: RegExp): RegExpExecArray | null {
  const match = new RegExp(pattern.source, pattern.flags.replace("g", "")).exec(text.value);
  if (!match) return null;
  text.value = text.value.slice(0, match.index) + " ".repeat(match[0].length) + text.value.slice(match.index + match[0].length);
  return match;
}

function currencyOf(word: string | undefined, lexicon: Lexicon): string | null {
  if (!word) return null;
  const w = word.toLowerCase().trim();
  const code = CURRENCY_WORDS.find(([pattern]) => pattern.test(w))?.[1] ?? null;
  return code && lexicon.table[code] ? code : null;
}

const MAGNITUDES: Record<string, number> = { k: 1e3, m: 1e6, mn: 1e6, mm: 1e6, million: 1e6, millions: 1e6, b: 1e9, bn: 1e9, billion: 1e9, billions: 1e9 };

const CUR_PREFIX = String.raw`(£|€|¥|us\$|a\$|c\$|s\$|hk\$|\$|aed|sar|usd|gbp|eur|jpy|aud|cad|qar|sgd|hkd|inr|zar)?\s?`;
const NUM = String.raw`(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)`;
const MAG = String.raw`\s?(k|mn|mm|m|million|millions|bn|b|billion|billions)?\b`;
const CUR_SUFFIX = String.raw`(?:\s?(aed|sar|usd|gbp|eur|jpy|aud|cad|qar|sgd|hkd|inr|zar|dirhams?|riyals?|pounds?|sterling|dollars?|euros?|yen|rupees?|rand)\b)?`;
const MONEY = CUR_PREFIX + NUM + MAG + CUR_SUFFIX;

type Money = { amount: number; currency: string | null; hasUnit: boolean };

function readMoney(m: RegExpExecArray, offset: number, lexicon: Lexicon): Money {
  const [prefix, num, mag, suffix] = [m[offset], m[offset + 1], m[offset + 2], m[offset + 3]];
  const amount = Number(num.replace(/,/g, "")) * (mag ? MAGNITUDES[mag.toLowerCase()] : 1);
  const currency = currencyOf(prefix, lexicon) ?? currencyOf(suffix, lexicon);
  return { amount, currency, hasUnit: Boolean(prefix || suffix || mag) };
}

/** Reads the question; `previous` is the view the conversation was on, if any. */
export function interpret(message: string, lexicon: Lexicon, previous: ExplorerView | null): Intent {
  const original = message.replace(/\s+/g, " ").trim();
  const text = { value: plain(original.toLowerCase()).replace(/[“”"?!]/g, " ").replace(/[–—]/g, "-") };

  // --- What kind of answer
  let mode: Mode = "search";
  if (/^\s*(?:help|hi|hello|hey|what can you do|how does this work|how do i use)/.test(text.value)) mode = "help";
  if (take(text, /\b(?:compare|comparison|side[- ]by[- ]side|versus|vs\.?)\b/)) mode = "compare";
  if (take(text, /\b(?:how many|number of|count)\b/)) mode = "count";
  const startOver = Boolean(take(text, /\b(?:start (?:again|over)|new search|reset|clear (?:all|filters|everything))\b/));
  // "Find the closest matches" keeps the same search so the answer can suggest how to loosen it
  const widen = Boolean(take(text, /\b(?:(?:closest|nearest) match(?:es)?|widen|broaden|loosen)\b/));

  // --- Order and "top N"
  let sort: Sort | null = null;
  if (take(text, /\b(?:highest[- ]yield(?:ing)?|best[- ]yield(?:ing)?|top[- ]yield(?:ing)?|highest (?:returns?|yields?)|best returns?)\b/)) sort = "yield-desc";
  else if (take(text, /\b(?:cheapest|lowest[- ]priced?|least expensive|smallest lot size)\b/)) sort = "price-asc";
  else if (take(text, /\b(?:most expensive|priciest|highest[- ]priced?|largest lot size)\b/)) sort = "price-desc";
  else if (take(text, /\b(?:highest income|most income|largest income)\b/)) sort = "income-desc";
  else if (take(text, /\b(?:largest|biggest)\b/)) sort = "size-desc";

  // --- Money: ranges first, then single amounts with a direction
  const filters: ListingFilters = { ...NO_FILTERS };
  let currencyHint: string | null = null;
  const toGbp = (m: Money, fallback: string | null) => {
    const currency = m.currency ?? fallback ?? lexicon.defaultCurrency;
    currencyHint ??= currency;
    return Math.round(convert(m.amount, currency, "GBP", lexicon.table));
  };

  const range = new RegExp(String.raw`(?:between|from)?\s*${MONEY}\s*(?:-|to|and)\s*${MONEY}`, "i");
  for (let guard = 0; guard < 3; guard++) {
    const before = text.value;
    const m = take(text, range);
    if (!m) break;
    const low = readMoney(m, 1, lexicon);
    const high = readMoney(m, 5, lexicon);
    if (!low.hasUnit && !high.hasUnit) {
      text.value = before;
      break;
    }
    // "between 50 and 150 million euros": the first amount borrows the second's unit
    if (!m[3] && m[7]) low.amount *= MAGNITUDES[m[7].toLowerCase()];
    const currency = low.currency ?? high.currency;
    const income = INCOME_CONTEXT.test(before.slice(0, m.index));
    if (income) filters.incomeMin = toGbp(low, currency);
    else [filters.priceMin, filters.priceMax] = [toGbp(low, currency), toGbp(high, currency)];
  }

  const single = new RegExp(MONEY, "gi");
  for (const m of [...text.value.matchAll(single)]) {
    const money = readMoney(m, 1, lexicon);
    const after = text.value.slice(m.index! + m[0].length);
    if (!money.hasUnit || /^\s*(?:%|per ?cent|sq|square|years?)/.test(after)) continue;
    const before = text.value.slice(0, m.index);
    const isMax = MAX_WORDS.test(before);
    const isMin = MIN_WORDS.test(before) || /^\s*(?:\+|or more|plus)/.test(after);
    const income = INCOME_CONTEXT.test(before);
    if (income) filters.incomeMin = toGbp(money, null);
    else if (isMax) filters.priceMax = toGbp(money, null);
    else if (isMin) filters.priceMin = toGbp(money, null);
    else if (/\b(?:around|about|circa|c\.)\s*$/.test(before)) {
      const gbp = toGbp(money, null);
      [filters.priceMin, filters.priceMax] = [Math.round(gbp * 0.8), Math.round(gbp * 1.2)];
    } else continue;
    text.value = text.value.slice(0, m.index) + " ".repeat(m[0].length) + text.value.slice(m.index! + m[0].length);
  }

  // --- Yield percentages
  const pctRange = take(text, /(?:between|from)?\s*(\d+(?:\.\d+)?)\s?(?:%|per ?cent)?\s*(?:-|to|and)\s*(\d+(?:\.\d+)?)\s?(?:%|per ?cent)/);
  if (pctRange) [filters.yieldMin, filters.yieldMax] = [Number(pctRange[1]), Number(pctRange[2])];
  for (let guard = 0; guard < 2; guard++) {
    const before = text.value;
    const pct = take(text, /(\d+(?:\.\d+)?)\s?(?:%|per ?cent)(\s*(?:\+|or more|plus|or above|or higher|or less|or below|or lower))?/);
    if (!pct) break;
    const lead = before.slice(0, pct.index);
    const value = Number(pct[1]);
    if (value > 25 || /^\s*(?:let|leased|occupied|income)/.test(before.slice(pct.index + pct[0].length))) {
      filters.incomeMin = Math.max(filters.incomeMin ?? 0, 1); // "100% let" means income-producing, not a yield
      continue;
    }
    if (MAX_WORDS.test(lead) || /or (?:less|below|lower)/.test(pct[2] ?? "")) filters.yieldMax = value;
    else filters.yieldMin = value; // "yielding 6%", "above 6%", "6%+"
  }

  // --- Size
  const sizePattern = /(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s?(k)?\s?(sq\.?\s?ft|sqft|square feet|sq\.?\s?feet|sf|sq\.?\s?m|sqm|m2|m²|square met(?:re|er)s)\b/;
  for (let guard = 0; guard < 2; guard++) {
    const before = text.value;
    const size = take(text, sizePattern);
    if (!size) break;
    let value = Number(size[1].replace(/,/g, "")) * (size[2] ? 1e3 : 1);
    if (/m2|m²|sq\.?\s?m|sqm|met/.test(size[3])) value *= SQ_FT_PER_SQ_M;
    const lead = before.slice(0, size.index);
    if (MAX_WORDS.test(lead)) filters.sizeMax = Math.round(value);
    else filters.sizeMin = Math.round(value);
  }

  // "the three highest…", "top 5": read after prices and percentages so their digits are gone
  let limit: number | null = null;
  const count = take(text, /\b(?:top|first|the)?\s*(one|two|three|four|five|six|seven|eight|nine|ten|\d{1,2})\b(?!\s*(?:%|per ?cent|sq|square|k\b|m\b|mn\b|bn\b|million|billion|years?))/);
  if (count) limit = Math.min(10, NUMBER_WORDS[count[1]] ?? Number(count[1]));
  if (limit !== null && limit < 1) limit = null;

  // --- Tenure and income
  if (take(text, /\b(?:exclud(?:e|ing)|no|not|without|except)\s+(?:long[- ])?leasehold\b|\bfreehold(?: only)?\b|\bonly freehold\b/)) {
    filters.tenure = ["freehold"];
  } else if (take(text, /\b(?:long[- ])?leasehold\b/)) {
    filters.tenure = ["long_leasehold", "leasehold"] as Tenure[];
  }
  if (take(text, /\b(?:income[- ]producing|producing income|with income|fully let|tenanted|let to)\b/)) {
    filters.incomeMin = Math.max(filters.incomeMin ?? 0, 1);
  }

  // --- Asset class
  let asset: string | null = null;
  for (const word of ASSET_WORDS) {
    const m = take(text, word.pattern);
    if (!m) continue;
    asset ??= word.asset;
    if (word.keyword && word.asset === asset) filters.q = word.keyword;
  }
  if (take(text, /\b(?:all|any|every) (?:asset classes|sectors|types)\b/)) asset = "all";

  // --- Geography: city, then country, then region, most specific wins
  let regionId: string | null = null;
  let countryCode: string | null = null;
  const cities = [...lexicon.cities].sort((a, b) => b.name.length - a.name.length);
  for (const city of cities) {
    const pattern = new RegExp(String.raw`\b${escapeRegExp(plain(city.name.toLowerCase()))}\b`);
    const m = pattern.exec(text.value);
    if (!m) continue;
    if (CAPITALISED_ONLY.has(city.name) && !original.includes(city.name)) continue;
    // A city that is also a country (Singapore, Hong Kong) is treated as the country
    const country = lexicon.countries.find((c) => c.name.toLowerCase() === city.name.toLowerCase());
    take(text, pattern);
    if (country) {
      countryCode ??= country.code;
      regionId ??= country.regionId;
    } else if (!filters.cities.includes(city.name)) {
      filters.cities = [...filters.cities, city.name].sort();
      regionId ??= city.regionId;
    }
  }
  const countries = [...lexicon.countries].sort((a, b) => b.name.length - a.name.length);
  for (const c of countries) {
    const names = new RegExp(String.raw`\b${escapeRegExp(c.name.toLowerCase())}\b`);
    if (take(text, names) || (COUNTRY_ALIASES[c.code] && take(text, COUNTRY_ALIASES[c.code]))) {
      countryCode ??= c.code;
      regionId ??= c.regionId;
    }
  }
  for (const [id, pattern] of Object.entries(REGION_ALIASES)) {
    if (take(text, pattern) && lexicon.regions.some((r) => r.id === id)) regionId ??= id;
  }
  // "US" counts only in capitals, so "show us" is not America
  if (!regionId && /\bU\.?S\.?(?=\s|$|[,.])/.test(original) && lexicon.regions.some((r) => r.id === "usa")) regionId = "usa";
  // Cities in different regions cannot share one view; keep those in the first region
  if (filters.cities.length > 1) {
    filters.cities = filters.cities.filter((name) => lexicon.cities.find((c) => c.name === name)?.regionId === regionId);
  }

  if (sort) filters.sort = sort;
  if (mode === "compare" && !sort) filters.sort = "yield-desc";
  if (mode === "compare") limit = Math.min(Math.max(limit ?? 3, 2), 4);

  const recognised =
    asset !== null ||
    regionId !== null ||
    sort !== null ||
    mode !== "search" ||
    JSON.stringify({ ...filters, sort: NO_FILTERS.sort }) !== JSON.stringify(NO_FILTERS);

  // Nothing recognised: search the words themselves
  let keywordFallback = false;
  if (!recognised && !startOver && !widen) {
    const words = original
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s'-]/gu, " ")
      .split(/\s+/)
      .filter((w) => w.length > 1 && !STOPWORDS.has(w))
      .slice(0, 4);
    if (words.length) {
      filters.q = words.join(" ");
      keywordFallback = true;
    }
  }

  // --- Follow-ups build on the previous answer; a complete new question starts afresh
  // Opening words like "show me" start afresh only when the question names what to look at;
  // "compare the top three" works on the previous answer
  const opensQuestion = /^\s*(?:show|find|list|search|give|which|are there|is there|i(?:'m| am) looking|looking for|compare|what(?! about))\b/.test(
    original.toLowerCase(),
  );
  const newQuestion = !widen && (startOver || (asset !== null && regionId !== null) || (opensQuestion && (asset !== null || regionId !== null)));
  const base = !newQuestion && previous ? previous : null;
  const refined = Boolean(base);

  const view = base ? merge(base, { regionId, countryCode, asset }, filters, mode) : fresh({ regionId, countryCode, asset }, filters);
  return { mode, limit, view, currencyHint, keywordFallback, refined };
}

function fresh(place: { regionId: string | null; countryCode: string | null; asset: string | null }, filters: ListingFilters) {
  return { regionId: place.regionId, countryCode: place.countryCode, asset: place.asset ?? "all", filters: { ...filters, page: 1 } };
}

/** Applies what the follow-up mentions on top of the previous view. */
function merge(
  previous: ExplorerView,
  place: { regionId: string | null; countryCode: string | null; asset: string | null },
  next: ListingFilters,
  mode: Mode,
) {
  const before = previous.filters ?? NO_FILTERS;
  const movedPlace = place.regionId !== null;
  const filters: ListingFilters = {
    q: next.q ?? before.q,
    cities: movedPlace ? next.cities : next.cities.length ? next.cities : before.cities,
    priceMin: next.priceMin ?? before.priceMin,
    priceMax: next.priceMax ?? before.priceMax,
    yieldMin: next.yieldMin ?? before.yieldMin,
    yieldMax: next.yieldMax ?? before.yieldMax,
    incomeMin: next.incomeMin ?? before.incomeMin,
    sizeMin: next.sizeMin ?? before.sizeMin,
    sizeMax: next.sizeMax ?? before.sizeMax,
    tenure: next.tenure.length ? next.tenure : before.tenure,
    sort: next.sort !== NO_FILTERS.sort || mode === "compare" ? next.sort : before.sort,
    page: 1,
  };
  return {
    regionId: movedPlace ? place.regionId : previous.regionId,
    countryCode: movedPlace ? place.countryCode : previous.countryCode,
    asset: place.asset ?? previous.asset ?? "all",
    filters,
  };
}

/** Lower-cased text without accents, so "Sao Paulo" finds São Paulo. */
const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").normalize("NFC");

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
