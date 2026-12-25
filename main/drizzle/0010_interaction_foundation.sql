ALTER TABLE "datasets" DROP CONSTRAINT IF EXISTS "datasets_kind_check";
ALTER TABLE "datasets" ADD CONSTRAINT "datasets_kind_check" CHECK ("kind" in ('raw', 'derived', 'records'));
--> statement-breakpoint
ALTER TABLE "canvas_components" DROP CONSTRAINT IF EXISTS "canvas_components_input_value_type";
ALTER TABLE "canvas_components" ADD CONSTRAINT "canvas_components_input_value_type" CHECK (
  "input_value" is null or jsonb_typeof("input_value") in ('number','string','boolean','object')
);
--> statement-breakpoint
ALTER TABLE "canvas_links" ADD COLUMN IF NOT EXISTS "relation_kind" text NOT NULL DEFAULT 'value';
ALTER TABLE "canvas_links" ADD COLUMN IF NOT EXISTS "config" jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE "canvas_links" DROP CONSTRAINT IF EXISTS "canvas_links_relation_kind_check";
ALTER TABLE "canvas_links" ADD CONSTRAINT "canvas_links_relation_kind_check" CHECK (
  "relation_kind" in ('value','record_field','dataset_feed')
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "canvas_forms" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "workspace_id" uuid NOT NULL REFERENCES "workspaces"("id") ON DELETE cascade,
  "canvas_id" uuid NOT NULL REFERENCES "canvases"("id") ON DELETE cascade,
  "title" text NOT NULL,
  "description" text,
  "submit_label" text NOT NULL DEFAULT 'Simpan',
  "created_by" uuid REFERENCES "profiles"("id") ON DELETE set null,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "canvas_forms_title_check" CHECK (length(trim("title")) > 0)
);
CREATE INDEX IF NOT EXISTS "canvas_forms_workspace_canvas_idx" ON "canvas_forms" ("workspace_id", "canvas_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "canvas_form_inputs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "workspace_id" uuid NOT NULL REFERENCES "workspaces"("id") ON DELETE cascade,
  "form_id" uuid NOT NULL REFERENCES "canvas_forms"("id") ON DELETE cascade,
  "input_component_id" uuid NOT NULL REFERENCES "canvas_components"("id") ON DELETE cascade,
  "position" integer NOT NULL DEFAULT 0,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "canvas_form_inputs_form_input_key" UNIQUE ("form_id", "input_component_id"),
  CONSTRAINT "canvas_form_inputs_single_form_key" UNIQUE ("input_component_id")
);
CREATE INDEX IF NOT EXISTS "canvas_form_inputs_workspace_idx" ON "canvas_form_inputs" ("workspace_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "canvas_form_submissions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "workspace_id" uuid NOT NULL REFERENCES "workspaces"("id") ON DELETE cascade,
  "form_id" uuid NOT NULL REFERENCES "canvas_forms"("id") ON DELETE cascade,
  "user_id" uuid NOT NULL REFERENCES "profiles"("id") ON DELETE cascade,
  "idempotency_key" text NOT NULL,
  "payload_hash" text NOT NULL,
  "result" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "canvas_form_submissions_idempotency_key" UNIQUE ("form_id", "idempotency_key")
);
CREATE INDEX IF NOT EXISTS "canvas_form_submissions_workspace_idx" ON "canvas_form_submissions" ("workspace_id");
--> statement-breakpoint
ALTER TABLE "canvas_forms" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "canvas_form_inputs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "canvas_form_submissions" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "canvas_forms_select_owner" ON "canvas_forms";
DROP POLICY IF EXISTS "canvas_forms_insert_owner" ON "canvas_forms";
DROP POLICY IF EXISTS "canvas_forms_update_owner" ON "canvas_forms";
DROP POLICY IF EXISTS "canvas_forms_delete_owner" ON "canvas_forms";
CREATE POLICY "canvas_forms_select_owner" ON "canvas_forms" FOR SELECT TO authenticated USING (public.is_workspace_owner(workspace_id));
CREATE POLICY "canvas_forms_insert_owner" ON "canvas_forms" FOR INSERT TO authenticated WITH CHECK (public.is_workspace_owner(workspace_id));
CREATE POLICY "canvas_forms_update_owner" ON "canvas_forms" FOR UPDATE TO authenticated USING (public.is_workspace_owner(workspace_id)) WITH CHECK (public.is_workspace_owner(workspace_id));
CREATE POLICY "canvas_forms_delete_owner" ON "canvas_forms" FOR DELETE TO authenticated USING (public.is_workspace_owner(workspace_id));
--> statement-breakpoint
DROP POLICY IF EXISTS "canvas_form_inputs_select_owner" ON "canvas_form_inputs";
DROP POLICY IF EXISTS "canvas_form_inputs_insert_owner" ON "canvas_form_inputs";
DROP POLICY IF EXISTS "canvas_form_inputs_update_owner" ON "canvas_form_inputs";
DROP POLICY IF EXISTS "canvas_form_inputs_delete_owner" ON "canvas_form_inputs";
CREATE POLICY "canvas_form_inputs_select_owner" ON "canvas_form_inputs" FOR SELECT TO authenticated USING (public.is_workspace_owner(workspace_id));
CREATE POLICY "canvas_form_inputs_insert_owner" ON "canvas_form_inputs" FOR INSERT TO authenticated WITH CHECK (public.is_workspace_owner(workspace_id));
CREATE POLICY "canvas_form_inputs_update_owner" ON "canvas_form_inputs" FOR UPDATE TO authenticated USING (public.is_workspace_owner(workspace_id)) WITH CHECK (public.is_workspace_owner(workspace_id));
CREATE POLICY "canvas_form_inputs_delete_owner" ON "canvas_form_inputs" FOR DELETE TO authenticated USING (public.is_workspace_owner(workspace_id));
--> statement-breakpoint
DROP POLICY IF EXISTS "canvas_form_submissions_select_owner" ON "canvas_form_submissions";
DROP POLICY IF EXISTS "canvas_form_submissions_insert_owner" ON "canvas_form_submissions";
DROP POLICY IF EXISTS "canvas_form_submissions_update_owner" ON "canvas_form_submissions";
DROP POLICY IF EXISTS "canvas_form_submissions_delete_owner" ON "canvas_form_submissions";
CREATE POLICY "canvas_form_submissions_select_owner" ON "canvas_form_submissions" FOR SELECT TO authenticated USING (public.is_workspace_owner(workspace_id));
CREATE POLICY "canvas_form_submissions_insert_owner" ON "canvas_form_submissions" FOR INSERT TO authenticated WITH CHECK (public.is_workspace_owner(workspace_id));
CREATE POLICY "canvas_form_submissions_update_owner" ON "canvas_form_submissions" FOR UPDATE TO authenticated USING (public.is_workspace_owner(workspace_id)) WITH CHECK (public.is_workspace_owner(workspace_id));
CREATE POLICY "canvas_form_submissions_delete_owner" ON "canvas_form_submissions" FOR DELETE TO authenticated USING (public.is_workspace_owner(workspace_id));
