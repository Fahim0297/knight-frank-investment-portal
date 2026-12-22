ALTER TYPE "public"."audit_event_type" ADD VALUE 'interest_registered';--> statement-breakpoint
CREATE TABLE "interest_registrations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"property_id" uuid NOT NULL,
	"status" "enquiry_status" DEFAULT 'new' NOT NULL,
	"registered_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TYPE "public"."assistant_engine" RENAME VALUE 'claude' TO 'language_model';--> statement-breakpoint
ALTER TABLE "assistant_queries" ADD COLUMN "model" text;--> statement-breakpoint
ALTER TABLE "interest_registrations" ADD CONSTRAINT "interest_registrations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interest_registrations" ADD CONSTRAINT "interest_registrations_property_id_properties_id_fk" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "interest_registrations_user_property_idx" ON "interest_registrations" USING btree ("user_id","property_id");--> statement-breakpoint
CREATE INDEX "interest_registrations_property_idx" ON "interest_registrations" USING btree ("property_id");--> statement-breakpoint
CREATE INDEX "interest_registrations_status_idx" ON "interest_registrations" USING btree ("status","registered_at");--> statement-breakpoint
ALTER TABLE "assistant_queries" ADD CONSTRAINT "assistant_queries_model_matches_engine" CHECK (("assistant_queries"."engine" = 'language_model') = ("assistant_queries"."model" is not null));--> statement-breakpoint
COMMENT ON TABLE "interest_registrations" IS 'Leads: investors who registered interest in a property without signing a confidentiality agreement. One per investor and property; status is updated by the team.';--> statement-breakpoint
COMMENT ON COLUMN "assistant_queries"."engine" IS 'rules: built-in language understanding; language_model: an open model reached through an OpenAI-compatible API, used only when one is configured.';--> statement-breakpoint
COMMENT ON COLUMN "assistant_queries"."model" IS 'The language model that read the question, e.g. openai/gpt-oss-20b. Empty when the built-in rules did.';
