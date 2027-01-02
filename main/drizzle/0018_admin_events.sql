CREATE TABLE public.admin_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 actor uuid NOT NULL REFERENCES public.admin_owner(user_id),
 event text NOT NULL CHECK(event IN ('mfa','confirm','stt','cleanup','reset','control','limits')),
 success boolean NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX admin_events_time ON public.admin_events(created_at DESC);
ALTER TABLE public.admin_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.admin_events FROM PUBLIC,anon,authenticated;
--> statement-breakpoint
CREATE FUNCTION public.reject_admin_event_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 RAISE EXCEPTION 'Immutable admin event';
END $$;
CREATE TRIGGER immutable_admin_events BEFORE UPDATE OR DELETE ON public.admin_events
 FOR EACH ROW EXECUTE FUNCTION public.reject_admin_event_change();
--> statement-breakpoint
-- Do not capture credentials, endpoints or provider responses.
CREATE FUNCTION public.audit_stt_change() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 INSERT INTO public.admin_events(actor,event,success) VALUES(NEW.updated_by,'stt',true);
 RETURN NEW;
END $$;
CREATE TRIGGER audit_stt_change AFTER INSERT OR UPDATE OF groq_api_key_enc,vps_api_key_enc,vps_url
 ON public.stt_settings FOR EACH ROW EXECUTE FUNCTION public.audit_stt_change();
