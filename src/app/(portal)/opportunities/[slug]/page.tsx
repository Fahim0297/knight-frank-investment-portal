import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { AskForSimilar } from "@/components/assistant/assistant-prompts";
import { AssetIllustration } from "@/components/portal/asset-illustration";
import { ShortlistButton } from "@/components/portal/shortlist-button";
import { BackToResults } from "@/components/portal/back-to-results";
import { Breadcrumbs } from "@/components/portal/breadcrumbs";
import { ListingCard } from "@/components/portal/listing-card";
import { LocationGlobe } from "@/components/portal/location-globe";
import { SourceTag } from "@/components/portal/source-tag";
import { similarQuestion } from "@/lib/assistant/describe";
import { requireUser } from "@/lib/auth/session";
import { explorerHref } from "@/lib/portal/explorer-params";
import { formatSqFt, formatYield, incomeLabel, occupancyLabel, priceLabel, SQ_M_PER_SQ_FT, tenureLabel, usesSquareFeet } from "@/lib/portal/format";
import { type CurrencyTable, type DisplayCurrency, formatMoney, showMoney, toDisplayCurrency } from "@/lib/portal/money";
import { getInvestorState, getPropertyDetail, getSimilarListings, type PropertyDetail } from "@/lib/portal/property-detail";
import { getCurrencyTable, getRatesDate, getReference } from "@/lib/portal/queries";
import { getShortlistedSlugs } from "@/lib/portal/shortlist";
import { propertyImageUrl } from "@/lib/property-images";
import { InvestorActions } from "./investor-actions";

const ALL = { regionId: null, countryCode: null, asset: null };
const dateOnly = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "Asia/Dubai" });
const SALE_METHOD: Record<string, string> = { private_treaty: "Private treaty", auction: "Auction", share_sale: "Share sale" };

export async function generateMetadata({ params }: PageProps<"/opportunities/[slug]">): Promise<Metadata> {
  const detail = await getPropertyDetail((await params).slug);
  return { title: detail ? `${detail.listing.name} · ${detail.listing.city}` : "Opportunity not found" };
}

