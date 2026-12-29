ALTER TABLE canvases ADD COLUMN offset_x integer NOT NULL DEFAULT 0, ADD COLUMN offset_y integer NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE TABLE archived_usage (
 user_id uuid REFERENCES profiles(id) ON DELETE CASCADE,
 day date, tokens_in bigint NOT NULL, tokens_out bigint NOT NULL,
 PRIMARY KEY(user_id,day)
);
--> statement-breakpoint
ALTER TABLE archived_usage ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE FUNCTION archive_deleted_usage() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO archived_usage VALUES (OLD.user_id,(OLD.started_at AT TIME ZONE 'Asia/Jakarta')::date,OLD.tokens_in,OLD.tokens_out)
 ON CONFLICT(user_id,day) DO UPDATE SET tokens_in=archived_usage.tokens_in+excluded.tokens_in,tokens_out=archived_usage.tokens_out+excluded.tokens_out;
 RETURN OLD;
END $$;
--> statement-breakpoint
CREATE TRIGGER retain_usage BEFORE DELETE ON agent_runs FOR EACH ROW EXECUTE FUNCTION archive_deleted_usage();
--> statement-breakpoint
CREATE TABLE chat_cleanup (
 user_id uuid REFERENCES profiles(id) ON DELETE CASCADE, kind text NOT NULL, target text NOT NULL, PRIMARY KEY(user_id,kind,target)
);
--> statement-breakpoint
ALTER TABLE chat_cleanup ENABLE ROW LEVEL SECURITY;
