/**
 * Reference data: the lists that listings point to.
 * These change rarely and are seeded from data/reference/*.json.
 */
import { char, numeric, pgTable, smallint, text, timestamp } from "drizzle-orm/pg-core";

/** The eight regions an investor can browse, in the order the brief lists them. */
export const regions = pgTable("regions", {
  id: text("id").primaryKey(), // readable slug, e.g. 'middle-east'
  name: text("name").notNull().unique(),
  displayOrder: smallint("display_order").notNull(),
  summary: text("summary"),
});

/** Countries, each belonging to one region. Code is ISO 3166-1 alpha-2. */
export const countries = pgTable("countries", {
  code: char("code", { length: 2 }).primaryKey(),
  name: text("name").notNull().unique(),
  regionId: text("region_id")
    .notNull()
    .references(() => regions.id),
});

/**
 * Currencies a listing can be priced in, with one indicative rate each.
 * Prices are stored in the listing's own currency and converted for display
 * as amount ÷ units_per_gbp (to GBP), then × the target's units_per_gbp.
 */
export const currencies = pgTable("currencies", {
  code: char("code", { length: 3 }).primaryKey(), // ISO 4217
  name: text("name").notNull(),
  symbol: text("symbol").notNull(),
  unitsPerGbp: numeric("units_per_gbp", { precision: 14, scale: 6, mode: "number" }).notNull(),
  rateAsOf: timestamp("rate_as_of", { withTimezone: true }).notNull(),
  rateSource: text("rate_source").notNull(),
});

/** The six asset classes from the brief. 'All assets' is a filter, not a row. */
export const assetClasses = pgTable("asset_classes", {
  id: text("id").primaryKey(), // e.g. 'industrial'
  name: text("name").notNull().unique(), // full label, e.g. 'Industrial, Logistics & Data Centres'
  shortName: text("short_name").notNull(), // compact label for chips and cards
  displayOrder: smallint("display_order").notNull(),
  description: text("description"),
});
