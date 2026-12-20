import Link from "next/link";
import { countBy, inAssetClass, inGeography, total } from "@/lib/portal/explorer-data";
import { explorerHref, type ExplorerView } from "@/lib/portal/explorer-params";
import type { DisplayCurrency } from "@/lib/portal/money";
import type { Reference } from "@/lib/portal/queries";
import type { ListingCell } from "@/lib/portal/summaries";
import { CurrencyMenu } from "./currency-menu";
import { Dropdown } from "./dropdown";
import { DropdownHeading } from "./dropdown-items";
import { DropdownLink } from "./dropdown-link";
import { RefinePanel } from "./refine-panel";
import { TabStrip } from "./tab-strip";

/**
 * Pinned under the top bar on every opportunities page, so geography, asset class and
 * currency can change without going back to the home page. Counts follow the other choices:
 * region counts respect the asset class, asset-class counts respect the geography.
 */
export function ExplorerBar({
  view,
  reference,
  cells,
  currency,
}: {
  view: ExplorerView;
  reference: Reference;
  cells: ListingCell[];
  currency: DisplayCurrency;
}) {
  const ref = { countries: reference.countries.map((c) => ({ code: c.code, regionId: c.regionId })) };
  const assetCells = cells.filter((c) => inAssetClass(c, view));
  const regionCounts = countBy(assetCells, (c) => c.regionId);
  const countryCounts = countBy(assetCells, (c) => c.countryCode);
  const geoCells = cells.filter((c) => inGeography(c, view));
  const assetCounts = countBy(geoCells, (c) => c.assetClassId);
  const listedCountries = new Set(cells.map((c) => c.countryCode));

  const region = reference.regions.find((r) => r.id === view.regionId);
  const country = reference.countries.find((c) => c.code === view.countryCode);
  const countryChoices = reference.countries.filter((c) => listedCountries.has(c.code) && (!region || c.regionId === region.id));
  const regionLabel = region?.name ?? "All regions";
  const countryLabel = country?.name ?? "All countries";

  const tabs = [
    { key: "overview", label: "Overview", asset: null, count: undefined },
    { key: "all", label: "All assets", asset: "all", count: total(geoCells) },
    ...reference.assetClasses.map((a) => ({ key: a.id, label: a.shortName, asset: a.id, count: assetCounts.get(a.id) ?? 0 })),
  ];

  return (
    <div className="sticky top-16 z-30 border-b border-kf-line bg-white">
      <div className="mx-auto max-w-7xl px-6">
        <RefinePanel summary={`${regionLabel} · ${countryLabel}`}>
          <Dropdown label="Region" value={regionLabel}>
            <DropdownLink
              href={explorerHref(view, { regionId: null, countryCode: null })}
              label="All regions"
              count={total(assetCells)}
              current={!region}
            />
            {reference.regions.map((r) => (
              <DropdownLink
                key={r.id}
                href={explorerHref(view, { regionId: r.id }, ref)}
                label={r.name}
                count={regionCounts.get(r.id) ?? 0}
                current={r.id === region?.id}
              />
            ))}
          </Dropdown>

          <Dropdown label="Country" value={countryLabel}>
            <DropdownLink
              href={explorerHref(view, { countryCode: null })}
              label={region ? `All of ${region.name}` : "All countries"}
              count={region ? (regionCounts.get(region.id) ?? 0) : total(assetCells)}
              current={!country}
            />
            {(region ? [region] : reference.regions).map((r) => {
              const inRegion = countryChoices.filter((c) => c.regionId === r.id);
              if (!inRegion.length) return null;
              return (
                <div key={r.id}>
                  {!region && <DropdownHeading>{r.name}</DropdownHeading>}
                  {inRegion.map((c) => (
                    <DropdownLink
                      key={c.code}
                      href={explorerHref(view, { regionId: c.regionId, countryCode: c.code })}
                      label={c.name}
                      count={countryCounts.get(c.code) ?? 0}
                      current={c.code === country?.code}
                    />
                  ))}
                </div>
              );
            })}
          </Dropdown>

          <div className="md:ml-auto">
            <CurrencyMenu current={currency} />
          </div>
        </RefinePanel>

        <TabStrip label="Asset classes" currentKey={view.asset ?? "overview"}>
          {tabs.map((tab) => {
            const current = tab.asset === view.asset;
            return (
              <Link
                key={tab.key}
                href={explorerHref(view, { asset: tab.asset })}
                aria-current={current ? "page" : undefined}
                className={`flex shrink-0 items-center gap-1.5 border-b-2 pt-1 pb-3 text-sm transition-colors ${
                  current ? "border-kf-red font-medium text-kf-charcoal" : "border-transparent text-kf-muted hover:text-kf-charcoal"
                } ${tab.count === 0 ? "opacity-60" : ""}`}
              >
                {tab.label}
                {tab.count !== undefined && <span className="text-xs text-kf-muted tabular-nums">{tab.count}</span>}
              </Link>
            );
          })}
        </TabStrip>
      </div>
    </div>
  );
}
