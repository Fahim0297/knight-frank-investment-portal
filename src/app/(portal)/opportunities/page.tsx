import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Arrow } from "@/components/portal/arrow";
import { Breadcrumbs, type Crumb } from "@/components/portal/breadcrumbs";
import { ExplorerBar } from "@/components/portal/explorer-bar";
import { SourceTag } from "@/components/portal/source-tag";
import { requireUser } from "@/lib/auth/session";
import { countBy, inGeography } from "@/lib/portal/explorer-data";
import { explorerHref, parseExplorerParams, type ExplorerView } from "@/lib/portal/explorer-params";
import { DISPLAY_CURRENCY_LABELS, type DisplayCurrency, showMoney, toDisplayCurrency, type CurrencyTable } from "@/lib/portal/money";
import {
  explorerReference,
  getCurrencyTable,
  getListingCells,
  getListings,
  getReference,
  type Reference,
} from "@/lib/portal/queries";
import { type ListingCell, plural, priceRange, rollup } from "@/lib/portal/summaries";

type SearchParams = Awaited<PageProps<"/opportunities">["searchParams"]>;

async function resolveView(searchParams: PageProps<"/opportunities">["searchParams"]) {
  const reference = await getReference();
  const view = parseExplorerParams(await searchParams, explorerReference(reference));
  return { reference, view };
}

function describe(view: ExplorerView, reference: Reference) {
  const region = reference.regions.find((r) => r.id === view.regionId) ?? null;
  const country = reference.countries.find((c) => c.code === view.countryCode) ?? null;
  const asset = reference.assetClasses.find((a) => a.id === view.asset) ?? null;
  const place = country?.name ?? region?.name ?? "All regions";
  return { region, country, asset, place };
}

export async function generateMetadata({ searchParams }: PageProps<"/opportunities">): Promise<Metadata> {
  const { reference, view } = await resolveView(searchParams);
  const { asset, place } = describe(view, reference);
  const what = view.asset === null ? "Opportunities" : (asset?.shortName ?? "All assets");
  return { title: `${what} · ${place}` };
}

export default async function OpportunitiesPage({ searchParams }: PageProps<"/opportunities">) {
  const params = await searchParams;
  const [{ user }, { reference, view }, cells, table] = await Promise.all([
    requireUser(),
    resolveView(Promise.resolve(params)),
    getListingCells(),
    getCurrencyTable(),
  ]);

  // Unknown or inconsistent values are dropped by moving to the address of what is shown
  const canonical = explorerHref(view, {});
  if (canonical !== currentAddress(params)) redirect(canonical);

  const currency = toDisplayCurrency(user.preferredCurrency);
  return (
    <main className="flex-1 bg-kf-stone">
      <ExplorerBar view={view} reference={reference} cells={cells} currency={currency} />
      {view.asset === null ? (
        <Overview view={view} reference={reference} cells={cells} currency={currency} table={table} />
      ) : (
        <Listings view={view} reference={reference} currency={currency} table={table} />
      )}
    </main>
  );
}

function currentAddress(params: SearchParams) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    for (const v of Array.isArray(value) ? value : value === undefined ? [] : [value]) query.append(key, v);
  }
  const qs = query.toString();
  return qs ? `/opportunities?${qs}` : "/opportunities";
}

function trailFor(view: ExplorerView, reference: Reference, current: string | null): Crumb[] {
  const { region, country } = describe(view, reference);
  const trail: Crumb[] = [{ label: "All regions", href: explorerHref(view, { regionId: null, countryCode: null, asset: null }) }];
  if (region) trail.push({ label: region.name, href: explorerHref(view, { countryCode: null, asset: null }) });
  if (country) trail.push({ label: country.name, href: explorerHref(view, { asset: null }) });
  if (current) trail.push({ label: current });
  return trail;
}

