import Image from "next/image";
import Link from "next/link";
import { formatYield, tenureLabel } from "@/lib/portal/format";
import { type CurrencyTable, type DisplayCurrency, showMoney } from "@/lib/portal/money";
import type { ListingSummary } from "@/lib/portal/queries";
import { propertyImageUrl } from "@/lib/property-images";
import { Eyebrow } from "@/components/ui/eyebrow";
import { Arrow } from "./arrow";
import { SourceTag } from "./source-tag";

/** Home page row of the latest photographed opportunities. */
export function NewToMarket({
  listings,
  assetNames,
  browseHref,
  currency,
  table,
}: {
  listings: ListingSummary[];
  assetNames: Map<string, string>;
  browseHref: string;
  currency: DisplayCurrency;
  table: CurrencyTable;
}) {
  if (listings.length === 0) return null;
  return (
    <section aria-labelledby="new-to-market" className="mx-auto max-w-7xl px-6 pb-16">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Eyebrow className="text-kf-muted">Just listed</Eyebrow>
          <h2 id="new-to-market" className="mt-3 font-serif text-3xl">
            New to market
          </h2>
        </div>
        <Link href={browseHref} className="group flex items-center gap-2 text-sm font-semibold text-kf-red">
          <span className="group-hover:underline">Browse all opportunities</span>
          <Arrow />
        </Link>
      </div>

      <ul className="mt-8 grid gap-5 md:grid-cols-3">
        {listings.map((l) => {
          const price = showMoney(l.askingPrice, l.currencyCode, currency, table) ?? "Price on application";
          const yieldText = formatYield(l.netInitialYieldPct);
          return (
            <li key={l.referenceCode}>
              <Link href={`/opportunities/${l.slug}`} className="group relative block overflow-hidden bg-kf-charcoal">
                <div className="relative aspect-[4/3] lg:aspect-square">
                  {l.coverImageFile && (
                    <Image
                      src={propertyImageUrl(l.coverImageFile)}
                      alt={l.coverImageAlt ?? l.name}
                      fill
                      unoptimized
                      sizes="(min-width: 768px) 33vw, 100vw"
                      className="object-cover transition-transform duration-700 group-hover:scale-[1.04] motion-reduce:transition-none"
                    />
                  )}
                  {/* Keeps the white text readable on any photo */}
                  <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 via-45% to-transparent" />
                  <div className="absolute top-4 left-4 flex gap-2">
                    <span className="bg-kf-red px-2 py-1 text-[10px] font-semibold tracking-[0.14em] text-white uppercase">New</span>
                    <span className="bg-white/95 px-2 py-1 text-[10px] font-medium tracking-[0.12em] text-kf-charcoal uppercase">
                      {assetNames.get(l.assetClassId) ?? l.assetClass}
                    </span>
                  </div>
                  {l.isSampleData && <SourceTag sample className="absolute top-4 right-4 bg-white/95" />}
                  <div className="absolute inset-x-0 bottom-0 p-6 text-white">
                    <p className="text-xs tracking-[0.12em] text-white/80 uppercase">
                      {l.city} · {l.country}
                    </p>
                    <h3 className="mt-1.5 font-serif text-2xl leading-snug group-hover:underline group-hover:decoration-1 group-hover:underline-offset-4">
                      {l.name}
                    </h3>
                    <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                      <span className="font-semibold">{price}</span>
                      {yieldText && <span>{yieldText} NIY</span>}
                      {l.tenure && <span className="text-white/80">{tenureLabel(l.tenure)}</span>}
                    </p>
                  </div>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
