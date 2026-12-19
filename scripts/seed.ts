/**
 * Loads reference data and listings into the database. Safe to run again:
 * rows are matched on their natural keys (slug, code) and updated in place.
 *
 *   npm run db:seed
 *
 * Sources:
 *   data/reference/*.json                      regions, countries, currencies, asset classes
 *   data/source/uk-private-office-oct-2024.json listings transcribed from the Knight Frank brochure
 *   data/sample/illustrative-listings.json      fictional listings for regions the brochure does not cover
 */
import { config } from "dotenv";
config({ path: ".env.local", quiet: true });

import { readFileSync } from "node:fs";
import path from "node:path";
import { inArray, notInArray, sql } from "drizzle-orm";
import { z } from "zod";

const root = path.resolve(__dirname, "..");
const readJson = (file: string) => JSON.parse(readFileSync(path.join(root, file), "utf8"));

// ---------- Validation of the JSON files ----------

const Note = z.object({ field: z.string(), issue: z.string(), action: z.string() });
const Image = z.object({ file: z.string(), width: z.number().int(), height: z.number().int(), source: z.string().optional() });

const Listing = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().min(1),
  address: z.string().nullable(),
  postcode: z.string().nullable(),
  city: z.string(),
  area: z.string().nullable(),
  country_code: z.string().length(2),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  asset_class: z.enum(["industrial", "retail", "offices", "hotels", "mixed_use", "other"]),
  property_type: z.string(),
  is_knight_frank_sale: z.boolean(),
  sale_method: z.enum(["private_treaty", "auction", "share_sale"]),
  listing_status: z.enum(["available", "under_offer", "sold", "withdrawn"]),
  is_confidential: z.boolean().optional(),
  currency_code: z.string().length(3).optional(),
  price_basis: z.enum(["asking", "guide", "on_application"]),
  asking_price: z.number().positive().nullable(),
  stated_price_per_sq_ft: z.number().positive().nullable(),
  stated_net_initial_yield_pct: z.number().min(0).max(30).nullable(),
  annual_income: z.number().positive().nullable(),
  income_basis: z.enum(["passing_rent", "net_operating_income", "estimated_rental_value"]).nullable(),
  size_sq_ft: z.number().int().positive().nullable(),
  size_note: z.string().nullable(),
  room_count: z.number().int().positive().nullable(),
  unit_count: z.number().int().positive().nullable(),
  tenure: z.enum(["freehold", "long_leasehold", "leasehold"]).nullable(),
  tenure_note: z.string().nullable(),
  occupancy: z.enum(["vacant", "let", "multi_let", "part_vacant", "owner_operated", "unknown"]),
  tenants: z.string().nullable(),
  wault_years: z.number().min(0).nullable(),
  wault_to_break_years: z.number().min(0).nullable(),
  summary: z.string().min(1),
  highlights: z.array(z.string()),
  images: z.array(Image).default([]),
  data_notes: z.array(Note).default([]),
  source_page: z.number().int().optional(),
});
type Listing = z.infer<typeof Listing>;

const occupancyMap = {
  vacant: "vacant",
  let: "single_let",
  multi_let: "multi_let",
  part_vacant: "part_let",
  owner_operated: "owner_operated",
  unknown: "unknown",
} as const;

// ---------- Load files ----------

const regionsJson = readJson("data/reference/regions.json");
const countriesJson = readJson("data/reference/countries.json");
const currenciesJson = readJson("data/reference/currencies.json");
const assetClassesJson = readJson("data/reference/asset-classes.json");

const brochure = readJson("data/source/uk-private-office-oct-2024.json");
const brochureListings: Listing[] = brochure.listings
  .filter((l: { include: boolean }) => l.include)
  .map((l: unknown) => Listing.parse(l));

const sample = readJson("data/sample/illustrative-listings.json");
const sampleListings: Listing[] = sample.listings.map((l: unknown) => Listing.parse(l));