export default async function PropertyPage({ params }: PageProps<"/opportunities/[slug]">) {
  const { slug } = await params;
  const [{ user }, detail, reference, table, ratesDate] = await Promise.all([
    requireUser(),
    getPropertyDetail(slug),
    getReference(),
    getCurrencyTable(),
    getRatesDate(),
  ]);
  if (!detail) notFound();

  const l = detail.listing;
  const currency = toDisplayCurrency(user.preferredCurrency);
  const [similar, investor, shortlisted] = await Promise.all([
    getSimilarListings(detail),
    getInvestorState(user.id, detail.id),
    getShortlistedSlugs(user.id),
  ]);
  const region = reference.regions.find((r) => r.id === l.regionId);
  const country = reference.countries.find((c) => c.code === detail.countryCode);
  const asset = reference.assetClasses.find((a) => a.id === l.assetClassId);
  const listHref = explorerHref(ALL, { regionId: l.regionId, asset: l.assetClassId });
  // The UK, USA and Australia are regions of one country; naming both would repeat it
  const singleCountryRegion = reference.countries.filter((c) => c.regionId === l.regionId).length === 1;

  const money = (amount: number | null) => dualMoney(amount, l.currencyCode, currency, table);
  const price = money(l.askingPrice);
  const income = money(l.annualIncome);
  const figures = [
    { label: priceLabel(l.priceBasis), value: price?.shown ?? "On application", note: price?.local },
    { label: "Net initial yield", value: formatYield(l.netInitialYieldPct), note: null },
    { label: incomeLabel(l.incomeBasis), value: income?.shown ?? null, note: income?.local },
    sizeFigure(l.sizeSqFt, l.regionId),
    { label: "Tenure", value: tenureLabel(l.tenure), note: detail.tenureNote },
    { label: "WAULT", value: detail.waultYears != null ? `${detail.waultYears} years` : null, note: detail.waultToBreakYears != null ? `${detail.waultToBreakYears} years to break` : null },
  ];

  return (
    <main className="flex-1 bg-kf-stone">
      <div className="mx-auto max-w-7xl px-6 pt-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Breadcrumbs
            trail={[
              { label: "All regions", href: "/opportunities" },
              ...(region ? [{ label: region.name, href: explorerHref(ALL, { regionId: region.id }) }] : []),
              ...(country && !singleCountryRegion
                ? [{ label: country.name, href: explorerHref(ALL, { regionId: l.regionId, countryCode: country.code }) }]
                : []),
              { label: asset?.shortName ?? l.assetClass, href: listHref },
              { label: l.name },
            ]}
          />
          <BackToResults fallbackHref={listHref} />
        </div>

        <header className="mt-8">
          <p className="text-xs font-medium tracking-[0.18em] text-kf-muted uppercase">
            {[l.area !== l.city ? l.area : null, l.city, l.country].filter(Boolean).join(" · ")}
          </p>
          <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
            <h1 className="font-serif text-4xl md:text-5xl">{l.name}</h1>
            <ShortlistButton slug={l.slug} name={l.name} shortlisted={shortlisted.has(l.slug)} variant="button" />
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
            <span className="bg-white px-2.5 py-1 text-[11px] font-medium tracking-[0.12em] uppercase">{asset?.shortName ?? l.assetClass}</span>
            <span className="text-kf-muted">{l.propertyType}</span>
            <SourceTag sample={l.isSampleData} />
          </div>
        </header>
      </div>

      {/* On small screens the price and actions follow the photo; on wide screens they sit alongside */}
      <div className="mx-auto grid max-w-7xl gap-10 px-6 pt-8 pb-16 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 lg:col-start-1 lg:row-start-1">
          <Photos detail={detail} />
        </div>

        <aside className="lg:sticky lg:top-24 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start">
          <InvestorActions
            slug={slug}
            propertyName={l.name}
            referenceCode={l.referenceCode}
            price={price?.shown ?? "On application"}
            priceLabel={priceLabel(l.priceBasis)}
            keyLine={[
              l.netInitialYieldPct != null ? `${formatYield(l.netInitialYieldPct)} net initial yield` : null,
              income ? `${income.shown} net income` : null,
            ]
              .filter(Boolean)
              .join(" · ")}
            interestRegisteredOn={investor.interest ? dateOnly.format(investor.interest.registeredAt) : null}
            ndaSignedOn={investor.nda ? dateOnly.format(investor.nda.agreedAt) : null}
            downloads={investor.downloads}
            lastEnquiryOn={investor.lastEnquiry ? dateOnly.format(investor.lastEnquiry.createdAt) : null}
            investor={{ name: user.name, email: user.email, company: user.company ?? null }}
            teamName={
              l.regionId === "uk" ? "Knight Frank Private Office, London" : `Knight Frank Capital Markets, ${region?.name ?? "International"}`
            }
          />
        </aside>

        <div className="min-w-0 space-y-10 lg:col-start-1 lg:row-start-2">

          <section aria-labelledby="key-figures">
            <h2 id="key-figures" className="sr-only">
              Key figures
            </h2>
            <dl className="grid grid-cols-2 gap-px border border-kf-line bg-kf-line md:grid-cols-3">
              {figures.map((f) => (
                <div key={f.label} className="bg-white p-5">
                  <dt className="text-[11px] font-medium tracking-[0.12em] text-kf-muted uppercase">{f.label}</dt>
                  <dd className="mt-1.5 text-xl font-semibold">{f.value ?? <span className="font-normal text-kf-muted">Not stated</span>}</dd>
                  {f.note && <dd className="mt-0.5 text-sm text-kf-muted">{f.note}</dd>}
                </div>
              ))}
            </dl>
            {currency !== "LOCAL" && l.currencyCode !== currency && (
              <p className="mt-2 text-xs text-kf-muted">
                Converted from {l.currencyCode} at indicative rates from {dateOnly.format(ratesDate)}; the listing&apos;s own figures are shown beneath.
              </p>
            )}
          </section>

          <section>
            <h2 className="font-serif text-2xl">Investment summary</h2>
            <p className="mt-3 text-lg leading-relaxed">{l.summary}</p>
          </section>

          {detail.highlights.length > 0 && (
            <section>
              <h2 className="font-serif text-2xl">Key investment highlights</h2>
              <ul className="mt-4 grid gap-3 md:grid-cols-2">
                {detail.highlights.map((h) => (
                  <li key={h} className="flex gap-3 border border-kf-line bg-white p-4 text-[15px]">
                    <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 bg-kf-red" />
                    {h}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="grid items-center gap-8 border border-kf-line bg-white p-6 md:grid-cols-[240px_minmax(0,1fr)]">
            {detail.latitude != null && detail.longitude != null && (
              <LocationGlobe
                longitude={detail.longitude}
                latitude={detail.latitude}
                countryNumericCode={country?.numericCode ?? null}
                label={`Globe showing the location of ${l.name} in ${l.city}, ${l.country}`}
              />
            )}
            <div>
              <h2 className="font-serif text-2xl">Location</h2>
              <p className="mt-3 text-[15px] leading-relaxed">
                {detail.address && (
                  <>
                    {detail.address}
                    {detail.postcode ? `, ${detail.postcode}` : ""}
                    <br />
                  </>
                )}
                {[l.area !== l.city ? l.area : null, l.city].filter(Boolean).join(", ")}
                <br />
                {singleCountryRegion ? l.country : `${l.country} · ${region?.name}`}
              </p>
            </div>
          </section>

          <FurtherDetails detail={detail} />

          <AskForSimilar question={similarQuestion(l, region?.name ?? null, table)} />
        </div>

      </div>

      {similar.length > 0 && (
        <section className="border-t border-kf-line bg-white">
          <div className="mx-auto max-w-7xl px-6 py-14">
            <h2 className="font-serif text-3xl">Similar opportunities</h2>
            <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {similar.map((s) => (
                <li key={s.referenceCode}>
                  <ListingCard
                    listing={s}
                    shortlisted={shortlisted.has(s.slug)}
                    assetShortName={reference.assetClasses.find((a) => a.id === s.assetClassId)?.shortName ?? s.assetClass}
                    currency={currency}
                    table={table}
                  />
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
    </main>
  );
}

/** Size in the unit the market quotes, with the other unit beneath. */
function sizeFigure(sqFt: number | null, regionId: string) {
  if (sqFt == null) return { label: "Size (GLA/NLA)", value: null, note: null };
  const feet = formatSqFt(sqFt);
  const metres = `${Math.round(sqFt * SQ_M_PER_SQ_FT).toLocaleString("en-GB")} sq m`;
  return usesSquareFeet(regionId)
    ? { label: "Size (GLA/NLA)", value: feet, note: metres }
    : { label: "Size (GLA/NLA)", value: metres, note: feet };
}

/** The amount in the investor's currency, plus the listing's own figure when they differ. */
function dualMoney(amount: number | null, listingCurrency: string, preference: DisplayCurrency, table: CurrencyTable) {
  const shown = showMoney(amount, listingCurrency, preference, table);
  if (!shown || amount == null) return null;
  const local = formatMoney(amount, listingCurrency, table);
  return { shown, local: local === shown ? null : local };
}

function Photos({ detail }: { detail: PropertyDetail }) {
  const [first, second] = detail.images;
  if (!first) {
    return (
      <div className="relative aspect-[16/8] overflow-hidden border border-kf-line">
        <AssetIllustration assetClassId={detail.listing.assetClassId} />
        <p className="absolute right-4 bottom-3 text-xs text-kf-muted">Illustration: sample listing without photography</p>
      </div>
    );
  }
  return (
    <div className={`grid gap-3 ${second ? "md:grid-cols-[2fr_1fr]" : ""}`}>
      {[first, second].filter(Boolean).map((img, i) => (
        <div key={img!.fileName} className={`relative overflow-hidden bg-white ${i === 0 ? "aspect-[16/9]" : "aspect-[16/9] md:aspect-auto"}`}>
          <Image
            src={propertyImageUrl(img!.fileName)}
            alt={img!.altText}
            fill
            unoptimized
            priority={i === 0}
            sizes="(min-width: 1024px) 60vw, 100vw"
            className="object-cover"
          />
        </div>
      ))}
    </div>
  );
}

function FurtherDetails({ detail }: { detail: PropertyDetail }) {
  const l = detail.listing;
  const rows: [string, React.ReactNode][] = [
    ["Tenants", detail.tenants],
    ["Occupancy", occupancyLabel(detail.occupancy)],
    ["WAULT to break", detail.waultToBreakYears != null ? `${detail.waultToBreakYears} years` : null],
    ["Units", detail.unitCount],
    ["Rooms", detail.roomCount],
    ["Size notes", detail.sizeNote],
    ["Tenure notes", detail.tenureNote],
    ["Price quoted as", priceLabel(l.priceBasis) === "Price" ? "Price on application" : priceLabel(l.priceBasis)],
    ["Income quoted as", l.annualIncome != null ? incomeLabel(l.incomeBasis) : null],
    ["Stated price per sq ft", detail.statedPricePerSqFt != null ? `${detail.statedPricePerSqFt.toLocaleString("en-GB")} ${l.currencyCode}` : null],
    ["Sale method", SALE_METHOD[detail.saleMethod] ?? null],
    ["Reference", l.referenceCode],
    [
      "Source",
      l.isSampleData
        ? "Fictional sample listing created for this prototype"
        : `${detail.sourceDocument ?? "Knight Frank Private Office tracker"}${detail.sourcePage ? `, page ${detail.sourcePage}` : ""}`,
    ],
  ];
  return (
    <details className="group border border-kf-line bg-white">
      <summary className="flex cursor-pointer list-none items-center justify-between px-6 py-4 [&::-webkit-details-marker]:hidden">
        <span className="font-serif text-2xl">Further details</span>
        <svg aria-hidden viewBox="0 0 12 12" className="h-3 w-3 transition-transform group-open:rotate-180">
          <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      </summary>
      <dl className="border-t border-kf-line px-6 py-2">
        {rows
          .filter(([, v]) => v !== null && v !== undefined && v !== "")
          .map(([label, value]) => (
            <div key={label} className="grid gap-1 border-b border-kf-line py-3 text-[15px] last:border-0 sm:grid-cols-[200px_minmax(0,1fr)]">
              <dt className="text-kf-muted">{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        {detail.notes.length > 0 && (
          <div className="py-3 text-[15px]">
            <dt className="text-kf-muted">Data notes</dt>
            <dd>
              <ul className="mt-2 space-y-2 text-sm">
                {detail.notes.map((n) => (
                  <li key={`${n.fieldName}-${n.issue}`}>
                    <span className="font-medium">{n.fieldName}:</span> {n.issue} {n.actionTaken}
                  </li>
                ))}
              </ul>
            </dd>
          </div>
        )}
      </dl>
    </details>
  );
}
