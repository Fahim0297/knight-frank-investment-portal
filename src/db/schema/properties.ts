/**
 * Investment opportunities and everything attached to them.
 *
 * Naming rules used throughout:
 *  - snake_case columns written out in full words
 *  - units in the column name where it matters (size_sq_ft, net_initial_yield_pct)
 *  - money stored in the listing's own currency (currency_code), never pre-converted
 *  - figures stored as stated in the source; corrections are recorded in property_data_notes
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  char,
  check,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { assetClasses, countries, currencies } from "./reference-data";

export const listingStatus = pgEnum("listing_status", ["available", "under_offer", "sold", "withdrawn"]);
export const saleMethod = pgEnum("sale_method", ["private_treaty", "auction", "share_sale"]);
export const priceBasis = pgEnum("price_basis", ["asking", "guide", "on_application"]);
export const incomeBasis = pgEnum("income_basis", ["passing_rent", "net_operating_income", "estimated_rental_value"]);
export const tenure = pgEnum("tenure", ["freehold", "long_leasehold", "leasehold"]);
export const occupancy = pgEnum("occupancy", ["vacant", "single_let", "multi_let", "part_let", "owner_operated", "unknown"]);
export const dataSource = pgEnum("data_source", ["knight_frank_brochure", "illustrative_sample"]);

const money = (name: string) => numeric(name, { precision: 16, scale: 2, mode: "number" });
const years = (name: string) => numeric(name, { precision: 5, scale: 2, mode: "number" });

export const properties = pgTable(
  "properties",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    referenceCode: text("reference_code").notNull().unique(), // e.g. KF-UK-014, quoted in enquiries
    slug: text("slug").notNull().unique(), // used in page addresses

    // What and where
    name: text("name").notNull(),
    address: text("address"),
    postcode: text("postcode"),
    city: text("city").notNull(),
    area: text("area"), // sub-national area or submarket, e.g. 'London – City', 'Dubai South'
    countryCode: char("country_code", { length: 2 })
      .notNull()
      .references(() => countries.code),
    latitude: numeric("latitude", { precision: 9, scale: 6, mode: "number" }),
    longitude: numeric("longitude", { precision: 9, scale: 6, mode: "number" }),
    assetClassId: text("asset_class_id")
      .notNull()
      .references(() => assetClasses.id),
    propertyType: text("property_type").notNull(), // plain description, e.g. 'Multi-let industrial estate'

    // The deal
    listingStatus: listingStatus("listing_status").notNull().default("available"),
    saleMethod: saleMethod("sale_method").notNull().default("private_treaty"),
    isKnightFrankSale: boolean("is_knight_frank_sale").notNull().default(false),
    isConfidential: boolean("is_confidential").notNull().default(false), // details released only after an NDA
    currencyCode: char("currency_code", { length: 3 })
      .notNull()
      .references(() => currencies.code),
    priceBasis: priceBasis("price_basis").notNull(),
    askingPrice: money("asking_price"), // null when price is on application
    statedPricePerSqFt: numeric("stated_price_per_sq_ft", { precision: 10, scale: 2, mode: "number" }),
    netInitialYieldPct: numeric("net_initial_yield_pct", { precision: 5, scale: 2, mode: "number" }),
    annualIncome: money("annual_income"),
    incomeBasis: incomeBasis("income_basis"),

    // The building
    sizeSqFt: integer("size_sq_ft"),
    sizeNote: text("size_note"), // anything size-related that is not a single figure
    roomCount: integer("room_count"), // hotel rooms or keys
    unitCount: integer("unit_count"), // apartments, shops or industrial units
    tenure: tenure("tenure"),
    tenureNote: text("tenure_note"),

    // The income
    occupancy: occupancy("occupancy").notNull().default("unknown"),
    tenants: text("tenants"),
    waultYears: years("wault_years"), // weighted average unexpired lease term, to expiry
    waultToBreakYears: years("wault_to_break_years"),

    // Words
    summary: text("summary").notNull(),

    // Where the record came from
    dataSource: dataSource("data_source").notNull(),
    sourceDocument: text("source_document"),
    sourcePage: smallint("source_page"),

    // Lifecycle
    publishedAt: timestamp("published_at", { withTimezone: true }).defaultNow(),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("properties_country_idx").on(t.countryCode),
    index("properties_asset_class_idx").on(t.assetClassId),
    index("properties_status_idx").on(t.listingStatus),
    check("properties_price_positive", sql`${t.askingPrice} is null or ${t.askingPrice} > 0`),
    check("properties_price_present", sql`${t.priceBasis} = 'on_application' or ${t.askingPrice} is not null`),
    check("properties_yield_range", sql`${t.netInitialYieldPct} is null or ${t.netInitialYieldPct} between 0 and 30`),
    check("properties_size_positive", sql`${t.sizeSqFt} is null or ${t.sizeSqFt} > 0`),
    check("properties_latitude_range", sql`${t.latitude} is null or ${t.latitude} between -90 and 90`),
    check("properties_longitude_range", sql`${t.longitude} is null or ${t.longitude} between -180 and 180`),
    check("properties_income_has_basis", sql`${t.annualIncome} is null or ${t.incomeBasis} is not null`),
  ],
);

/** Photos for a listing, in display order. Files are served only to signed-in users. */
export const propertyImages = pgTable(
  "property_images",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => properties.id, { onDelete: "cascade" }),
    fileName: text("file_name").notNull(),
    altText: text("alt_text").notNull(),
    widthPx: integer("width_px").notNull(),
    heightPx: integer("height_px").notNull(),
    displayOrder: smallint("display_order").notNull(),
    source: text("source"),
  },
  (t) => [uniqueIndex("property_images_order_idx").on(t.propertyId, t.displayOrder)],
);

/** Short selling points shown as bullet points on the listing. */
export const propertyHighlights = pgTable(
  "property_highlights",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => properties.id, { onDelete: "cascade" }),
    displayOrder: smallint("display_order").notNull(),
    text: text("text").notNull(),
  },
  (t) => [uniqueIndex("property_highlights_order_idx").on(t.propertyId, t.displayOrder)],
);

/**
 * Audit trail of data cleaning: every correction or assumption made while
 * turning the source brochure into records, so a figure can be traced back.
 */
export const propertyDataNotes = pgTable("property_data_notes", {
  id: uuid("id").primaryKey().defaultRandom(),
  propertyId: uuid("property_id")
    .notNull()
    .references(() => properties.id, { onDelete: "cascade" }),
  fieldName: text("field_name").notNull(),
  issue: text("issue").notNull(),
  actionTaken: text("action_taken").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
