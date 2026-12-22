import "server-only";
import { z } from "zod";
import type { ExplorerView } from "@/lib/portal/explorer-params";
import { type ListingFilters, NO_FILTERS, SORTS } from "@/lib/portal/listing-filters";
import { convert } from "@/lib/portal/money";
import { type Intent, interpret, type Lexicon } from "./interpret";

// An open language model reads the question and fills in the same search criteria the built-in rules
// produce. It never sees listing data and cannot invent results: the database answers.
// Works with any OpenAI-compatible chat API, such as Groq's free tier or a local Ollama server.

const TOOL = "set_search_criteria";

export type ModelSettings = {
  /** e.g. https://api.groq.com/openai/v1 or http://localhost:11434/v1 */
  baseUrl: string;
  /** Tried in order; the next one is used if a model is busy, rate-limited or answers badly. */
  models: string[];
  apiKey?: string;
  timeoutMs: number;
  fetchImpl?: typeof fetch;
};

const amount = z.object({ value: z.coerce.number().positive(), currency: z.string().length(3) });
const criteria = z.object({
  mode: z.enum(["search", "compare", "count", "help"]).catch("search"),
  refine_previous: z.boolean().catch(false),
  limit: z.coerce.number().int().min(1).max(10).nullish().catch(null),
  region_id: z.string().nullish(),
  country_code: z.string().nullish(),
  cities: z.array(z.string()).max(5).nullish().catch(null),
  asset_class: z.string().nullish(),
  keyword: z.string().max(60).nullish().catch(null),
  price_min: amount.nullish().catch(null),
  price_max: amount.nullish().catch(null),
  yield_min_pct: z.coerce.number().min(0).max(25).nullish().catch(null),
  yield_max_pct: z.coerce.number().min(0).max(25).nullish().catch(null),
  income_min: amount.nullish().catch(null),
  income_producing: z.boolean().nullish().catch(null),
  size_min_sq_ft: z.coerce.number().positive().nullish().catch(null),
  size_max_sq_ft: z.coerce.number().positive().nullish().catch(null),
  freehold_only: z.boolean().nullish().catch(null),
  sort: z.enum(SORTS).nullish().catch(null),
});
export type ModelCriteria = z.infer<typeof criteria>;

function tool(lexicon: Lexicon) {
  const money = {
    type: "object",
    properties: { value: { type: "number" }, currency: { type: "string", description: "ISO code, e.g. GBP, EUR, AED" } },
    required: ["value", "currency"],
  };
  return {
    type: "function",
    function: {
      name: TOOL,
      description: "Record the property search the investor is asking for. Leave out anything they did not ask for.",
      parameters: {
        type: "object",
        properties: {
          mode: { type: "string", enum: ["search", "compare", "count", "help"] },
          refine_previous: { type: "boolean", description: "True if this follows up on the previous search rather than starting a new one" },
          limit: { type: "integer", description: "How many listings to feature, e.g. 3 for 'the three highest-yielding'" },
          region_id: { type: "string", enum: lexicon.regions.map((r) => r.id) },
          country_code: { type: "string", enum: lexicon.countries.map((c) => c.code) },
          cities: { type: "array", items: { type: "string" }, description: "City names as the investor wrote them" },
          asset_class: { type: "string", enum: [...lexicon.assetClasses.map((a) => a.id), "all"] },
          keyword: { type: "string", description: "Words to match in listing text, e.g. 'data centre' or 'care home'" },
          price_min: money,
          price_max: money,
          yield_min_pct: { type: "number" },
          yield_max_pct: { type: "number" },
          income_min: money,
          income_producing: { type: "boolean" },
          size_min_sq_ft: { type: "number" },
          size_max_sq_ft: { type: "number" },
          freehold_only: { type: "boolean" },
          sort: { type: "string", enum: [...SORTS] },
        },
        required: ["mode", "refine_previous"],
      },
    },
  };
}

function instructions(lexicon: Lexicon, previous: ExplorerView | null) {
  return (
    `You turn an institutional investor's question about commercial property into search criteria by calling ${TOOL}. ` +
    "Asset classes: industrial (logistics, warehouses, data centres), offices, hotels, retail (shops, malls, retail parks), mixed_use, " +
    "other (care homes, education, specialist). " +
    `Regions: ${lexicon.regions.map((r) => `${r.id} (${r.name})`).join(", ")}. ` +
    `Amounts without a currency are in ${lexicon.defaultCurrency}. Yields are percentages. "Excluding leasehold" means freehold only.` +
    (previous ? ` The previous search was: ${JSON.stringify(previous)}.` : "")
  );
}

