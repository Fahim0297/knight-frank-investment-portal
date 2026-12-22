import Link from "next/link";
import { ClosestMatchesButton, RefineWithAssistant } from "@/components/assistant/assistant-prompts";
import { Dropdown } from "@/components/portal/dropdown";
import { DropdownLink } from "@/components/portal/dropdown-link";
import { FilterPanel, type FilterChoices, type Option } from "@/components/portal/filter-panel";
import { ListingCard } from "@/components/portal/listing-card";
import { explorerHref, type ExplorerView } from "@/lib/portal/explorer-params";
import { refinePrompts } from "@/lib/assistant/describe";
import { formatSizeIn, SQ_M_PER_SQ_FT, usesSquareFeet } from "@/lib/portal/format";
import {
  hasActiveFilters,
  type ListingFilters,
  NO_FILTERS,
  PAGE_SIZE,
  SORT_LABELS,
  SORTS,
  TENURE_LABELS,
  type Tenure,
} from "@/lib/portal/listing-filters";
import { convert, type CurrencyTable, type DisplayCurrency, formatMoney } from "@/lib/portal/money";
import { getFilterChoices, getListingPage, type Reference } from "@/lib/portal/queries";
import { plural } from "@/lib/portal/summaries";

const PRICE_STEPS = [1, 2.5, 5, 10, 25, 50, 100, 250, 500, 1000, 2500].map((m) => m * 1e6);
const INCOME_STEPS = [0.1, 0.25, 0.5, 1, 2.5, 5, 10, 25].map((m) => m * 1e6);
const YIELD_STEPS = [3, 4, 5, 6, 7, 8, 9, 10];
const SIZE_STEPS_SQ_FT = [5_000, 10_000, 25_000, 50_000, 100_000, 250_000, 500_000, 1_000_000];
const SIZE_STEPS_SQ_M = [500, 1_000, 2_500, 5_000, 10_000, 25_000, 50_000, 100_000];

/** Listing page body: filters on the left, results on the right. */
export async function ListingResults({
  view,
  reference,
  currency,
  table,
  shortlisted,
}: {
  view: ExplorerView;
  reference: Reference;
  currency: DisplayCurrency;
  table: CurrencyTable;
  /** Slugs on the investor's shortlist */
  shortlisted: Set<string>;
}) {
  const f = view.filters ?? NO_FILTERS;
  const [{ items, total, page, pageCount }, choices] = await Promise.all([getListingPage(view), getFilterChoices(view)]);

  // Price and income are chosen in the display currency (GBP for "local") and stored in GBP
  const shownIn = currency === "LOCAL" ? "GBP" : currency;
  const money = (gbp: number) => formatMoney(convert(gbp, "GBP", shownIn, table), shownIn, table);
  const moneyOptions = (steps: number[]): Option[] =>
    steps.map((amount) => ({ value: Math.round(convert(amount, shownIn, "GBP", table)), label: formatMoney(amount, shownIn, table) }));
  const withCurrent = (options: Option[], values: (number | null)[], label: (v: number) => string) => {
    const extra = values.filter((v): v is number => v !== null && !options.some((o) => o.value === v));
    return [...options, ...extra.map((v) => ({ value: v, label: label(v) }))].sort((a, b) => a.value - b.value);
  };

  const filterChoices: FilterChoices = {
    cities: choices.cities,
    tenures: (Object.keys(TENURE_LABELS) as Tenure[])
      .filter((t) => choices.tenures.has(t) || f.tenure.includes(t))
      .map((t) => ({ tenure: t, listings: choices.tenures.get(t) ?? 0 })),
    priceOptions: withCurrent(moneyOptions(PRICE_STEPS), [f.priceMin, f.priceMax], (v) => `≈ ${money(v)}`),
    incomeOptions: withCurrent(moneyOptions(INCOME_STEPS), [f.incomeMin], (v) => `≈ ${money(v)}`),
    yieldOptions: withCurrent(
      YIELD_STEPS.map((y) => ({ value: y, label: `${y}%` })),
      [f.yieldMin, f.yieldMax],
      (v) => `${v}%`,
    ),
    sizeOptions: withCurrent(
      usesSquareFeet(view.regionId)
        ? SIZE_STEPS_SQ_FT.map((s) => ({ value: s, label: formatSizeIn(s, view.regionId) }))
        : SIZE_STEPS_SQ_M.map((m) => ({ value: Math.round(m / SQ_M_PER_SQ_FT), label: `${m.toLocaleString("en-GB")} sq m` })),
      [f.sizeMin, f.sizeMax],
      (v) => `≈ ${formatSizeIn(v, view.regionId)}`,
    ),
    sizeUnit: usesSquareFeet(view.regionId) ? "sq ft" : "sq m",
    currencyLabel: shownIn,
  };

  const assetNames = new Map(reference.assetClasses.map((a) => [a.id, a.shortName]));
  const withFilters = (change: Partial<ListingFilters>) => explorerHref(view, { filters: { ...f, page: 1, ...change } });
  const chips = activeChips(f, money, (sqFt) => formatSizeIn(sqFt, view.regionId)).map((chip) => ({ label: chip.label, href: withFilters(chip.clear) }));
  const firstShown = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;

  return (
    <div className="mt-8 grid gap-8 lg:grid-cols-[260px_minmax(0,1fr)]">
      <aside className="lg:self-start">
        <FilterPanel key={explorerHref(view, {})} view={view} choices={filterChoices} />
      </aside>

      <div className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="text-sm" aria-live="polite">
            <span className="font-semibold">{plural(total, "opportunity", "opportunities")}</span>
            {pageCount > 1 && (
              <span className="text-kf-muted">
                {" "}
                · showing {firstShown}–{firstShown + items.length - 1}
              </span>
            )}
          </p>
          <Dropdown label="Sort by" value={SORT_LABELS[f.sort]} align="right">
            {SORTS.map((s) => (
              <DropdownLink key={s} href={withFilters({ sort: s })} label={SORT_LABELS[s]} current={s === f.sort} />
            ))}
          </Dropdown>
        </div>

        {chips.length > 0 && (
          <ul className="mt-4 flex flex-wrap items-center gap-2" aria-label="Active filters">
            {chips.map((chip) => (
              <li key={chip.label}>
                <Link
                  href={chip.href}
                  scroll={false}
                  aria-label={`Remove filter: ${chip.label}`}
                  className="flex items-center gap-2 border border-kf-charcoal bg-white px-3 py-1 text-sm transition-colors hover:bg-kf-stone"
                >
                  {chip.label}
                  <span aria-hidden className="text-kf-muted">
                    ×
                  </span>
                </Link>
              </li>
            ))}
            <li>
              <Link href={withFilters({ ...NO_FILTERS, sort: f.sort })} scroll={false} className="px-2 text-sm text-kf-red hover:underline">
                Clear all
              </Link>
            </li>
          </ul>
        )}

        {items.length > 0 && <RefineWithAssistant prompts={refinePrompts(f, total)} />}

        {items.length === 0 ? (
          <div className="mt-6 border border-kf-line bg-white p-10 text-center">
            <p className="font-serif text-2xl">No opportunities match {hasActiveFilters(f) ? "these filters" : "this view"}</p>
            {hasActiveFilters(f) && (
              <div className="mt-6">
                <ClosestMatchesButton />
              </div>
            )}
            <div className="mt-6 flex flex-wrap justify-center gap-6 text-sm">
              {hasActiveFilters(f) && (
                <Link href={withFilters({ ...NO_FILTERS, sort: f.sort })} className="text-kf-red hover:underline">
                  Clear the filters
                </Link>
              )}
              {view.asset !== "all" && (
                <Link href={explorerHref(view, { asset: "all" })} className="text-kf-red hover:underline">
                  Try every asset class
                </Link>
              )}
              {(view.regionId || view.countryCode) && (
                <Link href={explorerHref(view, { regionId: null, countryCode: null })} className="text-kf-red hover:underline">
                  Try all regions
                </Link>
              )}
            </div>
          </div>
        ) : (
          <ul className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((listing) => (
              <li key={listing.referenceCode}>
                <ListingCard
                  listing={listing}
                  shortlisted={shortlisted.has(listing.slug)}
                  assetShortName={assetNames.get(listing.assetClassId) ?? listing.assetClass}
                  currency={currency}
                  table={table}
                />
              </li>
            ))}
          </ul>
        )}

        {pageCount > 1 && (
          <nav aria-label="Pages" className="mt-10 flex items-center justify-center gap-1 text-sm">
            {page > 1 && <PageLink href={withFilters({ page: page - 1 })} label="Previous" />}
            {Array.from({ length: pageCount }, (_, i) => i + 1).map((n) => (
              <PageLink key={n} href={withFilters({ page: n })} label={String(n)} current={n === page} />
            ))}
            {page < pageCount && <PageLink href={withFilters({ page: page + 1 })} label="Next" />}
          </nav>
        )}
      </div>
    </div>
  );
}