/** Region or country page: pick a country or an asset class. */
function Overview({
  view,
  reference,
  cells,
  currency,
  table,
}: {
  view: ExplorerView;
  reference: Reference;
  cells: ListingCell[];
  currency: DisplayCurrency;
  table: CurrencyTable;
}) {
  const { region, country, place } = describe(view, reference);
  const here = cells.filter((c) => inGeography(c, view));
  const summary = rollup(here);
  const range = priceRange(summary, currency, table);
  const countries = new Set(here.map((c) => c.countryCode)).size;

  // Chips: countries within a region, or regions when looking at the whole world
  const chips = region
    ? (() => {
        const counts = countBy(
          cells.filter((c) => c.regionId === region.id),
          (c) => c.countryCode,
        );
        return [
          { key: "all", label: `All of ${region.name}`, count: rollup(cells.filter((c) => c.regionId === region.id)).listings, href: explorerHref(view, { countryCode: null }), current: !country },
          ...reference.countries
            .filter((c) => counts.has(c.code) && c.regionId === region.id)
            .map((c) => ({ key: c.code, label: c.name, count: counts.get(c.code)!, href: explorerHref(view, { countryCode: c.code }), current: c.code === country?.code })),
        ];
      })()
    : (() => {
        const counts = countBy(cells, (c) => c.regionId);
        return reference.regions.map((r) => ({ key: r.id, label: r.name, count: counts.get(r.id) ?? 0, href: explorerHref(view, { regionId: r.id }), current: false }));
      })();

  const tiles = reference.assetClasses.map((a) => {
    const s = rollup(here.filter((c) => c.assetClassId === a.id));
    return { id: a.id, name: a.name, description: a.description, summary: s };
  });

  return (
    <section className="mx-auto max-w-7xl px-6 py-10">
      <Breadcrumbs trail={trailFor(view, reference, null)} />
      <div className="mt-6">
        <div>
          <div className="flex flex-wrap items-center gap-4">
            <h1 className="font-serif text-4xl md:text-5xl">{place}</h1>
            {(region || country) && <SourceTag sample={summary.allSample} />}
          </div>
          {!country && region?.summary && <p className="mt-3 max-w-2xl text-lg text-kf-muted">{region.summary}</p>}
          <p className="mt-3 text-sm">
            {plural(summary.listings, "opportunity", "opportunities")}
            {!country && <> · {plural(countries, "country", "countries")}</>}
            {range && <span className="text-kf-muted"> · asking prices {range}</span>}
          </p>
        </div>
      </div>

      <nav aria-label={region ? "Countries" : "Regions"} className="mt-8">
        <ul className="flex flex-wrap gap-2">
          {chips.map((chip) => (
            <li key={chip.key}>
              <Link
                href={chip.href}
                aria-current={chip.current ? "page" : undefined}
                className={`flex items-center gap-2 border px-3 py-1.5 text-sm transition-colors ${
                  chip.current ? "border-kf-charcoal bg-kf-charcoal text-white" : "border-kf-line bg-white hover:border-kf-charcoal"
                }`}
              >
                {chip.label}
                <span className={`text-xs tabular-nums ${chip.current ? "text-white/70" : "text-kf-muted"}`}>{chip.count}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <h2 className="mt-12 font-serif text-2xl">Choose an asset class</h2>
      <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <li className="sm:col-span-2">
          <Link
            href={explorerHref(view, { asset: "all" })}
            className="group flex h-full flex-col justify-between gap-6 bg-kf-charcoal p-6 text-white transition-colors hover:bg-kf-charcoal-soft"
          >
            <div>
              <h3 className="font-serif text-2xl">All asset classes</h3>
              <p className="mt-1 text-sm text-white/70">Every opportunity here, whatever the asset class</p>
            </div>
            <div className="flex items-end justify-between gap-4">
              <p className="text-sm">
                {plural(summary.listings, "opportunity", "opportunities")}
                {range && <span className="text-white/70"> · {range}</span>}
              </p>
              <Arrow />
            </div>
          </Link>
        </li>
        {tiles.map((tile) => (
          <li key={tile.id}>
            {tile.summary.listings > 0 ? (
              <Link
                href={explorerHref(view, { asset: tile.id })}
                className="group flex h-full flex-col justify-between gap-6 border border-kf-line bg-white p-6 transition-colors hover:border-kf-charcoal"
              >
                <div>
                  <h3 className="font-serif text-xl">{tile.name}</h3>
                  <p className="mt-1 text-sm text-kf-muted">{tile.description}</p>
                </div>
                <div className="flex items-end justify-between gap-4">
                  <div className="text-sm">
                    <p>{plural(tile.summary.listings, "opportunity", "opportunities")}</p>
                    <p className="text-kf-muted">{priceRange(tile.summary, currency, table)}</p>
                  </div>
                  <Arrow className="text-kf-red" />
                </div>
              </Link>
            ) : (
              <div className="flex h-full flex-col justify-between gap-6 border border-dashed border-kf-line p-6 text-kf-muted">
                <div>
                  <h3 className="font-serif text-xl">{tile.name}</h3>
                  <p className="mt-1 text-sm">{tile.description}</p>
                </div>
                <p className="text-sm">No current opportunities</p>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Simple list until the listing cards and filters are built. */
async function Listings({
  view,
  reference,
  currency,
  table,
}: {
  view: ExplorerView;
  reference: Reference;
  currency: DisplayCurrency;
  table: CurrencyTable;
}) {
  const { asset, place } = describe(view, reference);
  const listings = await getListings(view);
  const title = asset?.name ?? "All asset classes";

  return (
    <section className="mx-auto max-w-7xl px-6 py-10">
      <Breadcrumbs trail={trailFor(view, reference, asset?.shortName ?? "All assets")} />
      <p className="mt-6 text-xs font-medium tracking-[0.18em] text-kf-muted uppercase">{place}</p>
      <h1 className="mt-2 font-serif text-4xl">{title}</h1>
      <p className="mt-3 text-sm text-kf-muted">
        {plural(listings.length, "opportunity", "opportunities")} · prices in {DISPLAY_CURRENCY_LABELS[currency].toLowerCase()}
      </p>

      {listings.length === 0 ? (
        <div className="mt-8 border border-kf-line bg-white p-10 text-center">
          <p className="font-serif text-2xl">
            {asset ? `Nothing listed under ${asset.shortName} in ${place} right now` : `Nothing listed in ${place} right now`}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-6 text-sm">
            {asset && (
              <Link href={explorerHref(view, { asset: "all" })} className="text-kf-red hover:underline">
                See every asset class in {place}
              </Link>
            )}
            {(view.regionId || view.countryCode) && (
              <Link href={explorerHref(view, { regionId: null, countryCode: null })} className="text-kf-red hover:underline">
                See {asset ? asset.shortName.toLowerCase() : "opportunities"} in all regions
              </Link>
            )}
          </div>
        </div>
      ) : (
        <div className="mt-8 overflow-x-auto border border-kf-line bg-white">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-kf-line text-[11px] tracking-[0.12em] text-kf-muted uppercase">
              <tr>
                <th scope="col" className="px-5 py-3 font-medium">Property</th>
                <th scope="col" className="px-5 py-3 font-medium">Location</th>
                {!asset && <th scope="col" className="px-5 py-3 font-medium">Asset class</th>}
                <th scope="col" className="px-5 py-3 text-right font-medium">Asking price</th>
                <th scope="col" className="px-5 py-3 text-right font-medium">Net initial yield</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-kf-line">
              {listings.map((l) => (
                <tr key={l.referenceCode}>
                  <td className="px-5 py-4">
                    <p className="font-medium">{l.name}</p>
                    <p className="mt-0.5 flex items-center gap-2 text-xs text-kf-muted">
                      {l.propertyType}
                      {l.isSampleData && <SourceTag sample />}
                    </p>
                  </td>
                  <td className="px-5 py-4">
                    {l.city}, {l.country}
                  </td>
                  {!asset && <td className="px-5 py-4">{l.assetClass}</td>}
                  <td className="px-5 py-4 text-right tabular-nums">
                    {showMoney(l.askingPrice, l.currencyCode, currency, table) ?? <span className="text-kf-muted">On application</span>}
                  </td>
                  <td className="px-5 py-4 text-right tabular-nums">
                    {l.netInitialYieldPct != null ? `${l.netInitialYieldPct.toFixed(2)}%` : <span className="text-kf-muted">–</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
