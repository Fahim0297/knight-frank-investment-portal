import Link from "next/link";
import { Arrow } from "@/components/portal/arrow";
import { RegionHighlighter } from "@/components/portal/region-highlighter";
import { SourceTag } from "@/components/portal/source-tag";
import { WorldMap, type MapCountryInfo } from "@/components/portal/world-map";
import { buttonClasses } from "@/components/ui/button";
import { Eyebrow } from "@/components/ui/eyebrow";
import { requireUser } from "@/lib/auth/session";
import { countBy } from "@/lib/portal/explorer-data";
import { explorerHref } from "@/lib/portal/explorer-params";
import { DISPLAY_CURRENCY_LABELS, toDisplayCurrency } from "@/lib/portal/money";
import { getCurrencyTable, getListingCells, getReference, getRegionCities } from "@/lib/portal/queries";
import { plural, priceRange, rollup } from "@/lib/portal/summaries";
import { getWorldMapShape } from "@/lib/portal/world-map";

const ALL = { regionId: null, countryCode: null, asset: null };

export default async function HomePage() {
  const [{ user }, reference, cells, cities, table] = await Promise.all([
    requireUser(),
    getReference(),
    getListingCells(),
    getRegionCities(),
    getCurrencyTable(),
  ]);
  const currency = toDisplayCurrency(user.preferredCurrency);
  const firstName = user.name.split(" ")[0];
  const countryCounts = countBy(cells, (c) => c.countryCode);
  const regionNames = new Map(reference.regions.map((r) => [r.id, r.name]));

  const mapCountries = new Map<string, MapCountryInfo>();
  for (const c of reference.countries) {
    const listings = countryCounts.get(c.code);
    if (!listings || !c.numericCode) continue;
    mapCountries.set(c.numericCode, {
      name: c.name,
      regionId: c.regionId,
      regionName: regionNames.get(c.regionId) ?? "",
      listings,
      href: explorerHref(ALL, { regionId: c.regionId, countryCode: c.code }),
    });
  }
  const shape = getWorldMapShape([...mapCountries.keys()]);
  const everything = rollup(cells);

  return (
    <main className="flex-1 bg-kf-stone">
      <section className="mx-auto max-w-7xl px-6 pt-14 pb-8">
        <Eyebrow className="text-kf-muted">Welcome, {firstName}</Eyebrow>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-6">
          <div>
            <h1 className="font-serif text-4xl md:text-5xl">Where would you like to invest?</h1>
            <p className="mt-4 max-w-2xl text-lg text-kf-muted">
              {plural(everything.listings, "commercial opportunity", "commercial opportunities")} across{" "}
              {plural(mapCountries.size, "country", "countries")}. Choose a region, or a country on the map.
            </p>
          </div>
          <Link href={explorerHref(ALL, { asset: "all" })} className={buttonClasses("outline", "md", "group")}>
            Browse all opportunities
            <Arrow className="h-4 w-4" />
          </Link>
        </div>
      </section>

      <RegionHighlighter className="mx-auto max-w-7xl px-6 pb-16">
        <div className="hidden border border-kf-line bg-white p-4 sm:block md:p-6">
          <WorldMap shape={shape} countries={mapCountries} />
          <p className="mt-3 flex items-center gap-2 text-xs text-kf-muted">
            <span aria-hidden className="inline-block h-2.5 w-2.5 bg-kf-charcoal-soft" />
            Countries with current opportunities. Prices shown in {DISPLAY_CURRENCY_LABELS[currency].toLowerCase()}
            {currency === "LOCAL" ? "" : ` (${currency})`}; you can change this in your account settings.
          </p>
        </div>

        <h2 className="sr-only">Regions</h2>
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {reference.regions.map((region) => {
            const inRegion = cells.filter((c) => c.regionId === region.id);
            const summary = rollup(inRegion);
            const countries = new Set(inRegion.map((c) => c.countryCode)).size;
            const range = priceRange(summary, currency, table);
            return (
              <li key={region.id}>
                <Link
                  href={explorerHref(ALL, { regionId: region.id })}
                  data-region={region.id}
                  className="group flex h-full flex-col border border-kf-line bg-white p-6 transition-colors hover:border-kf-charcoal data-active:border-kf-red"
                >
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-serif text-2xl">{region.name}</h3>
                    <SourceTag sample={summary.allSample} className="mt-1.5" />
                  </div>
                  <p className="mt-1 text-sm text-kf-muted">
                    {plural(summary.listings, "opportunity", "opportunities")} · {plural(countries, "country", "countries")}
                  </p>
                  <p className="mt-4 text-sm leading-relaxed">{(cities.get(region.id) ?? []).slice(0, 4).join(" · ")}</p>
                  <div className="mt-auto flex items-end justify-between gap-4 pt-6">
                    {range && (
                      <div>
                        <p className="text-[10px] font-medium tracking-[0.14em] text-kf-muted uppercase">Asking prices</p>
                        <p className="mt-0.5 font-medium">{range}</p>
                      </div>
                    )}
                    <Arrow className="ml-auto text-kf-red" />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      </RegionHighlighter>

      <section className="border-t border-kf-line bg-white">
        <div className="mx-auto max-w-7xl px-6 py-14">
          <Eyebrow className="text-kf-muted">Worldwide</Eyebrow>
          <h2 className="mt-3 font-serif text-3xl">Or start from an asset class</h2>
          <ul className="mt-8 grid gap-px border border-kf-line bg-kf-line sm:grid-cols-2 lg:grid-cols-3">
            {reference.assetClasses.map((asset) => {
              const summary = rollup(cells.filter((c) => c.assetClassId === asset.id));
              return (
                <li key={asset.id} className="bg-white">
                  <Link
                    href={explorerHref(ALL, { asset: asset.id })}
                    className="group flex h-full items-start justify-between gap-6 p-6 transition-colors hover:bg-kf-stone"
                  >
                    <div>
                      <h3 className="font-serif text-xl">{asset.name}</h3>
                      <p className="mt-1 text-sm text-kf-muted">{asset.description}</p>
                      <p className="mt-4 text-sm">
                        {plural(summary.listings, "opportunity", "opportunities")}
                        {summary.listings > 0 && <span className="text-kf-muted"> · {priceRange(summary, currency, table)}</span>}
                      </p>
                    </div>
                    <Arrow className="mt-1 text-kf-red" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </section>
    </main>
  );
}