async function main() {
  const { db } = await import("../src/db");
  const s = await import("../src/db/schema");

  await db.transaction(async (tx) => {
    // Reference data
    for (const r of regionsJson) {
      const row = { id: r.id, name: r.name, displayOrder: r.display_order, summary: r.summary };
      await tx.insert(s.regions).values(row).onConflictDoUpdate({ target: s.regions.id, set: row });
    }
    for (const c of currenciesJson) {
      const row = { code: c.code, name: c.name, symbol: c.symbol, unitsPerGbp: c.units_per_gbp, rateAsOf: new Date(c.rate_as_of), rateSource: c.rate_source };
      await tx.insert(s.currencies).values(row).onConflictDoUpdate({ target: s.currencies.code, set: row });
    }
    for (const a of assetClassesJson) {
      const row = { id: a.id, name: a.name, shortName: a.short_name, displayOrder: a.display_order, description: a.description };
      await tx.insert(s.assetClasses).values(row).onConflictDoUpdate({ target: s.assetClasses.id, set: row });
    }
    for (const c of countriesJson) {
      const row = { code: c.code, name: c.name, regionId: c.region_id };
      await tx.insert(s.countries).values(row).onConflictDoUpdate({ target: s.countries.code, set: row });
    }

    // Listings
    const batches = [
      { listings: brochureListings, source: "knight_frank_brochure" as const, document: brochure.source_document, prefix: "KF-UK" },
      { listings: sampleListings, source: "illustrative_sample" as const, document: sample.source_document, prefix: "SAMPLE" },
    ];
    const seededSlugs: string[] = [];

    for (const batch of batches) {
      const counters = new Map<string, number>();
      for (const l of batch.listings) {
        const regionCode = batch.prefix === "KF-UK" ? "" : regionShortCode(l.country_code) + "-";
        const n = (counters.get(regionCode) ?? 0) + 1;
        counters.set(regionCode, n);
        const referenceCode = `${batch.prefix}-${regionCode}${String(n).padStart(3, "0")}`;

        const row = {
          referenceCode,
          slug: l.slug,
          name: l.name,
          address: l.address,
          postcode: l.postcode,
          city: l.city,
          area: l.area,
          countryCode: l.country_code,
          latitude: l.latitude,
          longitude: l.longitude,
          assetClassId: l.asset_class,
          propertyType: l.property_type,
          listingStatus: l.listing_status,
          saleMethod: l.sale_method,
          isKnightFrankSale: l.is_knight_frank_sale,
          isConfidential: l.is_confidential ?? false,
          currencyCode: l.currency_code ?? brochure.currency_code,
          priceBasis: l.price_basis,
          askingPrice: l.asking_price,
          statedPricePerSqFt: l.stated_price_per_sq_ft,
          netInitialYieldPct: l.stated_net_initial_yield_pct,
          annualIncome: l.annual_income,
          incomeBasis: l.income_basis,
          sizeSqFt: l.size_sq_ft,
          sizeNote: l.size_note,
          roomCount: l.room_count,
          unitCount: l.unit_count,
          tenure: l.tenure,
          tenureNote: l.tenure_note,
          occupancy: occupancyMap[l.occupancy],
          tenants: l.tenants,
          waultYears: l.wault_years,
          waultToBreakYears: l.wault_to_break_years,
          summary: l.summary,
          dataSource: batch.source,
          sourceDocument: batch.document,
          sourcePage: l.source_page ?? null,
        };
        const [saved] = await tx
          .insert(s.properties)
          .values(row)
          .onConflictDoUpdate({ target: s.properties.slug, set: row })
          .returning({ id: s.properties.id });
        seededSlugs.push(l.slug);

        // Replace child rows so they always match the source file
        await tx.delete(s.propertyImages).where(inArray(s.propertyImages.propertyId, [saved.id]));
        await tx.delete(s.propertyHighlights).where(inArray(s.propertyHighlights.propertyId, [saved.id]));
        await tx.delete(s.propertyDataNotes).where(inArray(s.propertyDataNotes.propertyId, [saved.id]));

        if (l.images.length)
          await tx.insert(s.propertyImages).values(
            l.images.map((img, i) => ({
              propertyId: saved.id,
              fileName: img.file,
              altText: `${l.name}, ${l.city}`,
              widthPx: img.width,
              heightPx: img.height,
              displayOrder: i + 1,
              source: img.source ?? null,
            })),
          );
        if (l.highlights.length)
          await tx.insert(s.propertyHighlights).values(
            l.highlights.map((text, i) => ({ propertyId: saved.id, displayOrder: i + 1, text })),
          );
        if (l.data_notes.length)
          await tx.insert(s.propertyDataNotes).values(
            l.data_notes.map((n) => ({ propertyId: saved.id, fieldName: n.field, issue: n.issue, actionTaken: n.action })),
          );
      }
    }

    // Remove seeded listings that are no longer in the source files
    await tx.delete(s.properties).where(notInArray(s.properties.slug, seededSlugs));
  });

  const counts = await db.execute(sql`
    select region, count(*)::int as listings, count(*) filter (where is_sample_data)::int as sample
    from property_listings group by region order by region`);
  console.table(counts);
  process.exit(0);
}

function regionShortCode(countryCode: string): string {
  const region = countriesJson.find((c: { code: string }) => c.code === countryCode)?.region_id;
  const codes: Record<string, string> = {
    asia: "AS", australia: "AU", europe: "EU", uk: "UK", usa: "US", africa: "AF", "middle-east": "ME", "rest-of-world": "RW",
  };
  if (!region || !codes[region]) throw new Error(`No region for country ${countryCode}`);
  return codes[region];
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
