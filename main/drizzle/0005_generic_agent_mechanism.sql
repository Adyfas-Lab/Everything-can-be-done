DELETE FROM "datasets" WHERE "kind" NOT IN ('raw', 'derived');
--> statement-breakpoint
CREATE TABLE "canvas_revisions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"canvas_id" uuid,
	"revision" integer NOT NULL,
	"snapshot" jsonb NOT NULL,
	"actor" text DEFAULT 'agent' NOT NULL,
	"run_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "canvas_revisions_revision_check" CHECK ("canvas_revisions"."revision" >= 1),
	CONSTRAINT "canvas_revisions_actor_check" CHECK ("canvas_revisions"."actor" in ('agent', 'user', 'system'))
);

--> statement-breakpoint
CREATE TABLE "dataset_rows" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"dataset_id" uuid NOT NULL,
	"row_index" integer NOT NULL,
	"data" jsonb NOT NULL,
	CONSTRAINT "dataset_rows_dataset_row_index_key" UNIQUE("dataset_id","row_index"),
	CONSTRAINT "dataset_rows_row_index_check" CHECK ("dataset_rows"."row_index" >= 0)
);

--> statement-breakpoint
CREATE TABLE "messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"thread_id" uuid NOT NULL,
	"run_id" uuid,
	"role" text NOT NULL,
	"content" text NOT NULL,
	"attachments" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "messages_role_check" CHECK ("messages"."role" in ('user', 'assistant', 'system', 'decision'))
);

--> statement-breakpoint
CREATE TABLE "recipes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"thread_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"spec" jsonb NOT NULL,
	"output_columns" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_by" text DEFAULT 'agent' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "recipes_thread_name_version_key" UNIQUE("thread_id","name","version"),
	CONSTRAINT "recipes_name_check" CHECK (length(trim("recipes"."name")) > 0),
	CONSTRAINT "recipes_version_check" CHECK ("recipes"."version" >= 1),
	CONSTRAINT "recipes_created_by_check" CHECK ("recipes"."created_by" in ('agent', 'user'))
);

