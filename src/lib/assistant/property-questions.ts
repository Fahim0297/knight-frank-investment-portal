// Questions about particular properties ("Is Ebro Valley freehold?"), answered from the database.

export type PropertyRef = { slug: string; name: string };
export type Fact = "tenure" | "yield" | "income" | "price" | "size" | "wault" | "tenants" | "location" | "highlights";
export type PropertyQuestion =
  | { kind: "about"; slug: string; facts: Fact[] }
  | { kind: "compare"; slugs: string[] }
  | { kind: "similar"; slug: string };

const FACTS: [Fact, RegExp][] = [
  ["tenure", /\b(?:tenure|freehold|leasehold|virtual freehold)\b/],
  ["yield", /\b(?:yields?|niy|return)\b/],
  ["income", /\b(?:income|rent|rental|rents|noi)\b/],
  ["price", /\b(?:price|cost|costs|asking|how much|valuation)\b/],
  ["size", /\b(?:size|sq ft|sq m|square (?:feet|foot|metres|meters)|gla|nla|how big|floor area|area)\b/],
  ["wault", /\b(?:wault|lease length|lease term|unexpired|lease expir(?:y|ies)|term certain|lease)\b/],
  ["tenants", /\b(?:tenants?|let to|occupiers?|occupancy|occupied|vacan(?:t|cy))\b/],
  ["location", /\b(?:where|location|located|address)\b/],
  ["highlights", /\b(?:highlights?|why|strengths?|selling points?|key points|attractive)\b/],
];

// Words that describe a building rather than name it: "Ebro Valley Logistics Park" is known as "Ebro Valley"
const GENERIC = new Set(
  "logistics industrial distribution park parks centre center shopping retail business office offices house tower quarter hotel hotels residence student estate warehouse plaza mall building buildings campus court square place street road".split(
    " ",
  ),
);

const SEARCH_WORDS = /\b(?:show|find|list|search|any|which|are there|is there|opportunities|assets|properties|listings|investments)\b/;
const POINTS_HERE = /\b(?:it|its|this|this one|here|the property|the asset|the building)\b/;
const SIMILAR = /\b(?:similar|comparable|alternatives? to|(?:more|others|ones|properties|assets|opportunities|investments) like|like (?:it|this|that))\b/;
const ASSET_WORDS = /\b(?:offices?|hotels?|logistics|industrial|warehouses?|retail|shops?|malls?|mixed use|care homes?|data cent(?:re|er)s?|student|residential)\b/;

/** Lower case, accents and punctuation removed, padded so words can be matched whole. */
export const plainWords = (s: string) =>
  ` ${s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/['’]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()} `;

/** Names an investor might use for each property; a name shared by two properties is dropped. */
function namesFor(properties: PropertyRef[], placeNames: Set<string>) {
  const owners = new Map<string, Set<string>>();
  const singleWord = new Set<string>();
  const add = (key: string, slug: string, single = false) => {
    const k = key.trim();
    if (k.length < 4 || placeNames.has(k)) return;
    (owners.get(k) ?? owners.set(k, new Set()).get(k)!).add(slug);
    if (single) singleWord.add(k);
  };
  for (const p of properties) {
    const full = plainWords(p.name).trim();
    add(full, p.slug);
    const main = plainWords(p.name.split(",")[0]).trim();
    add(main, p.slug);
    const words = main.split(" ");
    if (/^\d/.test(words[0]) && words.length > 2) add(words.slice(1).join(" "), p.slug); // "88 Jermyn Street" → "jermyn street"
    const lead: string[] = [];
    for (const w of words) {
      if (GENERIC.has(w)) break;
      lead.push(w);
    }
    if (lead.length >= 2 && lead.length < words.length) add(lead.join(" "), p.slug);
    if (lead.length === 1 && lead[0].length >= 5 && words.length > 1) add(lead[0], p.slug, true);
  }
  return [...owners]
    .filter(([, slugs]) => slugs.size === 1)
    .map(([key, slugs]) => ({ key, slug: [...slugs][0], single: singleWord.has(key) }))
    .sort((a, b) => b.key.length - a.key.length);
}

/** Properties named in the question, in the order they are mentioned. */
export function findProperties(message: string, properties: PropertyRef[], placeNames: string[]): string[] {
  const places = new Set(placeNames.map((n) => plainWords(n).trim()));
  let text = plainWords(message);
  const original = message.normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/['’]/g, "");
  const found: { slug: string; at: number }[] = [];
  for (const { key, slug, single } of namesFor(properties, places)) {
    const at = text.indexOf(` ${key} `);
    if (at < 0) continue;
    // A single word such as "Northside" counts only when written as a name
    if (single && !new RegExp(`\\b${key[0].toUpperCase()}${key.slice(1)}\\b`).test(original)) continue;
    if (!found.some((f) => f.slug === slug)) found.push({ slug, at });
    text = text.slice(0, at) + " ".repeat(key.length + 2) + text.slice(at + key.length + 2);
  }
  return found.sort((a, b) => a.at - b.at).map((f) => f.slug);
}

export const factsIn = (message: string): Fact[] => {
  const text = plainWords(message);
  return FACTS.filter(([, pattern]) => pattern.test(text)).map(([fact]) => fact);
};

/**
 * A question about specific properties, or null for an ordinary search. `current` is the property
 * the investor is looking at or last asked about, so "Is it freehold?" has a subject.
 */
export function readPropertyQuestion(
  message: string,
  properties: PropertyRef[],
  placeNames: string[],
  current: string | null,
): PropertyQuestion | null {
  const named = findProperties(message, properties, placeNames);
  const text = plainWords(message);
  if (named.length >= 2) return { kind: "compare", slugs: named.slice(0, 4) };
  if (named.length === 1) {
    return SIMILAR.test(text) ? { kind: "similar", slug: named[0] } : { kind: "about", slug: named[0], facts: factsIn(message) };
  }
  if (!current) return null;
  if (SIMILAR.test(text) && !/\b(?:in|across)\b/.test(text)) return { kind: "similar", slug: current };
  const facts = factsIn(message);
  // A short question about a fact refers to the property in view, unless it names where or what to look for
  const placed = placeNames.some((n) => text.includes(plainWords(n))) || ASSET_WORDS.test(text);
  const aboutHere = POINTS_HERE.test(text) || (facts.length > 0 && !placed && text.trim().split(" ").length <= 8);
  return aboutHere && !SEARCH_WORDS.test(text) ? { kind: "about", slug: current, facts } : null;
}