/** Reads the question with the first model that answers well; null means use the built-in rules. */
export async function interpretWithModel(
  message: string,
  lexicon: Lexicon,
  previous: ExplorerView | null,
  settings: ModelSettings,
): Promise<{ intent: Intent; model: string } | null> {
  for (const model of settings.models) {
    const found = await askModel(model, message, lexicon, previous, settings);
    if (found) return { intent: toIntent(found, lexicon, previous), model };
  }
  return null;
}

async function askModel(model: string, message: string, lexicon: Lexicon, previous: ExplorerView | null, settings: ModelSettings) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), settings.timeoutMs);
  try {
    const response = await (settings.fetchImpl ?? fetch)(`${settings.baseUrl.replace(/\/+$/, "")}/chat/completions`, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "content-type": "application/json",
        ...(settings.apiKey ? { authorization: `Bearer ${settings.apiKey}` } : {}),
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        messages: [
          { role: "system", content: instructions(lexicon, previous) },
          { role: "user", content: message },
        ],
        tools: [tool(lexicon)],
        tool_choice: "required",
      }),
    });
    if (!response.ok) return null;
    const body = (await response.json()) as {
      choices?: { message?: { content?: string | null; tool_calls?: { function?: { name?: string; arguments?: unknown } }[] } }[];
    };
    const reply = body.choices?.[0]?.message;
    const call = reply?.tool_calls?.find((c) => c.function?.name === TOOL)?.function?.arguments;
    // Some local models write the criteria as JSON text instead of calling the tool
    const raw = call !== undefined ? call : jsonIn(reply?.content);
    const parsed = criteria.safeParse(typeof raw === "string" ? parseJson(raw) : raw);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function jsonIn(text: string | null | undefined): unknown {
  if (!text) return null;
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  return start >= 0 && end > start ? parseJson(text.slice(start, end + 1)) : null;
}

const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();

/** Converts the model's criteria to the same shape the rules produce, ignoring anything unknown. */
export function toIntent(c: ModelCriteria, lexicon: Lexicon, previous: ExplorerView | null): Intent {
  const gbp = (m: { value: number; currency: string } | null | undefined) => {
    if (!m) return null;
    const code = m.currency.toUpperCase();
    return Math.round(convert(m.value, lexicon.table[code] ? code : lexicon.defaultCurrency, "GBP", lexicon.table));
  };
  const country = lexicon.countries.find((x) => x.code === c.country_code?.toUpperCase());
  const cities = (c.cities ?? []).flatMap((name) => lexicon.cities.find((x) => plain(x.name) === plain(name))?.name ?? []);
  const regionId =
    lexicon.regions.find((r) => r.id === c.region_id)?.id ??
    country?.regionId ??
    lexicon.cities.find((x) => x.name === cities[0])?.regionId ??
    null;
  const asset = c.asset_class && (c.asset_class === "all" || lexicon.assetClasses.some((a) => a.id === c.asset_class)) ? c.asset_class : null;

  const filters: ListingFilters = {
    ...NO_FILTERS,
    q: c.keyword?.trim() || null,
    cities,
    priceMin: gbp(c.price_min),
    priceMax: gbp(c.price_max),
    yieldMin: c.yield_min_pct ?? null,
    yieldMax: c.yield_max_pct ?? null,
    incomeMin: gbp(c.income_min) ?? (c.income_producing ? 1 : null),
    sizeMin: c.size_min_sq_ft ? Math.round(c.size_min_sq_ft) : null,
    sizeMax: c.size_max_sq_ft ? Math.round(c.size_max_sq_ft) : null,
    tenure: c.freehold_only ? ["freehold"] : [],
    sort: c.sort ?? (c.mode === "compare" ? "yield-desc" : NO_FILTERS.sort),
  };

  const base = c.refine_previous && previous ? previous : null;
  const fromRules = interpret("", lexicon, null); // an empty intent with the default shape
  const view = base
    ? {
        regionId: regionId ?? base.regionId,
        countryCode: regionId ? (country?.code ?? null) : base.countryCode,
        asset: asset ?? base.asset ?? "all",
        filters: mergeFilters(base.filters ?? NO_FILTERS, filters, regionId !== null),
      }
    : { regionId, countryCode: country?.code ?? null, asset: asset ?? "all", filters };
  const currencyHint = (c.price_min ?? c.price_max ?? c.income_min)?.currency.toUpperCase() ?? null;
  return {
    ...fromRules,
    mode: c.mode,
    limit: c.mode === "compare" ? Math.min(Math.max(c.limit ?? 3, 2), 4) : (c.limit ?? null),
    view,
    currencyHint: currencyHint && lexicon.table[currencyHint] ? currencyHint : null,
    keywordFallback: false,
    refined: Boolean(base),
  };
}

function mergeFilters(before: ListingFilters, next: ListingFilters, movedPlace: boolean): ListingFilters {
  return {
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
    sort: next.sort !== NO_FILTERS.sort ? next.sort : before.sort,
    page: 1,
  };
}
