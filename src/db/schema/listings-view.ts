// Read-only view: listings joined to country, region, asset class and currency, with GBP
// and USD prices, income in GBP and the cover photo. Defined in drizzle/0005_listings_view_income_and_photos.sql.
import { boolean, char, integer, numeric, pgView, text, timestamp } from "drizzle-orm/pg-core";

const num = (name: string) => numeric(name, { mode: "number" });

export const propertyListings = pgView("property_listings", {
  referenceCode: text("reference_code").notNull(),
  slug: text("slug").notNull(),
  name: text("name").notNull(),
  city: text("city").notNull(),
  area: text("area"),
  countryCode: char("country_code", { length: 2 }).notNull(),
  country: text("country").notNull(),
  regionId: text("region_id").notNull(),
  region: text("region").notNull(),
  assetClassId: text("asset_class_id").notNull(),
  assetClass: text("asset_class").notNull(),
  propertyType: text("property_type").notNull(),
  listingStatus: text("listing_status").notNull(),
  priceBasis: text("price_basis").notNull(),
  currencyCode: char("currency_code", { length: 3 }).notNull(),
  askingPrice: num("asking_price"),
  askingPriceGbp: num("asking_price_gbp"),
  askingPriceUsd: num("asking_price_usd"),
  netInitialYieldPct: num("net_initial_yield_pct"),
  annualIncome: num("annual_income"),
  incomeBasis: text("income_basis"),
  sizeSqFt: integer("size_sq_ft"),
  sizeSqM: integer("size_sq_m"),
  tenure: text("tenure"),
  waultYears: num("wault_years"),
  isKnightFrankSale: boolean("is_knight_frank_sale").notNull(),
  isSampleData: boolean("is_sample_data").notNull(),
  annualIncomeGbp: num("annual_income_gbp"),
  summary: text("summary"),
  coverImageFile: text("cover_image_file"),
  coverImageAlt: text("cover_image_alt"),
  publishedAt: timestamp("published_at", { withTimezone: true }).notNull(),
}).existing();
