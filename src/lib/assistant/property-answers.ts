import "server-only";
import { inArray } from "drizzle-orm";
import { db } from "@/db";
import { propertyListings } from "@/db/schema";
import { explorerHref } from "@/lib/portal/explorer-params";
import { formatSize, formatYield, incomeLabel, occupancyLabel, priceLabel, tenureLabel } from "@/lib/portal/format";
import { type CurrencyTable, type DisplayCurrency, showMoney } from "@/lib/portal/money";
import { getPropertyDetail, getSimilarListings, type PropertyDetail } from "@/lib/portal/property-detail";
import { listingSummaryColumns } from "@/lib/portal/queries";
import type { AssistantReply } from "./answer";
import { toCard } from "./cards";
import { countWords } from "./describe";
import type { Fact, PropertyQuestion } from "./property-questions";

type Context = { assets: Map<string, string>; currency: DisplayCurrency; table: CurrencyTable };
type Answer = { answer: Omit<AssistantReply, "engine">; results: unknown[]; logHref: string };

const FOLLOW_UPS: [Fact, string][] = [
  ["tenure", "Is it freehold?"],
  ["wault", "What's the WAULT?"],
  ["tenants", "Who is it let to?"],
  ["highlights", "Why invest?"],
];

/** Answers from the listing's own figures; null if the property is no longer listed. */
export async function answerPropertyQuestion(q: PropertyQuestion, ctx: Context): Promise<Answer | null> {
  if (q.kind === "compare") return compareNamed(q.slugs, ctx);
  const detail = await getPropertyDetail(q.slug);
  if (!detail) return null;
  return q.kind === "similar" ? similarTo(detail, ctx) : about(detail, q.facts, ctx);
}

function about(detail: PropertyDetail, asked: Fact[], ctx: Context): Answer {
  const l = detail.listing;
  const money = (n: number | null) => showMoney(n, l.currencyCode, ctx.currency, ctx.table);
  const price = money(l.askingPrice);
  const yieldText = formatYield(l.netInitialYieldPct);
  const income = money(l.annualIncome);
  const size = formatSize(l.sizeSqFt, l.sizeSqM, l.regionId);
  const tenure = tenureLabel(l.tenure);
  const asset = ctx.assets.get(l.assetClassId) ?? l.assetClass;
  const wault = l.waultYears != null ? `${l.waultYears} years${detail.waultToBreakYears != null ? ` (${detail.waultToBreakYears} to break)` : ""}` : null;
  const occupancy = occupancyLabel(detail.occupancy);

  // One sentence per fact asked for, each saying plainly when the particulars are silent
  const sentence: Record<Fact, () => string> = {
    tenure: () => (tenure ? `It is ${tenure.toLowerCase()}${detail.tenureNote ? ` (${detail.tenureNote})` : ""}.` : "The particulars don't state the tenure."),
    yield: () => (yieldText ? `It is offered at a net initial yield of ${yieldText}.` : "No yield is quoted."),
    income: () => (income ? `${incomeLabel(l.incomeBasis)} is ${income} a year.` : "No income is quoted."),
    price: () => (price ? `The ${priceLabel(l.priceBasis).toLowerCase()} is ${price}.` : "The price is available on application."),
    size: () =>
      size
        ? `It extends to ${size}${detail.roomCount ? ` with ${detail.roomCount} rooms` : detail.unitCount ? ` across ${detail.unitCount} units` : ""}.`
        : "The size isn't stated.",
    wault: () => (wault ? `The WAULT is ${wault}.` : "No WAULT is given."),
    tenants: () =>
      detail.tenants ? `It is let to ${detail.tenants}.` : occupancy ? `It is ${occupancy.toLowerCase()}.` : "The tenancy isn't stated.",
    location: () => `It is at ${[detail.address, l.city, l.country].filter(Boolean).join(", ")}.`,
    highlights: () => (detail.highlights.length ? "The key investment highlights:" : "No highlights are listed."),
  };

  const overview = asked.length === 0;
  const text = overview
    ? `${l.name} is ${/^[aeiou]/i.test(asset) ? "an" : "a"} ${asset.toLowerCase()} opportunity in ${l.city}, ${l.country}${
        price ? `, ${l.priceBasis === "guide" ? "guided at" : "offered at"} ${price}` : ""
      }${yieldText ? ` with a net initial yield of ${yieldText}` : ""}.`
    : `${l.name}: ${asked.map((f) => sentence[f]()).join(" ")}`;

  const facts = overview
    ? [
        [priceLabel(l.priceBasis), price ?? "On application"],
        ["Net initial yield", yieldText],
        [incomeLabel(l.incomeBasis), income],
        ["Size", size],
        ["Tenure", tenure],
        ["WAULT", wault],
      ].flatMap(([label, value]) => (value ? [{ label: label!, value }] : []))
    : undefined;
  const showHighlights = overview || asked.includes("highlights");

  return {
    answer: {
      text,
      chips: [l.name],
      results: [toCard(l, ctx.assets, ctx.currency, ctx.table)],
      comparison: false,
      total: 1,
      viewAllHref: null,
      // Follow-ups such as "Is it freehold?" refer to this property
      stateHref: `/opportunities/${l.slug}`,
      alternative: null,
      suggestions: [...FOLLOW_UPS.filter(([f]) => !asked.includes(f)).map(([, q]) => q).slice(0, 2), "Anything similar?"],
      facts,
      highlights: showHighlights ? detail.highlights.slice(0, overview ? 3 : 6) : undefined,
    },
    results: [l],
    logHref: `/opportunities/${l.slug}`,
  };
}

async function similarTo(detail: PropertyDetail, ctx: Context): Promise<Answer> {
  const l = detail.listing;
  const similar = await getSimilarListings(detail);
  const listHref = explorerHref({ regionId: l.regionId, countryCode: null, asset: l.assetClassId }, {});
  return {
    answer: {
      text: similar.length
        ? `Here ${similar.length === 1 ? "is one opportunity" : `are ${countWords(similar.length)} opportunities`} like ${l.name}: the same asset class, nearest location and closest price.`
        : `There are no other ${(ctx.assets.get(l.assetClassId) ?? l.assetClass).toLowerCase()} opportunities like ${l.name} on the portal at the moment.`,
      chips: [`Like ${l.name}`],
      results: similar.map((s) => toCard(s, ctx.assets, ctx.currency, ctx.table)),
      comparison: false,
      total: similar.length,
      viewAllHref: similar.length ? listHref : null,
      stateHref: listHref,
      alternative: null,
      suggestions: similar.length > 1 ? ["Compare the top three", "Only freehold"] : [],
    },
    results: similar,
    logHref: `/opportunities/${l.slug}`,
  };
}

async function compareNamed(slugs: string[], ctx: Context): Promise<Answer | null> {
  const rows = await db.select(listingSummaryColumns).from(propertyListings).where(inArray(propertyListings.slug, slugs));
  const ordered = slugs.flatMap((s) => rows.find((r) => r.slug === s) ?? []);
  if (ordered.length < 2) return null;
  const names = ordered.map((r) => r.name);
  return {
    answer: {
      text: `Here are ${names.slice(0, -1).join(", ")} and ${names.at(-1)}, side by side.`,
      chips: names,
      results: ordered.map((r) => toCard(r, ctx.assets, ctx.currency, ctx.table)),
      comparison: true,
      total: ordered.length,
      viewAllHref: null,
      stateHref: null,
      alternative: null,
      suggestions: [],
    },
    results: ordered,
    logHref: `/opportunities/${ordered[0].slug}`,
  };
}
