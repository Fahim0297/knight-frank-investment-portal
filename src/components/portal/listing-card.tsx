import Image from "next/image";
import Link from "next/link";
import { formatSize, formatYield, priceLabel, tenureLabel } from "@/lib/portal/format";
import { type CurrencyTable, type DisplayCurrency, showMoney } from "@/lib/portal/money";
import type { ListingSummary } from "@/lib/portal/queries";
import { propertyImageUrl } from "@/lib/property-images";
import { AssetIllustration } from "./asset-illustration";
import { SourceTag } from "./source-tag";

/** The figures the brief asks for on every listing card, in the investor's currency. */
export function ListingCard({
  listing,
  assetShortName,
  currency,
  table,
}: {
  listing: ListingSummary;
  assetShortName: string;
  currency: DisplayCurrency;
  table: CurrencyTable;
}) {
  const price = showMoney(listing.askingPrice, listing.currencyCode, currency, table);
  const facts = [
    { label: priceLabel(listing.priceBasis), value: price ?? "On application", strong: true },
    { label: "Net initial yield", value: formatYield(listing.netInitialYieldPct) },
    { label: "Net income", value: showMoney(listing.annualIncome, listing.currencyCode, currency, table) },
    { label: "Size (GLA/NLA)", value: formatSize(listing.sizeSqFt, listing.sizeSqM, listing.regionId) },
    { label: "Tenure", value: tenureLabel(listing.tenure) },
    { label: "Type", value: listing.propertyType },
  ];

  return (
    <Link
      href={`/opportunities/${listing.slug}`}
      className="group flex h-full flex-col border border-kf-line bg-white transition-colors hover:border-kf-charcoal focus-visible:border-kf-charcoal"
    >
      <article className="contents">
        <div className="relative aspect-[16/10] overflow-hidden bg-kf-stone">
          {listing.coverImageFile ? (
            <Image
              src={propertyImageUrl(listing.coverImageFile)}
              alt={listing.coverImageAlt ?? listing.name}
              fill
              unoptimized
              sizes="(min-width: 1280px) 30vw, (min-width: 640px) 45vw, 100vw"
              className="object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none"
            />
          ) : (
            <AssetIllustration assetClassId={listing.assetClassId} />
          )}
          <span className="absolute top-3 left-3 bg-white/95 px-2 py-1 text-[10px] font-medium tracking-[0.12em] text-kf-charcoal uppercase">
            {assetShortName}
          </span>
          {listing.isSampleData && <SourceTag sample className="absolute top-3 right-3 bg-white/95" />}
        </div>

        <div className="flex flex-1 flex-col p-5">
          <p className="text-xs tracking-[0.12em] text-kf-muted uppercase">
            {listing.city} · {listing.country}
          </p>
          <h3 className="mt-1.5 font-serif text-xl leading-snug group-hover:underline group-hover:decoration-1 group-hover:underline-offset-4">
            {listing.name}
          </h3>
          {listing.summary && <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-kf-muted">{listing.summary}</p>}

          <div className="mt-auto pt-5">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-t border-kf-line pt-4 text-sm">
              {facts.map((fact) => (
                <div key={fact.label} className="min-w-0">
                  <dt className="text-[11px] tracking-[0.06em] text-kf-muted uppercase">{fact.label}</dt>
                  <dd className={`mt-0.5 truncate ${fact.strong ? "text-base font-semibold" : ""}`}>
                    {fact.value ?? <span className="text-kf-muted">–</span>}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </article>
    </Link>
  );
}
