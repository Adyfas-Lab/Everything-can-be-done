ALTER TABLE public.stt_settings ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL ON TABLE public.stt_settings FROM PUBLIC, anon, authenticated;
