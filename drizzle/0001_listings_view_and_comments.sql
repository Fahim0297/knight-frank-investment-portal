-- A readable view over listings, an updated_at trigger, and comments that
-- describe each table and the less obvious columns. Run `\d+ properties` in
-- psql (or open the table in any database tool) to see the comments.

CREATE VIEW "property_listings" AS
SELECT
  p.reference_code,
  p.slug,
  p.name,
  p.city,
  p.area,
  p.country_code,
  c.name                                              AS country,
  r.id                                                AS region_id,
  r.name                                              AS region,
  a.id                                                AS asset_class_id,
  a.name                                              AS asset_class,
  p.property_type,
  p.listing_status::text                              AS listing_status,
  p.price_basis::text                                 AS price_basis,
  p.currency_code,
  p.asking_price,
  round(p.asking_price / cur.units_per_gbp)                     AS asking_price_gbp,
  round(p.asking_price / cur.units_per_gbp * usd.units_per_gbp) AS asking_price_usd,
  p.net_initial_yield_pct,
  p.annual_income,
  p.income_basis::text                                AS income_basis,
  p.size_sq_ft,
  round(p.size_sq_ft * 0.09290304)::integer           AS size_sq_m,
  p.tenure::text                                      AS tenure,
  p.wault_years,
  p.is_knight_frank_sale,
  (p.data_source = 'illustrative_sample')             AS is_sample_data
FROM "properties" p
JOIN "countries" c       ON c.code = p.country_code
JOIN "regions" r         ON r.id = c.region_id
JOIN "asset_classes" a   ON a.id = p.asset_class_id
JOIN "currencies" cur    ON cur.code = p.currency_code
CROSS JOIN (SELECT units_per_gbp FROM "currencies" WHERE code = 'USD') usd
WHERE p.archived_at IS NULL
  AND p.published_at IS NOT NULL;
--> statement-breakpoint

CREATE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint

CREATE TRIGGER properties_set_updated_at
  BEFORE UPDATE ON "properties"
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint

COMMENT ON TABLE "regions" IS 'The eight regions an investor can browse, in the order given in the brief.';
COMMENT ON TABLE "countries" IS 'Countries (ISO 3166-1 alpha-2), each in one region.';
COMMENT ON TABLE "currencies" IS 'Currencies a listing can be priced in, with one indicative exchange rate against GBP.';
COMMENT ON COLUMN "currencies"."units_per_gbp" IS 'How many units of this currency buy £1. To convert an amount to GBP, divide by this.';
COMMENT ON TABLE "asset_classes" IS 'The six asset classes from the brief. "All assets" is a filter, not a row.';
COMMENT ON TABLE "properties" IS 'One row per investment opportunity. Figures are stored as stated in the source; corrections are logged in property_data_notes.';
COMMENT ON COLUMN "properties"."reference_code" IS 'Human-friendly reference quoted in enquiries, e.g. KF-UK-014. Sample listings start SAMPLE-.';
COMMENT ON COLUMN "properties"."area" IS 'Sub-national area or submarket, e.g. London – City, South East, Dubai South.';
COMMENT ON COLUMN "properties"."asking_price" IS 'In the listing''s own currency (currency_code). Null when the price is on application.';
COMMENT ON COLUMN "properties"."stated_price_per_sq_ft" IS 'Capital value per sq ft as stated in the source. Not recalculated.';
COMMENT ON COLUMN "properties"."net_initial_yield_pct" IS 'Net initial yield as stated, in percent (6.25 means 6.25%). Net of purchaser''s costs.';
COMMENT ON COLUMN "properties"."annual_income" IS 'Yearly income in the listing currency. See income_basis for what kind of income it is.';
COMMENT ON COLUMN "properties"."income_basis" IS 'passing_rent = rent currently paid; net_operating_income = income after operating costs; estimated_rental_value = rent the space could achieve, not rent being paid.';
COMMENT ON COLUMN "properties"."wault_years" IS 'Weighted average unexpired lease term to expiry, in years.';
COMMENT ON COLUMN "properties"."wault_to_break_years" IS 'Weighted average unexpired lease term to the first tenant break option, in years.';
COMMENT ON COLUMN "properties"."is_confidential" IS 'When true, full details are released only after the investor signs an NDA.';
COMMENT ON COLUMN "properties"."data_source" IS 'knight_frank_brochure = transcribed from the Private Office tracker (Oct 2024); illustrative_sample = fictional placeholder for other regions.';
COMMENT ON COLUMN "properties"."published_at" IS 'Visible to investors when set. Null keeps a listing as a draft.';
COMMENT ON COLUMN "properties"."archived_at" IS 'Set when a listing is removed from the portal. Rows are archived, never deleted.';
COMMENT ON TABLE "property_images" IS 'Photos for a listing, in display order. Files are served only to signed-in users.';
COMMENT ON TABLE "property_highlights" IS 'Short selling points shown as bullet points on a listing.';
COMMENT ON TABLE "property_data_notes" IS 'Audit trail of every correction or assumption made while cleaning the source data.';
COMMENT ON VIEW "property_listings" IS 'Readable listing summary with country, region, asset class and GBP/USD prices. Excludes drafts and archived listings.';
