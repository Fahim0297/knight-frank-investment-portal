ALTER TABLE "countries" ADD COLUMN "numeric_code" char(3);--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "preferred_currency" char(3) DEFAULT 'GBP';--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_preferred_currency_currencies_code_fk" FOREIGN KEY ("preferred_currency") REFERENCES "public"."currencies"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "countries" ADD CONSTRAINT "countries_numeric_code_unique" UNIQUE("numeric_code");--> statement-breakpoint
COMMENT ON COLUMN "countries"."numeric_code" IS 'ISO 3166-1 numeric code, used to match the country to its shape on the world map.';--> statement-breakpoint
COMMENT ON COLUMN "users"."preferred_currency" IS 'Currency prices are shown in. Null shows each listing in its own currency.';
