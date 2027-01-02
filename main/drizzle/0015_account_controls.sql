ALTER TABLE public.user_limits
  ADD COLUMN unlimited boolean NOT NULL DEFAULT false,
  ADD COLUMN sessions_revoked_at timestamptz;
--> statement-breakpoint
ALTER TABLE public.usage_daily
  ADD COLUMN exempt_in bigint NOT NULL DEFAULT 0,
  ADD COLUMN exempt_out bigint NOT NULL DEFAULT 0,
  ADD COLUMN exempt_runs integer NOT NULL DEFAULT 0,
  ADD COLUMN pending_in bigint NOT NULL DEFAULT 0,
  ADD COLUMN pending_out bigint NOT NULL DEFAULT 0;