--> statement-breakpoint
ALTER TABLE "datasets" DROP CONSTRAINT "datasets_workspace_id_kind_version_key";
--> statement-breakpoint
ALTER TABLE "agent_runs" DROP CONSTRAINT "agent_runs_status_check";
--> statement-breakpoint
ALTER TABLE "datasets" DROP CONSTRAINT "datasets_kind_check";
--> statement-breakpoint
ALTER TABLE "files" DROP CONSTRAINT "files_kind_check";
--> statement-breakpoint
DROP INDEX "datasets_one_active_per_kind";
--> statement-breakpoint
ALTER TABLE "canvases" ALTER COLUMN "name" SET DEFAULT 'Main';
--> statement-breakpoint
ALTER TABLE "datasets" ALTER COLUMN "payload" SET DEFAULT '{}'::jsonb;
--> statement-breakpoint
ALTER TABLE "datasets" ALTER COLUMN "is_active" SET DEFAULT true;
--> statement-breakpoint
ALTER TABLE "agent_runs" ADD COLUMN "metrics" jsonb DEFAULT '{}'::jsonb NOT NULL;
--> statement-breakpoint
ALTER TABLE "canvas_components" ADD COLUMN "dataset_id" uuid;
--> statement-breakpoint
ALTER TABLE "canvas_components" ADD COLUMN "dataset_version" integer;
--> statement-breakpoint
ALTER TABLE "canvas_components" ADD COLUMN "mapping" jsonb DEFAULT '{}'::jsonb NOT NULL;
--> statement-breakpoint
ALTER TABLE "canvas_components" ADD COLUMN "provenance" jsonb DEFAULT '{}'::jsonb NOT NULL;
--> statement-breakpoint
ALTER TABLE "datasets" ADD COLUMN "thread_id" uuid;
--> statement-breakpoint
ALTER TABLE "datasets" ADD COLUMN "name" text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE "datasets" ADD COLUMN "columns" jsonb DEFAULT '[]'::jsonb NOT NULL;
--> statement-breakpoint
ALTER TABLE "datasets" ADD COLUMN "row_count" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "datasets" ADD COLUMN "provenance" jsonb DEFAULT '{}'::jsonb NOT NULL;
--> statement-breakpoint
ALTER TABLE "datasets" ADD COLUMN "content_hash" text;
--> statement-breakpoint
ALTER TABLE "datasets" ADD COLUMN "created_by_role" text DEFAULT 'agent' NOT NULL;
--> statement-breakpoint
ALTER TABLE "files" ADD COLUMN "thread_id" uuid;
--> statement-breakpoint
ALTER TABLE "canvas_revisions" ADD CONSTRAINT "canvas_revisions_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "canvas_revisions" ADD CONSTRAINT "canvas_revisions_canvas_id_canvases_id_fk" FOREIGN KEY ("canvas_id") REFERENCES "public"."canvases"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "dataset_rows" ADD CONSTRAINT "dataset_rows_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "dataset_rows" ADD CONSTRAINT "dataset_rows_dataset_id_datasets_id_fk" FOREIGN KEY ("dataset_id") REFERENCES "public"."datasets"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_thread_id_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."threads"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_run_id_agent_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."agent_runs"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "recipes" ADD CONSTRAINT "recipes_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "recipes" ADD CONSTRAINT "recipes_thread_id_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."threads"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "canvas_revisions_workspace_idx" ON "canvas_revisions" USING btree ("workspace_id","created_at" desc);
--> statement-breakpoint
CREATE INDEX "canvas_revisions_canvas_idx" ON "canvas_revisions" USING btree ("canvas_id","revision" desc);
--> statement-breakpoint
CREATE INDEX "dataset_rows_workspace_idx" ON "dataset_rows" USING btree ("workspace_id");
--> statement-breakpoint
CREATE INDEX "messages_thread_created_idx" ON "messages" USING btree ("thread_id","created_at");
--> statement-breakpoint
CREATE INDEX "messages_workspace_idx" ON "messages" USING btree ("workspace_id");
--> statement-breakpoint
CREATE INDEX "recipes_workspace_thread_idx" ON "recipes" USING btree ("workspace_id","thread_id");
--> statement-breakpoint
ALTER TABLE "canvas_components" ADD CONSTRAINT "canvas_components_dataset_id_datasets_id_fk" FOREIGN KEY ("dataset_id") REFERENCES "public"."datasets"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "datasets" ADD CONSTRAINT "datasets_thread_id_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."threads"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_thread_id_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."threads"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "canvas_components_dataset_idx" ON "canvas_components" USING btree ("dataset_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "datasets_thread_name_version_key" ON "datasets" USING btree ("thread_id","name","version") WHERE "datasets"."thread_id" is not null;
--> statement-breakpoint
CREATE INDEX "datasets_thread_idx" ON "datasets" USING btree ("workspace_id","thread_id","name","version" desc);
--> statement-breakpoint
ALTER TABLE "agent_runs" ADD CONSTRAINT "agent_runs_status_check" CHECK ("agent_runs"."status" in ('running', 'completed', 'interrupted', 'partial', 'failed', 'quota_exceeded', 'cancelled'));
--> statement-breakpoint
ALTER TABLE "datasets" ADD CONSTRAINT "datasets_row_count_check" CHECK ("datasets"."row_count" >= 0);
--> statement-breakpoint
ALTER TABLE "datasets" ADD CONSTRAINT "datasets_created_by_role_check" CHECK ("datasets"."created_by_role" in ('user', 'agent'));
--> statement-breakpoint
ALTER TABLE "datasets" ADD CONSTRAINT "datasets_kind_check" CHECK ("datasets"."kind" in ('raw', 'derived'));
--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_kind_check" CHECK ("files"."kind" in ('generic', 'penjualan', 'income'));
