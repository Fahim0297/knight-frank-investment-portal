import "server-only";
import { and, eq, gte, sql } from "drizzle-orm";
import { cache } from "react";
import { db } from "@/db";
import { assistantQueries, propertyListings } from "@/db/schema";
import { env } from "@/lib/env";
import { explorerHref, explorerParamsFromHref, type ExplorerView } from "@/lib/portal/explorer-params";
import { NO_FILTERS } from "@/lib/portal/listing-filters";
import type { CurrencyTable, DisplayCurrency } from "@/lib/portal/money";
import { explorerReference, getListingPage, getReference, type ListingSummary } from "@/lib/portal/queries";
import {
  assetPhrase,
  countWords,
  criteriaChips,
  type Names,
  placePhrase,
  RELAXATIONS,
  sortPhrase,
} from "./describe";
import { type ResultCard, toCard } from "./cards";
import { type Intent, interpret, type Lexicon } from "./interpret";
import { interpretWithModel } from "./language-model";
import { answerPropertyQuestion } from "./property-answers";
import { readPropertyQuestion } from "./property-questions";

export type { ResultCard } from "./cards";

export type AssistantReply = {
  text: string;
  chips: string[];
  results: ResultCard[];
  comparison: boolean;
  total: number;
  /** Opens the full list in the portal. */
  viewAllHref: string | null;
  /** The search this answer stands for; sent back with the next question so follow-ups can refine it. */
  stateHref: string | null;
  alternative: { text: string; href: string } | null;
  suggestions: string[];
  engine: "rules" | "language_model";
  /** Figures and highlights for a question about one property */
  facts?: { label: string; value: string }[];
  highlights?: string[];
};

export const EXAMPLE_QUESTIONS = [
  "Show me all logistics assets in Europe yielding above 6.5%.",
  "What hotels are available in the Middle East below AED 500 million?",
  "Compare the three highest-yielding office assets in the UK.",
  "Show me income-producing logistics investments in Europe between €50m and €150m, above 6%, excluding leasehold.",
];

const QUESTIONS_PER_WINDOW = 30;

export const getLexiconParts = cache(async () => {
  const reference = await getReference();
  const [cities, properties] = await Promise.all([
    db
      .selectDistinct({ name: propertyListings.city, countryCode: propertyListings.countryCode, regionId: propertyListings.regionId })
      .from(propertyListings),
    db.select({ slug: propertyListings.slug, name: propertyListings.name }).from(propertyListings),
  ]);
  return { reference, cities, properties };
});

