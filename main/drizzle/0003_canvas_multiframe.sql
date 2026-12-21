CREATE TABLE "canvas_components" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"canvas_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"component_type" text NOT NULL,
	"title" text NOT NULL,
	"source_key" text,
	"props" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"input_value" jsonb,
	"position" integer DEFAULT 0 NOT NULL,
	"size" text DEFAULT 'setengah' NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "canvas_components_type_check" CHECK ("canvas_components"."component_type" in ('metric_card','table','bar_chart','line_chart','comparison','finding_list','insight','action_proposal','source_detail','input_field')),
	CONSTRAINT "canvas_components_title_check" CHECK (length(trim("canvas_components"."title")) > 0),
	CONSTRAINT "canvas_components_source_check" CHECK ("canvas_components"."source_key" is null or length(trim("canvas_components"."source_key")) > 0),
	CONSTRAINT "canvas_components_input_only" CHECK ("canvas_components"."component_type" = 'input_field' or "canvas_components"."input_value" is null),
	CONSTRAINT "canvas_components_input_value_type" CHECK ("canvas_components"."input_value" is null or jsonb_typeof("canvas_components"."input_value") in ('number','string')),
	CONSTRAINT "canvas_components_position_check" CHECK ("canvas_components"."position" >= 0),
	CONSTRAINT "canvas_components_size_check" CHECK ("canvas_components"."size" in ('penuh','setengah','sepertiga'))
);
--> statement-breakpoint
CREATE TABLE "canvas_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"source_component_id" uuid NOT NULL,
	"source_port" text NOT NULL,
	"target_component_id" uuid NOT NULL,
	"target_port" text NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "canvas_links_unique_edge" UNIQUE("source_component_id","source_port","target_component_id","target_port"),
	CONSTRAINT "canvas_links_one_incoming" UNIQUE("target_component_id","target_port"),
	CONSTRAINT "canvas_links_ports_check" CHECK (length(trim("canvas_links"."source_port")) > 0 and length(trim("canvas_links"."target_port")) > 0),
	CONSTRAINT "canvas_links_no_self" CHECK ("canvas_links"."source_component_id" <> "canvas_links"."target_component_id")
);
--> statement-breakpoint
ALTER TABLE "canvases" DROP CONSTRAINT IF EXISTS "canvases_workspace_id_unique";
--> statement-breakpoint
ALTER TABLE "canvases" DROP CONSTRAINT IF EXISTS "canvases_template_id_check";
--> statement-breakpoint
ALTER TABLE "canvases" ADD COLUMN "description" text;
--> statement-breakpoint
ALTER TABLE "canvases" ADD COLUMN "position" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "canvases" ADD COLUMN "created_by" uuid;
--> statement-breakpoint
ALTER TABLE "canvas_components" ADD CONSTRAINT "canvas_components_canvas_id_canvases_id_fk" FOREIGN KEY ("canvas_id") REFERENCES "public"."canvases"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "canvas_components" ADD CONSTRAINT "canvas_components_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "canvas_components" ADD CONSTRAINT "canvas_components_created_by_profiles_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "canvas_links" ADD CONSTRAINT "canvas_links_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "canvas_links" ADD CONSTRAINT "canvas_links_source_component_id_canvas_components_id_fk" FOREIGN KEY ("source_component_id") REFERENCES "public"."canvas_components"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "canvas_links" ADD CONSTRAINT "canvas_links_target_component_id_canvas_components_id_fk" FOREIGN KEY ("target_component_id") REFERENCES "public"."canvas_components"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "canvas_links" ADD CONSTRAINT "canvas_links_created_by_profiles_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "canvas_components_canvas_order_idx" ON "canvas_components" USING btree ("canvas_id","position");
--> statement-breakpoint
CREATE INDEX "canvas_components_workspace_idx" ON "canvas_components" USING btree ("workspace_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "canvas_components_canvas_position_unique" ON "canvas_components" USING btree ("canvas_id","position");
--> statement-breakpoint
CREATE INDEX "canvas_links_workspace_idx" ON "canvas_links" USING btree ("workspace_id");
--> statement-breakpoint
CREATE INDEX "canvas_links_source_idx" ON "canvas_links" USING btree ("source_component_id");
--> statement-breakpoint
CREATE INDEX "canvas_links_target_idx" ON "canvas_links" USING btree ("target_component_id");
--> statement-breakpoint
ALTER TABLE "canvases" ADD CONSTRAINT "canvases_created_by_profiles_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "canvases_workspace_idx" ON "canvases" USING btree ("workspace_id","position","created_at");
--> statement-breakpoint
ALTER TABLE "canvases" ADD CONSTRAINT "canvases_name_check" CHECK (length(trim("canvases"."name")) > 0);
--> statement-breakpoint
ALTER TABLE "canvases" ADD CONSTRAINT "canvases_position_check" CHECK ("canvases"."position" >= 0);
--> statement-breakpoint
INSERT INTO "canvas_components" (
  "canvas_id", "workspace_id", "component_type", "title", "source_key",
  "props", "position", "size", "created_at", "updated_at"
)
SELECT
  "canvas_id", "workspace_id",
  CASE "type"
    WHEN 'kartu' THEN 'metric_card'
    WHEN 'tabel' THEN 'table'
    WHEN 'grafik_batang' THEN 'bar_chart'
    WHEN 'usulan' THEN 'action_proposal'
    ELSE 'metric_card'
  END,
  "title", "source_key", COALESCE("options", '{}'::jsonb),
  (ROW_NUMBER() OVER (PARTITION BY "canvas_id" ORDER BY "position", "created_at") - 1)::integer,
  'setengah', "created_at", "updated_at"
FROM "canvas_widgets";
--> statement-breakpoint
DROP POLICY IF EXISTS canvas_widgets_select_owner ON "canvas_widgets";
--> statement-breakpoint
DROP POLICY IF EXISTS canvas_widgets_insert_owner ON "canvas_widgets";
--> statement-breakpoint
DROP POLICY IF EXISTS canvas_widgets_update_owner ON "canvas_widgets";
--> statement-breakpoint
DROP POLICY IF EXISTS canvas_widgets_delete_owner ON "canvas_widgets";
--> statement-breakpoint
DROP TABLE "canvas_widgets" CASCADE;
--> statement-breakpoint
ALTER TABLE "canvases" DROP COLUMN "template_id";
