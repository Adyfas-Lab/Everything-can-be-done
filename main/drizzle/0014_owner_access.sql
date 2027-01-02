CREATE TABLE public.admin_owner (
 singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
 user_id uuid NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE RESTRICT,
 login_window timestamptz, login_count integer NOT NULL DEFAULT 0,
 mfa_window timestamptz, mfa_count integer NOT NULL DEFAULT 0
);
--> statement-breakpoint
ALTER TABLE public.admin_owner ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL ON public.admin_owner FROM PUBLIC, anon, authenticated;
