import type { Metadata } from "next";
import Link from "next/link";
import { ListingCard } from "@/components/portal/listing-card";
import { ShortlistButton } from "@/components/portal/shortlist-button";
import { buttonClasses } from "@/components/ui/button";
import { Eyebrow } from "@/components/ui/eyebrow";
import { requireUser } from "@/lib/auth/session";
import { explorerHref } from "@/lib/portal/explorer-params";
import { formatSize, formatYield, occupancyLabel, priceLabel, SQ_M_PER_SQ_FT, tenureLabel, usesSquareFeet } from "@/lib/portal/format";
import { type CurrencyTable, type DisplayCurrency, DISPLAY_CURRENCY_LABELS, showMoney, toDisplayCurrency } from "@/lib/portal/money";
import { getCurrencyTable, getReference } from "@/lib/portal/queries";
import { chooseForComparison, COMPARE_LIMIT, getShortlist, type ShortlistEntry } from "@/lib/portal/shortlist";
import { CompareChooser } from "./compare-chooser";

export const metadata: Metadata = { title: "Your shortlist" };

export default async function ShortlistPage({ searchParams }: PageProps<"/shortlist">) {
  const { compare } = await searchParams;
  const requested = (Array.isArray(compare) ? compare : compare ? [compare] : []).filter((s) => /^[a-z0-9-]{1,120}$/.test(s));
  const [{ user }, reference, table] = await Promise.all([requireUser(), getReference(), getCurrencyTable()]);
  const entries = await getShortlist(user.id);
  const currency = toDisplayCurrency(user.preferredCurrency);
  const assetNames = new Map(reference.assetClasses.map((a) => [a.id, a.shortName]));
  const chosen = chooseForComparison(entries, requested);
  const compared = chosen.flatMap((slug) => entries.find((e) => e.slug === slug) ?? []);

  return (
    <main className="flex-1 bg-kf-stone">
      <section className="mx-auto max-w-7xl px-6 py-10">
        <Eyebrow className="text-kf-muted">Your shortlist</Eyebrow>
        <h1 className="mt-3 font-serif text-4xl">
          {entries.length === 0
            ? "Nothing shortlisted yet"
            : `${entries.length} shortlisted ${entries.length === 1 ? "opportunity" : "opportunities"}`}
        </h1>

        {entries.length === 0 ? (
          <div className="mt-8 max-w-2xl border border-kf-line bg-white p-8">
            <p className="text-kf-muted">
              Use the heart on any opportunity to keep it here. You can then compare up to {COMPARE_LIMIT} side by side on asking
              price, yield, income, size, location and tenure.
            </p>
            <Link href={explorerHref({ regionId: null, countryCode: null, asset: null }, { asset: "all" })} className={`mt-6 ${buttonClasses("primary")}`}>
              Browse all opportunities
            </Link>
          </div>
        ) : (
          <>
            <div className="mt-8 border border-kf-line bg-white">
              <div className="border-b border-kf-line px-6 py-5">
                <h2 className="font-serif text-2xl">Compare side by side</h2>
                <p className="mt-1 text-sm text-kf-muted">
                  Choose up to {COMPARE_LIMIT}. Prices in {DISPLAY_CURRENCY_LABELS[currency].toLowerCase()}.
                </p>
                {entries.length > 1 && (
                  <CompareChooser options={entries.map((e) => ({ slug: e.slug, name: e.name }))} selected={chosen} limit={COMPARE_LIMIT} />
                )}
              </div>
              <Comparison entries={compared} assetNames={assetNames} currency={currency} table={table} />
            </div>

            <h2 className="mt-12 font-serif text-2xl">All shortlisted</h2>
            <ul className="mt-6 grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
              {entries.map((listing) => (
                <li key={listing.slug}>
                  <ListingCard
                    listing={listing}
                    shortlisted
                    assetShortName={assetNames.get(listing.assetClassId) ?? listing.assetClass}
                    currency={currency}
                    table={table}
                  />
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </main>
  );
}

type Row = { label: string; value: (e: ShortlistEntry) => string | null; best?: "highest" | "longest"; score?: (e: ShortlistEntry) => number | null };

function Comparison({
  entries,
  assetNames,
  currency,
  table,
}: {
  entries: ShortlistEntry[];
  assetNames: Map<string, string>;
  currency: DisplayCurrency;
  table: CurrencyTable;
}) {
  // One unit across the row, so the figures can be compared
  const sqFt = entries.every((e) => usesSquareFeet(e.regionId));
  const rows: Row[] = [
    { label: "Location", value: (e) => `${e.city}, ${e.country}` },
    { label: "Asset class", value: (e) => assetNames.get(e.assetClassId) ?? e.assetClass },
    { label: "Asking price", value: (e) => showMoney(e.askingPrice, e.currencyCode, currency, table) ?? priceLabel(e.priceBasis) },
    { label: "Net initial yield", value: (e) => formatYield(e.netInitialYieldPct), best: "highest", score: (e) => e.netInitialYieldPct },
    { label: "Net income", value: (e) => showMoney(e.annualIncome, e.currencyCode, currency, table), best: "highest", score: (e) => e.annualIncomeGbp },
    { label: "Size (GLA/NLA)", value: (e) => (sqFt ? formatSize(e.sizeSqFt, null, "uk") : formatSize(e.sizeSqFt, e.sizeSqM, "europe")) },
    {
      label: sqFt ? "Price per sq ft" : "Price per sq m",
      value: (e) =>
        e.askingPrice && e.sizeSqFt ? showMoney(e.askingPrice / (sqFt ? e.sizeSqFt : e.sizeSqFt * SQ_M_PER_SQ_FT), e.currencyCode, currency, table) : null,
    },
    { label: "Tenure", value: (e) => tenureLabel(e.tenure) },
    { label: "WAULT", value: (e) => (e.waultYears != null ? `${e.waultYears} years` : null), best: "longest", score: (e) => e.waultYears },
    { label: "Occupancy", value: (e) => occupancyLabel(e.occupancy) },
  ];

  if (entries.length === 0) return <p className="px-6 py-6 text-sm text-kf-muted">Choose opportunities above to compare them.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] border-collapse text-sm">
        <thead>
          <tr className="border-b border-kf-line">
            <th scope="col" className="sticky left-0 w-28 bg-white px-4 py-4 text-left align-bottom text-[11px] font-medium tracking-[0.08em] text-kf-muted uppercase sm:w-44 sm:px-6">
              <span className="sr-only">Measure</span>
            </th>
            {entries.map((e) => (
              <th key={e.slug} scope="col" className="min-w-44 px-4 py-4 text-left align-top font-normal">
                <div className="flex items-start justify-between gap-3">
                  <Link href={`/opportunities/${e.slug}`} className="font-serif text-lg leading-snug hover:text-kf-red hover:underline">
                    {e.name}
                  </Link>
                  <ShortlistButton slug={e.slug} name={e.name} shortlisted />
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const scores = row.score ? entries.map(row.score) : [];
            const top = Math.max(...scores.filter((n): n is number => n != null));
            const marked = row.best && entries.length > 1 && scores.filter((n) => n === top).length === 1;
            return (
              <tr key={row.label} className="border-b border-kf-line last:border-0">
                <th scope="row" className="sticky left-0 bg-white px-4 py-3 text-left text-[11px] font-medium tracking-[0.08em] text-kf-muted uppercase sm:px-6">
                  {row.label}
                </th>
                {entries.map((e, i) => {
                  const best = marked && scores[i] === top;
                  return (
                    <td key={e.slug} className={`px-4 py-3 whitespace-nowrap ${best ? "font-semibold" : ""}`}>
                      {row.value(e) ?? <span className="text-kf-muted">–</span>}
                      {best && <span className="ml-2 bg-kf-red/10 px-1.5 py-0.5 text-[10px] font-semibold tracking-[0.08em] text-kf-red-dark uppercase">{row.best}</span>}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
