ALTER TABLE "public"."stt_settings" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "public"."stt_settings" FROM anon, authenticated;