export async function answerQuestion(input: {
  message: string;
  stateHref: string | null;
  contextHref: string | null;
  userId: string;
  currency: DisplayCurrency;
  table: CurrencyTable;
}): Promise<AssistantReply> {
  const { reference, cities, properties } = await getLexiconParts();
  const ref = explorerReference(reference);
  const names: Names = {
    regions: new Map(reference.regions.map((r) => [r.id, r.name])),
    countries: new Map(reference.countries.map((c) => [c.code, c.name])),
    assets: new Map(reference.assetClasses.map((a) => [a.id, a.shortName])),
  };
  const shownIn = input.currency === "LOCAL" ? "GBP" : input.currency;
  const lexicon: Lexicon = {
    regions: reference.regions.map((r) => ({ id: r.id, name: r.name })),
    countries: reference.countries.map((c) => ({ code: c.code, name: c.name, regionId: c.regionId })),
    cities,
    assetClasses: reference.assetClasses.map((a) => ({ id: a.id, shortName: a.shortName })),
    table: input.table,
    defaultCurrency: shownIn,
  };

  if (await overLimit(input.userId)) {
    return emptyReply("You have asked a lot of questions in the last few minutes. Please wait a moment and try again.");
  }

  // Questions about particular properties are answered straight from the database
  const placeNames = [...cities.map((c) => c.name), ...reference.countries.map((c) => c.name), ...reference.regions.map((r) => r.name)];
  const current = propertyIn(input.stateHref) ?? propertyIn(input.contextHref);
  const aboutProperty = readPropertyQuestion(input.message, properties, placeNames, current);
  if (aboutProperty) {
    const reply = await answerPropertyQuestion(aboutProperty, { assets: names.assets, currency: input.currency, table: input.table });
    if (reply) {
      await db.insert(assistantQueries).values({
        userId: input.userId,
        message: input.message,
        engine: "rules",
        model: null,
        searchHref: reply.logHref,
        resultCount: reply.results.length,
      });
      return { ...reply.answer, engine: "rules" };
    }
  }

  // The conversation's last search, or the listing page the investor is looking at
  const previousHref = input.stateHref ?? input.contextHref;
  const previous = previousHref ? explorerParamsFromHref(previousHref, ref) : null;

  let engine: AssistantReply["engine"] = "rules";
  let model: string | null = null;
  let intent: Intent | null = null;
  if (env.ASSISTANT_LLM_URL) {
    const read = await interpretWithModel(input.message, lexicon, previous, {
      baseUrl: env.ASSISTANT_LLM_URL,
      models: env.ASSISTANT_LLM_MODELS,
      apiKey: env.ASSISTANT_LLM_API_KEY,
      timeoutMs: env.ASSISTANT_LLM_TIMEOUT_MS,
    });
    if (read) {
      intent = read.intent;
      model = read.model;
      engine = "language_model";
    }
  }
  intent ??= interpret(input.message, lexicon, previous);

  if (intent.mode === "help") {
    return {
      ...emptyReply(
        "Ask me about the opportunities in plain English. I can search by region, country or city, asset class, price in any currency, yield, income, size and tenure, put the best matches side by side, and refine the last answer when you follow up.",
      ),
      suggestions: EXAMPLE_QUESTIONS.slice(0, 3),
      engine,
    };
  }

  const view = intent.view;
  const page = await getListingPage(view);
  const chipCurrency = intent.currencyHint ?? shownIn;
  const chips = criteriaChips(view, names, input.table, chipCurrency);
  const viewAllHref = explorerHref(view, {});
  const place = placePhrase(view, names);
  const total = page.total;
  const card = (l: ListingSummary): ResultCard => toCard(l, names.assets, input.currency, input.table);

  let text: string;
  let results: ResultCard[] = [];
  let alternative: AssistantReply["alternative"] = null;
  const asset = assetPhrase(view.asset, total);

  if (total === 0) {
    text = `I couldn't find any ${assetPhrase(view.asset, 2)} ${place} that match all of that.`;
    const closest = await bestRelaxation(view);
    if (closest) {
      alternative = { text: closest.text, href: closest.href };
      results = closest.items.slice(0, 3).map(card);
    }
  } else if (intent.mode === "count") {
    text = `There ${total === 1 ? "is" : "are"} ${countWords(total)} ${asset} ${place}.`;
    results = page.items.slice(0, 3).map(card);
  } else if (intent.mode === "compare") {
    results = page.items.slice(0, intent.limit ?? 3).map(card);
    const shown = results.length;
    text =
      shown < 2
        ? `There is only one ${assetPhrase(view.asset, 1)} ${place} that matches, so there is nothing to compare it with.`
        : `Here ${shown === 1 ? "is" : "are"} the ${countWords(shown)} ${sortPhrase(view.filters.sort)} ${assetPhrase(view.asset, shown)} ${place}, side by side.${
            total > shown ? ` ${countWords(total)[0].toUpperCase()}${countWords(total).slice(1)} match in all.` : ""
          }`;
  } else {
    results = page.items.slice(0, intent.limit ?? 3).map(card);
    // A question about yield is answered with the best yield, whatever the order
    const top =
      view.filters.yieldMin !== null || view.filters.yieldMax !== null
        ? [...page.items].sort((a, b) => (b.netInitialYieldPct ?? -1) - (a.netInitialYieldPct ?? -1))[0]
        : page.items[0];
    const sortForHighlight = view.filters.yieldMin !== null || view.filters.yieldMax !== null ? "yield-desc" : view.filters.sort;
    text = `I found ${countWords(total)} ${asset} ${place}.${highlight(top, { ...view, filters: { ...view.filters, sort: sortForHighlight } }, card)}`;
    if (intent.keywordFallback) text = `I searched for “${view.filters.q}”. ${text}`;
  }

  await db.insert(assistantQueries).values({
    userId: input.userId,
    message: input.message,
    engine,
    model,
    searchHref: viewAllHref,
    resultCount: total,
  });

  return {
    text,
    chips,
    results,
    comparison: intent.mode === "compare" && results.length >= 2,
    total,
    viewAllHref: total > 0 ? viewAllHref : null,
    stateHref: viewAllHref,
    alternative,
    suggestions: followUps(view, intent, total),
    engine,
  };
}

