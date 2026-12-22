CREATE TYPE "public"."assistant_engine" AS ENUM('rules', 'claude');--> statement-breakpoint
CREATE TABLE "assistant_queries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"message" text NOT NULL,
	"engine" "assistant_engine" NOT NULL,
	"search_href" text NOT NULL,
	"result_count" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "assistant_queries_message_length" CHECK (char_length("assistant_queries"."message") between 1 and 500)
);
--> statement-breakpoint
ALTER TABLE "assistant_queries" ADD CONSTRAINT "assistant_queries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "assistant_queries_user_idx" ON "assistant_queries" USING btree ("user_id","created_at");--> statement-breakpoint
COMMENT ON TABLE "assistant_queries" IS 'Questions asked of the investment assistant, with the portal search each became and how many listings matched. Feeds recent searches and recommendations.';--> statement-breakpoint
COMMENT ON COLUMN "assistant_queries"."engine" IS 'rules: built-in language understanding; claude: Anthropic model, used only when an API key is configured.';
