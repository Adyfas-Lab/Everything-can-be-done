CREATE TABLE "agent_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"thread_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"mode" text NOT NULL,
	"model" text,
	"status" text NOT NULL,
	"tokens_in" integer DEFAULT 0 NOT NULL,
	"tokens_out" integer DEFAULT 0 NOT NULL,
	"error_code" text,
	"error_message" text,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	CONSTRAINT "agent_runs_mode_check" CHECK ("agent_runs"."mode" in ('message', 'resume')),
	CONSTRAINT "agent_runs_status_check" CHECK ("agent_runs"."status" in ('running', 'completed', 'interrupted', 'failed', 'quota_exceeded', 'cancelled')),
	CONSTRAINT "agent_runs_tokens_in_check" CHECK ("agent_runs"."tokens_in" >= 0),
	CONSTRAINT "agent_runs_tokens_out_check" CHECK ("agent_runs"."tokens_out" >= 0)
);
--> statement-breakpoint
CREATE TABLE "approval_decisions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"action_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"decided_by" uuid NOT NULL,
	"decision" text NOT NULL,
	"final_parameters" jsonb,
	"note" text,
	"decided_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "approval_decisions_action_id_unique" UNIQUE("action_id"),
	CONSTRAINT "approval_decisions_decision_check" CHECK ("approval_decisions"."decision" in ('setuju', 'ubah', 'tolak'))
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"actor" text NOT NULL,
	"actor_id" uuid,
	"action" text NOT NULL,
	"target" text NOT NULL,
	"before_value" jsonb,
	"after_value" jsonb,
	"ref_action_id" uuid,
	"undo_snapshot" jsonb,
	"undo_of_audit_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "audit_logs_undo_of_audit_id_unique" UNIQUE("undo_of_audit_id"),
	CONSTRAINT "audit_logs_actor_check" CHECK ("audit_logs"."actor" in ('agen', 'user', 'sistem')),
	CONSTRAINT "audit_logs_undo_self_check" CHECK ("audit_logs"."undo_of_audit_id" is null or "audit_logs"."undo_of_audit_id" <> "audit_logs"."id")
);
--> statement-breakpoint
CREATE TABLE "canvas_widgets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"canvas_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"widget_key" text NOT NULL,
	"section" text NOT NULL,
	"type" text NOT NULL,
	"title" text NOT NULL,
	"source_key" text NOT NULL,
	"options" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "canvas_widgets_canvas_id_widget_key_key" UNIQUE("canvas_id","widget_key"),
	CONSTRAINT "canvas_widgets_widget_key_check" CHECK (length(trim("canvas_widgets"."widget_key")) > 0),
	CONSTRAINT "canvas_widgets_section_check" CHECK ("canvas_widgets"."section" in ('estimasi', 'sudah_pasti', 'perlu_ditindak')),
	CONSTRAINT "canvas_widgets_type_check" CHECK ("canvas_widgets"."type" in ('kartu', 'tabel', 'grafik_batang', 'usulan')),
	CONSTRAINT "canvas_widgets_source_key_check" CHECK (length(trim("canvas_widgets"."source_key")) > 0),
	CONSTRAINT "canvas_widgets_position_check" CHECK ("canvas_widgets"."position" >= 0)
);
--> statement-breakpoint
CREATE TABLE "canvases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" text DEFAULT 'Utama' NOT NULL,
	"template_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "canvases_workspace_id_unique" UNIQUE("workspace_id"),
	CONSTRAINT "canvases_template_id_check" CHECK ("canvases"."template_id" in ('estimasi_laba', 'rekonsiliasi_income', 'strategi_harga', 'ringkasan_eksekutif'))
);
--> statement-breakpoint
CREATE TABLE "datasets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"version" integer NOT NULL,
	"source_file_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"parameters" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"payload" jsonb NOT NULL,
	"is_active" boolean DEFAULT false NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "datasets_workspace_id_kind_version_key" UNIQUE("workspace_id","kind","version"),
	CONSTRAINT "datasets_kind_check" CHECK ("datasets"."kind" in ('estimasi', 'rekonsiliasi', 'strategi_harga', 'ringkasan_eksekutif')),
	CONSTRAINT "datasets_version_check" CHECK ("datasets"."version" >= 1)
);
--> statement-breakpoint
CREATE TABLE "drafts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"target" text NOT NULL,
	"content" text NOT NULL,
	"archived" boolean DEFAULT false NOT NULL,
	"source_action_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fee_rules" (
	"workspace_id" uuid PRIMARY KEY NOT NULL,
	"channel" text DEFAULT 'Marketplace Default' NOT NULL,
	"fee_percent" numeric(5, 2) DEFAULT '8' NOT NULL,
	"fixed_fee" numeric(14, 2) DEFAULT '0' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fee_rules_percent_check" CHECK ("fee_rules"."fee_percent" >= 0 and "fee_rules"."fee_percent" <= 80),
	CONSTRAINT "fee_rules_fixed_fee_check" CHECK ("fee_rules"."fixed_fee" >= 0)
);
--> statement-breakpoint
CREATE TABLE "file_mappings" (
	"file_id" uuid PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"mapping" jsonb NOT NULL,
	"confirmed_by" uuid,
	"confirmed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"mime_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"storage_path" text NOT NULL,
	"sha256" text NOT NULL,
	"row_count" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'terunggah' NOT NULL,
	"headers" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"column_profile" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"masked_sample" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"duplicate_rows_removed" integer DEFAULT 0 NOT NULL,
	"conflict_rows" integer DEFAULT 0 NOT NULL,
	"uploaded_by" uuid NOT NULL,
	"uploaded_at" timestamp with time zone DEFAULT now() NOT NULL,
	"confirmed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "files_storage_path_unique" UNIQUE("storage_path"),
	CONSTRAINT "files_workspace_id_sha256_key" UNIQUE("workspace_id","sha256"),
	CONSTRAINT "files_kind_check" CHECK ("files"."kind" in ('penjualan', 'income')),
	CONSTRAINT "files_size_bytes_check" CHECK ("files"."size_bytes" > 0 and "files"."size_bytes" <= 5242880),
	CONSTRAINT "files_sha256_check" CHECK ("files"."sha256" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "files_row_count_check" CHECK ("files"."row_count" >= 0 and "files"."row_count" <= 5000),
	CONSTRAINT "files_status_check" CHECK ("files"."status" in ('terunggah', 'terpetakan')),
	CONSTRAINT "files_duplicate_rows_removed_check" CHECK ("files"."duplicate_rows_removed" >= 0),
	CONSTRAINT "files_conflict_rows_check" CHECK ("files"."conflict_rows" >= 0)
);
--> statement-breakpoint
CREATE TABLE "income_rows" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"file_id" uuid NOT NULL,
	"source_row_index" integer NOT NULL,
	"order_id" text NOT NULL,
	"net_amount" numeric(14, 2) NOT NULL,
	"total_deduction" numeric(14, 2),
	"payout_date" date NOT NULL,
	"is_refund" boolean DEFAULT false NOT NULL,
	"row_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "income_rows_file_id_source_row_index_key" UNIQUE("file_id","source_row_index"),
	CONSTRAINT "income_rows_source_row_index_check" CHECK ("income_rows"."source_row_index" >= 1),
	CONSTRAINT "income_rows_total_deduction_check" CHECK ("income_rows"."total_deduction" is null or "income_rows"."total_deduction" >= 0),
	CONSTRAINT "income_rows_row_hash_check" CHECK ("income_rows"."row_hash" ~ '^[0-9a-f]{16}$')
);
--> statement-breakpoint
CREATE TABLE "limit_audit_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"changed_by" uuid NOT NULL,
	"before_value" jsonb NOT NULL,
	"after_value" jsonb NOT NULL,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pending_actions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"thread_id" uuid,
	"kind" text NOT NULL,
	"target" text NOT NULL,
	"parameters" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"final_parameters" jsonb,
	"reason" text NOT NULL,
	"evidence" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"preview" text NOT NULL,
	"status" text DEFAULT 'diusulkan' NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"applied_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pending_actions_kind_check" CHECK ("pending_actions"."kind" in ('perbarui_tarif_potongan', 'usulkan_harga_baru', 'buat_draf_komplain')),
	CONSTRAINT "pending_actions_status_check" CHECK ("pending_actions"."status" in ('diusulkan', 'diterapkan', 'ditolak', 'dibatalkan'))
);
--> statement-breakpoint
CREATE TABLE "products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" text NOT NULL,
	"hpp" numeric(14, 2),
	"sale_price" numeric(14, 2) NOT NULL,
	"previous_price" numeric(14, 2),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "products_workspace_id_name_key" UNIQUE("workspace_id","name"),
	CONSTRAINT "products_name_check" CHECK (length(trim("products"."name")) > 0),
	CONSTRAINT "products_hpp_check" CHECK ("products"."hpp" is null or "products"."hpp" >= 0),
	CONSTRAINT "products_sale_price_check" CHECK ("products"."sale_price" >= 0),
	CONSTRAINT "products_previous_price_check" CHECK ("products"."previous_price" is null or "products"."previous_price" >= 0)
);
--> statement-breakpoint
CREATE TABLE "profiles" (
	"id" uuid PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"role" text DEFAULT 'user' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "profiles_role_check" CHECK ("profiles"."role" in ('user', 'admin'))
);
--> statement-breakpoint
CREATE TABLE "sales_rows" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"file_id" uuid NOT NULL,
	"source_row_index" integer NOT NULL,
	"order_id" text NOT NULL,
	"product" text NOT NULL,
	"qty" integer NOT NULL,
	"unit_price" numeric(14, 2) NOT NULL,
	"sale_date" date NOT NULL,
	"status" text NOT NULL,
	"row_hash" text NOT NULL,
	"is_duplicate" boolean DEFAULT false NOT NULL,
	"excluded" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sales_rows_file_id_source_row_index_key" UNIQUE("file_id","source_row_index"),
	CONSTRAINT "sales_rows_source_row_index_check" CHECK ("sales_rows"."source_row_index" >= 1),
	CONSTRAINT "sales_rows_qty_check" CHECK ("sales_rows"."qty" > 0),
	CONSTRAINT "sales_rows_unit_price_check" CHECK ("sales_rows"."unit_price" >= 0),
	CONSTRAINT "sales_rows_status_check" CHECK ("sales_rows"."status" in ('selesai', 'diproses', 'batal', 'retur')),
	CONSTRAINT "sales_rows_row_hash_check" CHECK ("sales_rows"."row_hash" ~ '^[0-9a-f]{16}$')
);
--> statement-breakpoint
CREATE TABLE "threads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"title" text DEFAULT 'Percakapan Baru' NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "threads_status_check" CHECK ("threads"."status" in ('active', 'archived'))
);
--> statement-breakpoint
CREATE TABLE "tool_traces" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"thread_id" uuid,
	"run_id" uuid NOT NULL,
	"trace_id" text NOT NULL,
	"tool_name" text NOT NULL,
	"args_summary" text DEFAULT '-' NOT NULL,
	"result_summary" text,
	"status" text NOT NULL,
	"duration_ms" integer,
	"error_message" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	CONSTRAINT "tool_traces_trace_id_unique" UNIQUE("trace_id"),
	CONSTRAINT "tool_traces_status_check" CHECK ("tool_traces"."status" in ('running', 'ok', 'rejected', 'error')),
	CONSTRAINT "tool_traces_duration_ms_check" CHECK ("tool_traces"."duration_ms" is null or "tool_traces"."duration_ms" >= 0)
);
--> statement-breakpoint
CREATE TABLE "usage_daily" (
	"user_id" uuid NOT NULL,
	"day" date NOT NULL,
	"tokens_in" bigint DEFAULT 0 NOT NULL,
	"tokens_out" bigint DEFAULT 0 NOT NULL,
	"runs" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "usage_daily_user_id_day_pk" PRIMARY KEY("user_id","day"),
	CONSTRAINT "usage_daily_tokens_in_check" CHECK ("usage_daily"."tokens_in" >= 0),
	CONSTRAINT "usage_daily_tokens_out_check" CHECK ("usage_daily"."tokens_out" >= 0),
	CONSTRAINT "usage_daily_runs_check" CHECK ("usage_daily"."runs" >= 0)
);
--> statement-breakpoint
CREATE TABLE "user_answers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"thread_id" uuid NOT NULL,
	"question_id" text NOT NULL,
	"field" text NOT NULL,
	"answer" jsonb NOT NULL,
	"answered_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_answers_thread_id_question_id_key" UNIQUE("thread_id","question_id")
);
--> statement-breakpoint
CREATE TABLE "user_limits" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"daily_tokens" integer DEFAULT 20000 NOT NULL,
	"monthly_tokens" integer DEFAULT 200000 NOT NULL,
	"daily_runs" integer DEFAULT 50 NOT NULL,
	"max_output_tokens" integer DEFAULT 320 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_limits_daily_tokens_check" CHECK ("user_limits"."daily_tokens" >= 0),
	CONSTRAINT "user_limits_monthly_tokens_check" CHECK ("user_limits"."monthly_tokens" >= 0),
	CONSTRAINT "user_limits_daily_runs_check" CHECK ("user_limits"."daily_runs" >= 0),
	CONSTRAINT "user_limits_max_output_tokens_check" CHECK ("user_limits"."max_output_tokens" between 16 and 4096)
);
--> statement-breakpoint
CREATE TABLE "workspaces" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"name" text DEFAULT 'Workspace Saya' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "workspaces_owner_id_unique" UNIQUE("owner_id"),
	CONSTRAINT "workspaces_name_check" CHECK (length(trim("workspaces"."name")) > 0)
);
--> statement-breakpoint
ALTER TABLE "agent_runs" ADD CONSTRAINT "agent_runs_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_runs" ADD CONSTRAINT "agent_runs_thread_id_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."threads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_runs" ADD CONSTRAINT "agent_runs_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "approval_decisions" ADD CONSTRAINT "approval_decisions_action_id_pending_actions_id_fk" FOREIGN KEY ("action_id") REFERENCES "public"."pending_actions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "approval_decisions" ADD CONSTRAINT "approval_decisions_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "approval_decisions" ADD CONSTRAINT "approval_decisions_decided_by_profiles_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_profiles_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_ref_action_id_pending_actions_id_fk" FOREIGN KEY ("ref_action_id") REFERENCES "public"."pending_actions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_undo_of_audit_id_audit_logs_id_fk" FOREIGN KEY ("undo_of_audit_id") REFERENCES "public"."audit_logs"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "canvas_widgets" ADD CONSTRAINT "canvas_widgets_canvas_id_canvases_id_fk" FOREIGN KEY ("canvas_id") REFERENCES "public"."canvases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "canvas_widgets" ADD CONSTRAINT "canvas_widgets_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "canvases" ADD CONSTRAINT "canvases_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "datasets" ADD CONSTRAINT "datasets_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "datasets" ADD CONSTRAINT "datasets_created_by_profiles_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "drafts" ADD CONSTRAINT "drafts_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "drafts" ADD CONSTRAINT "drafts_source_action_id_pending_actions_id_fk" FOREIGN KEY ("source_action_id") REFERENCES "public"."pending_actions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_rules" ADD CONSTRAINT "fee_rules_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "file_mappings" ADD CONSTRAINT "file_mappings_file_id_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."files"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "file_mappings" ADD CONSTRAINT "file_mappings_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "file_mappings" ADD CONSTRAINT "file_mappings_confirmed_by_profiles_id_fk" FOREIGN KEY ("confirmed_by") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_uploaded_by_profiles_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "income_rows" ADD CONSTRAINT "income_rows_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "income_rows" ADD CONSTRAINT "income_rows_file_id_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."files"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "limit_audit_log" ADD CONSTRAINT "limit_audit_log_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "limit_audit_log" ADD CONSTRAINT "limit_audit_log_changed_by_profiles_id_fk" FOREIGN KEY ("changed_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pending_actions" ADD CONSTRAINT "pending_actions_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pending_actions" ADD CONSTRAINT "pending_actions_thread_id_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."threads"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_id_users_id_fk" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_rows" ADD CONSTRAINT "sales_rows_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_rows" ADD CONSTRAINT "sales_rows_file_id_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."files"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "threads" ADD CONSTRAINT "threads_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tool_traces" ADD CONSTRAINT "tool_traces_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tool_traces" ADD CONSTRAINT "tool_traces_thread_id_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."threads"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tool_traces" ADD CONSTRAINT "tool_traces_run_id_agent_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."agent_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usage_daily" ADD CONSTRAINT "usage_daily_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_answers" ADD CONSTRAINT "user_answers_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_answers" ADD CONSTRAINT "user_answers_thread_id_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."threads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_answers" ADD CONSTRAINT "user_answers_answered_by_profiles_id_fk" FOREIGN KEY ("answered_by") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_limits" ADD CONSTRAINT "user_limits_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_limits" ADD CONSTRAINT "user_limits_updated_by_profiles_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspaces" ADD CONSTRAINT "workspaces_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "auth"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "agent_runs_one_running_per_thread" ON "agent_runs" USING btree ("thread_id") WHERE "agent_runs"."status" = 'running';--> statement-breakpoint
CREATE INDEX "agent_runs_workspace_idx" ON "agent_runs" USING btree ("workspace_id","started_at" desc);--> statement-breakpoint
CREATE INDEX "agent_runs_user_idx" ON "agent_runs" USING btree ("user_id","started_at" desc);--> statement-breakpoint
CREATE INDEX "approval_decisions_workspace_idx" ON "approval_decisions" USING btree ("workspace_id","decided_at" desc);--> statement-breakpoint
CREATE INDEX "audit_logs_workspace_idx" ON "audit_logs" USING btree ("workspace_id","created_at" desc);--> statement-breakpoint
CREATE INDEX "audit_logs_action_idx" ON "audit_logs" USING btree ("workspace_id","ref_action_id");--> statement-breakpoint
CREATE INDEX "canvas_widgets_order_idx" ON "canvas_widgets" USING btree ("workspace_id","canvas_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "datasets_one_active_per_kind" ON "datasets" USING btree ("workspace_id","kind") WHERE "datasets"."is_active" = true;--> statement-breakpoint
CREATE INDEX "datasets_workspace_idx" ON "datasets" USING btree ("workspace_id","kind","version" desc);--> statement-breakpoint
CREATE INDEX "drafts_workspace_idx" ON "drafts" USING btree ("workspace_id","archived","created_at" desc);--> statement-breakpoint
CREATE INDEX "file_mappings_workspace_idx" ON "file_mappings" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "files_workspace_idx" ON "files" USING btree ("workspace_id","uploaded_at" desc);--> statement-breakpoint
CREATE INDEX "income_rows_workspace_idx" ON "income_rows" USING btree ("workspace_id","order_id");--> statement-breakpoint
CREATE INDEX "limit_audit_log_user_idx" ON "limit_audit_log" USING btree ("user_id","created_at" desc);--> statement-breakpoint
CREATE UNIQUE INDEX "pending_actions_one_open_per_target" ON "pending_actions" USING btree ("workspace_id","kind","target") WHERE "pending_actions"."status" = 'diusulkan';--> statement-breakpoint
CREATE INDEX "pending_actions_workspace_idx" ON "pending_actions" USING btree ("workspace_id","status","created_at" desc);--> statement-breakpoint
CREATE INDEX "products_workspace_idx" ON "products" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "sales_rows_workspace_idx" ON "sales_rows" USING btree ("workspace_id","excluded");--> statement-breakpoint
CREATE INDEX "sales_rows_order_idx" ON "sales_rows" USING btree ("workspace_id","order_id");--> statement-breakpoint
CREATE INDEX "sales_rows_product_idx" ON "sales_rows" USING btree ("workspace_id","product");--> statement-breakpoint
CREATE INDEX "threads_workspace_idx" ON "threads" USING btree ("workspace_id","updated_at" desc);--> statement-breakpoint
CREATE INDEX "tool_traces_run_idx" ON "tool_traces" USING btree ("run_id");--> statement-breakpoint
CREATE INDEX "tool_traces_workspace_idx" ON "tool_traces" USING btree ("workspace_id","created_at" desc);--> statement-breakpoint
CREATE INDEX "usage_daily_day_idx" ON "usage_daily" USING btree ("day");--> statement-breakpoint
CREATE INDEX "user_answers_thread_idx" ON "user_answers" USING btree ("thread_id","created_at");