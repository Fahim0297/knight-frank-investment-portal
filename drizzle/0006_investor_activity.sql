CREATE TYPE "public"."contact_method" AS ENUM('email', 'phone');--> statement-breakpoint
CREATE TYPE "public"."enquiry_status" AS ENUM('new', 'in_progress', 'closed');--> statement-breakpoint
CREATE TYPE "public"."enquiry_topic" AS ENUM('further_information', 'arrange_call', 'arrange_viewing', 'pricing_and_terms');--> statement-breakpoint
ALTER TYPE "public"."audit_event_type" ADD VALUE 'nda_signed';--> statement-breakpoint
ALTER TYPE "public"."audit_event_type" ADD VALUE 'im_downloaded';--> statement-breakpoint
ALTER TYPE "public"."audit_event_type" ADD VALUE 'enquiry_sent';--> statement-breakpoint
CREATE TABLE "enquiries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"property_id" uuid,
	"topic" "enquiry_topic" NOT NULL,
	"contact_method" "contact_method" NOT NULL,
	"phone" text,
	"message" text NOT NULL,
	"status" "enquiry_status" DEFAULT 'new' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "enquiries_phone_when_needed" CHECK ("enquiries"."contact_method" = 'email' or "enquiries"."phone" is not null),
	CONSTRAINT "enquiries_message_length" CHECK (char_length("enquiries"."message") between 1 and 2000)
);
--> statement-breakpoint
CREATE TABLE "im_downloads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"property_id" uuid NOT NULL,
	"downloaded_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "nda_agreements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"property_id" uuid NOT NULL,
	"signed_name" text NOT NULL,
	"company" text,
	"terms_version" text NOT NULL,
	"agreed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "nda_agreements_signed_name_length" CHECK (char_length("nda_agreements"."signed_name") between 2 and 120)
);
--> statement-breakpoint
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_property_id_properties_id_fk" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "im_downloads" ADD CONSTRAINT "im_downloads_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "im_downloads" ADD CONSTRAINT "im_downloads_property_id_properties_id_fk" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nda_agreements" ADD CONSTRAINT "nda_agreements_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nda_agreements" ADD CONSTRAINT "nda_agreements_property_id_properties_id_fk" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "enquiries_status_idx" ON "enquiries" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "enquiries_user_idx" ON "enquiries" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "im_downloads_user_idx" ON "im_downloads" USING btree ("user_id","downloaded_at");--> statement-breakpoint
CREATE INDEX "im_downloads_property_idx" ON "im_downloads" USING btree ("property_id");--> statement-breakpoint
CREATE UNIQUE INDEX "nda_agreements_user_property_idx" ON "nda_agreements" USING btree ("user_id","property_id");--> statement-breakpoint
COMMENT ON TABLE "nda_agreements" IS 'Confidentiality agreements accepted in the portal: one per investor and property. Each unlocks that property''s Investment Memorandum.';--> statement-breakpoint
COMMENT ON COLUMN "nda_agreements"."signed_name" IS 'Name the investor typed as their signature.';--> statement-breakpoint
COMMENT ON COLUMN "nda_agreements"."terms_version" IS 'Version of the confidentiality terms shown at the time.';--> statement-breakpoint
COMMENT ON TABLE "im_downloads" IS 'Each Investment Memorandum download, for the investor''s activity and the Knight Frank team.';--> statement-breakpoint
COMMENT ON TABLE "enquiries" IS 'Requests to speak to Knight Frank, optionally about one property. Status is updated by the team.';
