CREATE TABLE IF NOT EXISTS "public"."stt_settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"groq_api_key_enc" text,
	"vps_api_key_enc" text,
	"vps_url" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid REFERENCES "public"."profiles"("id") ON DELETE SET NULL,
	CONSTRAINT "stt_settings_singleton_check" CHECK ("id" = 1)
);
