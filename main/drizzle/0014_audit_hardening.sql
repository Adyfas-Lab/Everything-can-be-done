DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'canvas_forms_workspace_id_id_key'
  ) THEN
    ALTER TABLE canvas_forms
      ADD CONSTRAINT canvas_forms_workspace_id_id_key UNIQUE (workspace_id, id);
  END IF;
END $$;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'canvas_form_submissions_workspace_form_fk'
  ) THEN
    ALTER TABLE canvas_form_submissions
      ADD CONSTRAINT canvas_form_submissions_workspace_form_fk
      FOREIGN KEY (workspace_id, form_id)
      REFERENCES canvas_forms (workspace_id, id)
      ON DELETE CASCADE;
  END IF;
END $$;
--> statement-breakpoint
ALTER TABLE canvas_form_submissions
  DROP CONSTRAINT IF EXISTS canvas_form_submissions_idempotency_key;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS canvas_form_submissions_workspace_form_idempotency_idx
  ON canvas_form_submissions (workspace_id, form_id, idempotency_key);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS sales_rows_file_idx ON sales_rows (file_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS income_rows_file_idx ON income_rows (file_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS files_thread_idx ON files (thread_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS tool_traces_thread_idx ON tool_traces (thread_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS pending_actions_thread_idx ON pending_actions (thread_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS messages_run_idx ON messages (run_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS canvas_form_submissions_user_idx ON canvas_form_submissions (user_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS limit_audit_log_changed_by_idx ON limit_audit_log (changed_by);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS agent_runs_thread_idx ON agent_runs (thread_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS datasets_source_file_ids_gin_idx ON datasets USING gin (source_file_ids);
