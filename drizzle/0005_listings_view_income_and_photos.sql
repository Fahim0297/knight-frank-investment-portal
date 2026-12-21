-- Adds net income in GBP, the listing description and its cover photo to the listings view.
-- New columns go at the end, as CREATE OR REPLACE VIEW requires.
CREATE OR REPLACE VIEW "property_listings" AS
SELECT p.reference_code,
    p.slug,
    p.name,
    p.city,
    p.area,
    p.country_code,
    c.name AS country,
    r.id AS region_id,
    r.name AS region,
    a.id AS asset_class_id,
    a.name AS asset_class,
    p.property_type,
    p.listing_status::text AS listing_status,
    p.price_basis::text AS price_basis,
    p.currency_code,
    p.asking_price,
    round(p.asking_price / cur.units_per_gbp) AS asking_price_gbp,
    round(p.asking_price / cur.units_per_gbp * usd.units_per_gbp) AS asking_price_usd,
    p.net_initial_yield_pct,
    p.annual_income,
    p.income_basis::text AS income_basis,
    p.size_sq_ft,
    round(p.size_sq_ft::numeric * 0.09290304)::integer AS size_sq_m,
    p.tenure::text AS tenure,
    p.wault_years,
    p.is_knight_frank_sale,
    p.data_source = 'illustrative_sample'::data_source AS is_sample_data,
    round(p.annual_income / cur.units_per_gbp) AS annual_income_gbp,
    p.summary,
    cover.file_name AS cover_image_file,
    cover.alt_text AS cover_image_alt,
    p.published_at
   FROM properties p
     JOIN countries c ON c.code = p.country_code
     JOIN regions r ON r.id = c.region_id
     JOIN asset_classes a ON a.id = p.asset_class_id
     JOIN currencies cur ON cur.code = p.currency_code
     CROSS JOIN ( SELECT currencies.units_per_gbp
           FROM currencies
          WHERE currencies.code = 'USD'::bpchar) usd
     LEFT JOIN LATERAL ( SELECT i.file_name, i.alt_text
           FROM property_images i
          WHERE i.property_id = p.id
          ORDER BY i.display_order
         LIMIT 1) cover ON true
  WHERE p.archived_at IS NULL AND p.published_at IS NOT NULL;
--> statement-breakpoint
COMMENT ON COLUMN "property_listings"."annual_income_gbp" IS 'Annual income converted to GBP at the stored indicative rate, for filtering across currencies.';--> statement-breakpoint
COMMENT ON COLUMN "property_listings"."cover_image_file" IS 'First photo of the listing, served through the signed-in photo route; null when there is none.';
