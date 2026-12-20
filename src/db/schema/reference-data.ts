// Lookup tables that listings reference, seeded from data/reference/.
import { char, numeric, pgTable, smallint, text, timestamp } from "drizzle-orm/pg-core";

// Display order follows the brief.
export const regions = pgTable("regions", {
  id: text("id").primaryKey(), // readable slug, e.g. 'middle-east'
  name: text("name").notNull().unique(),
  displayOrder: smallint("display_order").notNull(),
  summary: text("summary"),
});

export const countries = pgTable("countries", {
  code: char("code", { length: 2 }).primaryKey(), // ISO 3166-1 alpha-2
  numericCode: char("numeric_code", { length: 3 }).unique(), // ISO 3166-1 numeric, used to match map shapes
  name: text("name").notNull().unique(),
  regionId: text("region_id")
    .notNull()
    .references(() => regions.id),
});

// One indicative rate per currency. Convert via GBP: amount ÷ units_per_gbp × target.units_per_gbp.
export const currencies = pgTable("currencies", {
  code: char("code", { length: 3 }).primaryKey(), // ISO 4217
  name: text("name").notNull(),
  symbol: text("symbol").notNull(),
  unitsPerGbp: numeric("units_per_gbp", { precision: 14, scale: 6, mode: "number" }).notNull(),
  rateAsOf: timestamp("rate_as_of", { withTimezone: true }).notNull(),
  rateSource: text("rate_source").notNull(),
});

// "All assets" is a filter in the UI, not a row.
export const assetClasses = pgTable("asset_classes", {
  id: text("id").primaryKey(), // e.g. 'industrial'
  name: text("name").notNull().unique(), // full label, e.g. 'Industrial, Logistics & Data Centres'
  shortName: text("short_name").notNull(), // compact label for chips and cards
  displayOrder: smallint("display_order").notNull(),
  description: text("description"),
});