function PageLink({ href, label, current = false }: { href: string; label: string; current?: boolean }) {
  return (
    <Link
      href={href}
      aria-current={current ? "page" : undefined}
      className={`min-w-10 border px-3 py-2 text-center transition-colors ${
        current ? "border-kf-charcoal bg-kf-charcoal text-white" : "border-kf-line bg-white hover:border-kf-charcoal"
      }`}
    >
      {label}
    </Link>
  );
}

/** One removable chip per active filter, with the change that removes it. */
function activeChips(
  f: ListingFilters,
  money: (gbp: number) => string,
  size: (sqFt: number) => string,
): { label: string; clear: Partial<ListingFilters> }[] {
  const chips: { label: string; clear: Partial<ListingFilters> }[] = [];
  const range = (min: number | null, max: number | null, show: (v: number) => string) =>
    min !== null && max !== null ? `${show(min)} – ${show(max)}` : min !== null ? `from ${show(min)}` : `up to ${show(max!)}`;

  if (f.q) chips.push({ label: `“${f.q}”`, clear: { q: null } });
  for (const city of f.cities) chips.push({ label: city, clear: { cities: f.cities.filter((c) => c !== city) } });
  if (f.priceMin !== null || f.priceMax !== null)
    chips.push({ label: `Price ${range(f.priceMin, f.priceMax, money)}`, clear: { priceMin: null, priceMax: null } });
  if (f.yieldMin !== null || f.yieldMax !== null)
    chips.push({ label: `Yield ${range(f.yieldMin, f.yieldMax, (v) => `${v}%`)}`, clear: { yieldMin: null, yieldMax: null } });
  if (f.incomeMin !== null) chips.push({ label: `Income from ${money(f.incomeMin)}`, clear: { incomeMin: null } });
  if (f.sizeMin !== null || f.sizeMax !== null)
    chips.push({ label: `Size ${range(f.sizeMin, f.sizeMax, size)}`, clear: { sizeMin: null, sizeMax: null } });
  for (const t of f.tenure) chips.push({ label: TENURE_LABELS[t], clear: { tenure: f.tenure.filter((x) => x !== t) } });
  return chips;
}
