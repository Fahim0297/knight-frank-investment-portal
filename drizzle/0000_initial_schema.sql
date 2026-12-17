CREATE TYPE "public"."data_source" AS ENUM('knight_frank_brochure', 'illustrative_sample');--> statement-breakpoint
CREATE TYPE "public"."income_basis" AS ENUM('passing_rent', 'net_operating_income', 'estimated_rental_value');--> statement-breakpoint
CREATE TYPE "public"."listing_status" AS ENUM('available', 'under_offer', 'sold', 'withdrawn');--> statement-breakpoint
CREATE TYPE "public"."occupancy" AS ENUM('vacant', 'single_let', 'multi_let', 'part_let', 'owner_operated', 'unknown');--> statement-breakpoint
CREATE TYPE "public"."price_basis" AS ENUM('asking', 'guide', 'on_application');--> statement-breakpoint
CREATE TYPE "public"."sale_method" AS ENUM('private_treaty', 'auction', 'share_sale');--> statement-breakpoint
CREATE TYPE "public"."tenure" AS ENUM('freehold', 'long_leasehold', 'leasehold');--> statement-breakpoint
CREATE TABLE "asset_classes" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"short_name" text NOT NULL,
	"display_order" smallint NOT NULL,
	"description" text,
	CONSTRAINT "asset_classes_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "countries" (
	"code" char(2) PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"region_id" text NOT NULL,
	CONSTRAINT "countries_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "currencies" (
	"code" char(3) PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"symbol" text NOT NULL,
	"units_per_gbp" numeric(14, 6) NOT NULL,
	"rate_as_of" timestamp with time zone NOT NULL,
	"rate_source" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "regions" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"display_order" smallint NOT NULL,
	"summary" text,
	CONSTRAINT "regions_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "properties" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reference_code" text NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"address" text,
	"postcode" text,
	"city" text NOT NULL,
	"area" text,
	"country_code" char(2) NOT NULL,
	"latitude" numeric(9, 6),
	"longitude" numeric(9, 6),
	"asset_class_id" text NOT NULL,
	"property_type" text NOT NULL,
	"listing_status" "listing_status" DEFAULT 'available' NOT NULL,
	"sale_method" "sale_method" DEFAULT 'private_treaty' NOT NULL,
	"is_knight_frank_sale" boolean DEFAULT false NOT NULL,
	"is_confidential" boolean DEFAULT false NOT NULL,
	"currency_code" char(3) NOT NULL,
	"price_basis" "price_basis" NOT NULL,
	"asking_price" numeric(16, 2),
	"stated_price_per_sq_ft" numeric(10, 2),
	"net_initial_yield_pct" numeric(5, 2),
	"annual_income" numeric(16, 2),
	"income_basis" "income_basis",
	"size_sq_ft" integer,
	"size_note" text,
	"room_count" integer,
	"unit_count" integer,
	"tenure" "tenure",
	"tenure_note" text,
	"occupancy" "occupancy" DEFAULT 'unknown' NOT NULL,
	"tenants" text,
	"wault_years" numeric(5, 2),
	"wault_to_break_years" numeric(5, 2),
	"summary" text NOT NULL,
	"data_source" "data_source" NOT NULL,
	"source_document" text,
	"source_page" smallint,
	"published_at" timestamp with time zone DEFAULT now(),
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "properties_reference_code_unique" UNIQUE("reference_code"),
	CONSTRAINT "properties_slug_unique" UNIQUE("slug"),
	CONSTRAINT "properties_price_positive" CHECK ("properties"."asking_price" is null or "properties"."asking_price" > 0),
	CONSTRAINT "properties_price_present" CHECK ("properties"."price_basis" = 'on_application' or "properties"."asking_price" is not null),
	CONSTRAINT "properties_yield_range" CHECK ("properties"."net_initial_yield_pct" is null or "properties"."net_initial_yield_pct" between 0 and 30),
	CONSTRAINT "properties_size_positive" CHECK ("properties"."size_sq_ft" is null or "properties"."size_sq_ft" > 0),
	CONSTRAINT "properties_latitude_range" CHECK ("properties"."latitude" is null or "properties"."latitude" between -90 and 90),
	CONSTRAINT "properties_longitude_range" CHECK ("properties"."longitude" is null or "properties"."longitude" between -180 and 180),
	CONSTRAINT "properties_income_has_basis" CHECK ("properties"."annual_income" is null or "properties"."income_basis" is not null)
);
--> statement-breakpoint
CREATE TABLE "property_data_notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"property_id" uuid NOT NULL,
	"field_name" text NOT NULL,
	"issue" text NOT NULL,
	"action_taken" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "property_highlights" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"property_id" uuid NOT NULL,
	"display_order" smallint NOT NULL,
	"text" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "property_images" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"property_id" uuid NOT NULL,
	"file_name" text NOT NULL,
	"alt_text" text NOT NULL,
	"width_px" integer NOT NULL,
	"height_px" integer NOT NULL,
	"display_order" smallint NOT NULL,
	"source" text
);
--> statement-breakpoint
ALTER TABLE "countries" ADD CONSTRAINT "countries_region_id_regions_id_fk" FOREIGN KEY ("region_id") REFERENCES "public"."regions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "properties" ADD CONSTRAINT "properties_country_code_countries_code_fk" FOREIGN KEY ("country_code") REFERENCES "public"."countries"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "properties" ADD CONSTRAINT "properties_asset_class_id_asset_classes_id_fk" FOREIGN KEY ("asset_class_id") REFERENCES "public"."asset_classes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "properties" ADD CONSTRAINT "properties_currency_code_currencies_code_fk" FOREIGN KEY ("currency_code") REFERENCES "public"."currencies"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "property_data_notes" ADD CONSTRAINT "property_data_notes_property_id_properties_id_fk" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "property_highlights" ADD CONSTRAINT "property_highlights_property_id_properties_id_fk" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "property_images" ADD CONSTRAINT "property_images_property_id_properties_id_fk" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "properties_country_idx" ON "properties" USING btree ("country_code");--> statement-breakpoint
CREATE INDEX "properties_asset_class_idx" ON "properties" USING btree ("asset_class_id");--> statement-breakpoint
CREATE INDEX "properties_status_idx" ON "properties" USING btree ("listing_status");--> statement-breakpoint
CREATE UNIQUE INDEX "property_highlights_order_idx" ON "property_highlights" USING btree ("property_id","display_order");--> statement-breakpoint
CREATE UNIQUE INDEX "property_images_order_idx" ON "property_images" USING btree ("property_id","display_order");