/** The property behind a property page address. */
const propertyIn = (href: string | null) => href?.match(/^\/opportunities\/([a-z0-9-]{1,120})$/)?.[1] ?? null;

function highlight(top: ListingSummary | undefined, view: ExplorerView & { filters: typeof NO_FILTERS }, card: (l: ListingSummary) => ResultCard) {
  if (!top) return "";
  const c = card(top);
  switch (view.filters.sort) {
    case "yield-desc":
      return c.yield ? ` The highest yield is ${c.yield} at ${top.name}, ${top.city}.` : "";
    case "price-asc":
      return ` The lowest asking price is ${c.price}, for ${top.name}.`;
    case "income-desc":
      return c.income ? ` ${top.name} has the highest income, ${c.income} a year.` : "";
    case "size-desc":
      return c.size ? ` The largest is ${top.name} at ${c.size}.` : "";
    default:
      return ` The largest by asking price is ${top.name}, ${top.city}, at ${c.price}.`;
  }
}

/** One or two sensible next questions. */
function followUps(view: ExplorerView & { filters: typeof NO_FILTERS }, intent: Intent, total: number): string[] {
  const out: string[] = [];
  if (total > 1 && intent.mode !== "compare") out.push(`Compare the top three`);
  if (total > 0 && !view.filters.tenure.length) out.push("Only freehold");
  if (total > 0 && view.filters.yieldMin === null) out.push("Yielding above 6%");
  if (view.regionId !== "europe") out.push("What about Europe?");
  else out.push("What about the Middle East?");
  return out.slice(0, 3);
}

/** For a search with no results: the single loosening that brings back the most listings, with those listings. */
async function bestRelaxation(view: ExplorerView & { filters: typeof NO_FILTERS }) {
  const f = view.filters;
  const options = RELAXATIONS.filter(({ clear }) =>
    Object.keys(clear).some((key) => {
      const value = f[key as keyof typeof f];
      return Array.isArray(value) ? value.length > 0 : value !== null;
    }),
  );
  let best: { text: string; href: string; total: number; items: ListingSummary[] } | null = null;
  for (const option of options.slice(0, 4)) {
    const loosened = { ...view, filters: { ...f, ...option.clear } };
    const { total, items } = await getListingPage(loosened);
    if (total > 0 && (!best || total > best.total)) {
      best = { text: `Without ${option.label} there ${total === 1 ? "is" : "are"} ${countWords(total)}.`, href: explorerHref(loosened, {}), total, items };
    }
  }
  if (!best && (view.regionId || view.countryCode)) {
    const everywhere = { ...view, regionId: null, countryCode: null, filters: { ...f, cities: [] } };
    const { total, items } = await getListingPage(everywhere);
    if (total > 0) best = { text: `Across all regions there ${total === 1 ? "is" : "are"} ${countWords(total)}.`, href: explorerHref(everywhere, {}), total, items };
  }
  return best;
}

async function overLimit(userId: string) {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(assistantQueries)
    .where(and(eq(assistantQueries.userId, userId), gte(assistantQueries.createdAt, sql`now() - interval '10 minutes'`)));
  return row.count >= QUESTIONS_PER_WINDOW;
}

function emptyReply(text: string): AssistantReply {
  return {
    text,
    chips: [],
    results: [],
    comparison: false,
    total: 0,
    viewAllHref: null,
    stateHref: null,
    alternative: null,
    suggestions: [],
    engine: "rules",
  };
}
