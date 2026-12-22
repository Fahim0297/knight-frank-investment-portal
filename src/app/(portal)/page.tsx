import Link from "next/link";
import { Arrow } from "@/components/portal/arrow";
import { AskBox } from "@/components/assistant/ask-box";
import { NewToMarket } from "@/components/portal/new-to-market";
import { RegionExplorer, type RegionCard } from "@/components/portal/region-explorer";
import { Eyebrow } from "@/components/ui/eyebrow";
import { requireUser } from "@/lib/auth/session";
import { explorerHref } from "@/lib/portal/explorer-params";
import { DISPLAY_CURRENCY_LABELS, toDisplayCurrency } from "@/lib/portal/money";
import { getCurrencyTable, getListingCells, getNewToMarket, getReference, getRegionCities } from "@/lib/portal/queries";
import { plural, priceRange, rollup } from "@/lib/portal/summaries";

const ALL = { regionId: null, countryCode: null, asset: null };

export default async function HomePage() {
  const [{ user }, reference, cells, cities, table, newListings] = await Promise.all([
    requireUser(),
    getReference(),
    getListingCells(),
    getRegionCities(),
    getCurrencyTable(),
    getNewToMarket(),
  ]);
  const currency = toDisplayCurrency(user.preferredCurrency);
  const firstName = user.name.split(" ")[0];
  const everything = rollup(cells);
  const listedCountries = new Set(cells.map((c) => c.countryCode));
  const browseHref = explorerHref(ALL, { asset: "all" });

  const regionCards: RegionCard[] = reference.regions.map((region) => {
    const inRegion = cells.filter((c) => c.regionId === region.id);
    const summary = rollup(inRegion);
    const countryCodes = new Set(inRegion.map((c) => c.countryCode));
    return {
      id: region.id,
      name: region.name,
      href: explorerHref(ALL, { regionId: region.id }),
      listings: summary.listings,
      countries: countryCodes.size,
      countryIds: reference.countries.flatMap((c) => (countryCodes.has(c.code) && c.numericCode ? [c.numericCode] : [])),
      description: region.summary ?? "",
      cities: cities.get(region.id) ?? [],
      priceRange: priceRange(summary, currency, table),
      sample: summary.allSample,
    };
  });

  return (
    <main className="flex-1 bg-kf-stone">
      <section className="mx-auto max-w-7xl px-6 pt-14 pb-8">
        <Eyebrow className="text-kf-muted">Welcome, {firstName}</Eyebrow>
        <h1 className="mt-3 max-w-4xl font-serif text-4xl md:text-5xl">Find your next trusted investment, anywhere in the world</h1>
        <p className="mt-4 max-w-4xl text-lg text-kf-muted">
          Explore {plural(everything.listings, "commercial opportunity", "commercial opportunities")} across{" "}
          {plural(listedCountries.size, "country", "countries")}
          <span className="hidden lg:inline">, from London offices to Gulf logistics</span>.
          <span className="block">Choose a region below, or ask our AI Assistant what you are looking for.</span>
        </p>
        <div className="mt-8">
          <AskBox browseHref={browseHref} />
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-6 pb-16">
        <h2 className="sr-only">Regions</h2>
        <RegionExplorer regions={regionCards} />
        <p className="mt-6 text-xs text-kf-muted lg:text-right">
          Prices shown in {DISPLAY_CURRENCY_LABELS[currency].toLowerCase()}
          {currency === "LOCAL" ? "" : ` (${currency})`}. You can change this in your account settings.
        </p>
      </section>

      <NewToMarket
        listings={newListings}
        assetNames={new Map(reference.assetClasses.map((a) => [a.id, a.shortName]))}
        browseHref={browseHref}
        currency={currency}
        table={table}
      />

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
