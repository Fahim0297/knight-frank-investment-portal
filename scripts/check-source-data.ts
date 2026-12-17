/**
 * Checks the transcribed brochure data and writes docs/data-quality-report.md.
 *
 * Two arithmetic checks catch transcription and typing errors in the source:
 *   1. Price per sq ft: asking price ÷ size should match the stated £ psf.
 *   2. Net initial yield: income ÷ (price × (1 + purchaser's costs)) should
 *      match the stated NIY. UK investment yields are quoted net of
 *      purchaser's costs, conventionally about 6.8%.
 *
 * Run with: npm run data:check
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const PURCHASER_COSTS = 0.068;
const PSF_TOLERANCE = 0.03; // 3%
const YIELD_TOLERANCE_PTS = 0.35; // percentage points

type DataNote = { field: string; issue: string; action: string };
type SourceListing = {
  source_ref: string;
  source_page: number;
  slug: string;
  name: string;
  city: string;
  asset_class: string;
  asking_price: number | null;
  stated_price_per_sq_ft: number | null;
  stated_net_initial_yield_pct: number | null;
  annual_income: number | null;
  income_basis: string | null;
  size_sq_ft: number | null;
  tenure_note: string | null;
  include: boolean;
  exclusion_reason: string | null;
  data_notes: DataNote[];
};

const root = path.resolve(__dirname, "..");
const source = JSON.parse(
  readFileSync(path.join(root, "data/source/uk-private-office-oct-2024.json"), "utf8"),
) as { source_document: string; listings: SourceListing[] };

type CheckRow = {
  listing: string;
  page: number;
  check: string;
  stated: string;
  calculated: string;
  result: "Pass" | "Flag";
  explained: boolean;
};

const rows: CheckRow[] = [];
const gbp = (n: number) => `£${Math.round(n).toLocaleString("en-GB")}`;

for (const l of source.listings.filter((l) => l.include)) {
  const explained = (field: string) => l.data_notes.some((n) => n.field === field);

  if (l.asking_price && l.size_sq_ft && l.stated_price_per_sq_ft) {
    const calc = l.asking_price / l.size_sq_ft;
    const diff = Math.abs(calc - l.stated_price_per_sq_ft) / l.stated_price_per_sq_ft;
    rows.push({
      listing: l.name,
      page: l.source_page,
      check: "Price per sq ft",
      stated: gbp(l.stated_price_per_sq_ft),
      calculated: gbp(calc),
      result: diff <= PSF_TOLERANCE ? "Pass" : "Flag",
      explained: explained("stated_price_per_sq_ft"),
    });
  }

  const incomeIsRent = l.income_basis === "passing_rent" || l.income_basis === "net_operating_income";
  if (l.asking_price && l.annual_income && incomeIsRent && l.stated_net_initial_yield_pct) {
    // Long leaseholds with a geared ground rent: the stated yield is net of it.
    const groundRentShare = /10% of gross/i.test(l.tenure_note ?? "") ? 0.1 : 0;
    const netIncome = l.annual_income * (1 - groundRentShare);
    const calc = (netIncome / (l.asking_price * (1 + PURCHASER_COSTS))) * 100;
    const diff = Math.abs(calc - l.stated_net_initial_yield_pct);
    rows.push({
      listing: l.name,
      page: l.source_page,
      check: "Net initial yield",
      stated: `${l.stated_net_initial_yield_pct.toFixed(2)}%`,
      calculated: `${calc.toFixed(2)}%`,
      result: diff <= YIELD_TOLERANCE_PTS ? "Pass" : "Flag",
      explained: explained("stated_net_initial_yield_pct"),
    });
  }
}

const included = source.listings.filter((l) => l.include);
const excluded = source.listings.filter((l) => !l.include);
const corrections = source.listings.flatMap((l) =>
  l.data_notes.map((n) => ({ listing: l.name, page: l.source_page, ...n })),
);
const flags = rows.filter((r) => r.result === "Flag");
const unexplained = flags.filter((r) => !r.explained);

const md: string[] = [];
md.push("# Data quality report", "");
md.push(`Source: ${source.source_document}.`, "");
md.push("## Summary", "");
md.push(`- Listings transcribed: ${source.listings.length} (18 Glebe Road appeared twice and was merged)`);
md.push(`- Included in the portal: ${included.length}`);
md.push(`- Excluded: ${excluded.length}`);
md.push(`- Arithmetic checks run: ${rows.length}; passed: ${rows.length - flags.length}; flagged: ${flags.length} (unexplained: ${unexplained.length})`);
md.push(`- Data notes (corrections and assumptions): ${corrections.length}`, "");
md.push("## How the checks work", "");
md.push("- **Price per sq ft:** asking price ÷ size, compared with the stated £ psf (within 3%).");
md.push(`- **Net initial yield:** income ÷ (price × ${1 + PURCHASER_COSTS}), compared with the stated NIY (within ${YIELD_TOLERANCE_PTS} percentage points). UK yields are quoted net of purchaser's costs of about 6.8%.`, "");
md.push("## Check results", "");
md.push("| Listing | Page | Check | Stated | Calculated | Result |", "|---|---|---|---|---|---|");
for (const r of rows) {
  const result = r.result === "Pass" ? "Pass" : r.explained ? "Flag (see note)" : "**Flag**";
  md.push(`| ${r.listing} | ${r.page} | ${r.check} | ${r.stated} | ${r.calculated} | ${result} |`);
}
md.push("", "## Corrections and assumptions", "");
md.push("| Listing | Page | Field | Issue | Action |", "|---|---|---|---|---|");
for (const c of corrections) md.push(`| ${c.listing} | ${c.page} | ${c.field} | ${c.issue} | ${c.action} |`);
md.push("", "## Excluded listings", "");
md.push("| Listing | Page | Reason |", "|---|---|---|");
for (const l of excluded) md.push(`| ${l.name} | ${l.source_page} | ${l.exclusion_reason} |`);
md.push("");

writeFileSync(path.join(root, "docs/data-quality-report.md"), md.join("\n"));

console.log(`Checks: ${rows.length}, passed ${rows.length - flags.length}, flagged ${flags.length}, unexplained ${unexplained.length}`);
for (const f of flags) console.log(`  ${f.result}${f.explained ? " (explained)" : ""}: ${f.listing} ${f.check} stated ${f.stated} calc ${f.calculated}`);
if (unexplained.length) process.exitCode = 1;
