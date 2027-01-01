import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { desc, sql } from "drizzle-orm";
import { profiles } from "./identity";
import { workspaces } from "./workspace";
import { threads } from "./hitl";

export const datasets = pgTable(
  "datasets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    threadId: uuid("thread_id").references(() => threads.id, {
      onDelete: "cascade",
    }),
    name: text("name").notNull().default(""),
    kind: text("kind").notNull(),
    version: integer("version").notNull(),
    sourceFileIds: uuid("source_file_ids")
      .array()
      .notNull()
      .default(sql`'{}'::uuid[]`),
    columns: jsonb("columns").notNull().default(sql`'[]'::jsonb`),
    rowCount: integer("row_count").notNull().default(0),
    provenance: jsonb("provenance").notNull().default(sql`'{}'::jsonb`),
    contentHash: text("content_hash"),
    createdByRole: text("created_by_role").notNull().default("agent"),
    parameters: jsonb("parameters").notNull().default(sql`'{}'::jsonb`),
    payload: jsonb("payload").notNull().default(sql`'{}'::jsonb`),
    isActive: boolean("is_active").notNull().default(true),
    createdBy: uuid("created_by").references(() => profiles.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("datasets_thread_name_version_key")
      .on(table.threadId, table.name, table.version)
      .where(sql`${table.threadId} is not null`),
    index("datasets_thread_idx").on(
      table.workspaceId,
      table.threadId,
      table.name,
      desc(table.version),
    ),
    index("datasets_workspace_idx").on(
      table.workspaceId,
      table.kind,
      desc(table.version),
    ),
    index("datasets_source_file_ids_gin_idx").using("gin", table.sourceFileIds),
    check("datasets_kind_check", sql`${table.kind} in ('raw', 'derived', 'records')`),
    check("datasets_version_check", sql`${table.version} >= 1`),
    check("datasets_row_count_check", sql`${table.rowCount} >= 0`),
    check(
      "datasets_created_by_role_check",
      sql`${table.createdByRole} in ('user', 'agent')`,
    ),
  ],
);

export const datasetRows = pgTable(
  "dataset_rows",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    datasetId: uuid("dataset_id")
      .notNull()
      .references(() => datasets.id, { onDelete: "cascade" }),
    rowIndex: integer("row_index").notNull(),
    data: jsonb("data").notNull(),
  },
  (table) => [
    unique("dataset_rows_dataset_row_index_key").on(
      table.datasetId,
      table.rowIndex,
    ),
    index("dataset_rows_workspace_idx").on(table.workspaceId),
    check("dataset_rows_row_index_check", sql`${table.rowIndex} >= 0`),
  ],
);

export const recipes = pgTable(
  "recipes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    threadId: uuid("thread_id")
      .notNull()
      .references(() => threads.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    spec: jsonb("spec").notNull(),
    outputColumns: jsonb("output_columns").notNull().default(sql`'[]'::jsonb`),
    version: integer("version").notNull().default(1),
    createdBy: text("created_by").notNull().default("agent"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("recipes_thread_name_version_key").on(
      table.threadId,
      table.name,
      table.version,
    ),
    index("recipes_workspace_thread_idx").on(table.workspaceId, table.threadId),
    check("recipes_name_check", sql`length(trim(${table.name})) > 0`),
    check("recipes_version_check", sql`${table.version} >= 1`),
    check(
      "recipes_created_by_check",
      sql`${table.createdBy} in ('agent', 'user')`,
    ),
  ],
);

// Use the common columns for ordinary reads and inserts during the 0011 rollout.
// Drizzle emits even default-valued columns in INSERT statements.
const frameColumns = () => ({
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    threadId: uuid("thread_id").references(() => threads.id, {
      onDelete: "cascade",
    }),
    name: text("name").notNull().default("Main"),
    description: text("description"),
    position: integer("position").notNull().default(0),
    createdBy: uuid("created_by").references(() => profiles.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  });
export const frameBase = pgTable("canvases", frameColumns());

export const canvases = pgTable(
  "canvases",
  {
    ...frameColumns(),
    offsetX: integer("offset_x").notNull().default(0),
    offsetY: integer("offset_y").notNull().default(0),
  },
  (table) => [
    index("canvases_workspace_idx").on(
      table.workspaceId,
      table.position,
      table.createdAt,
    ),
    index("canvases_workspace_thread_idx").on(
      table.workspaceId,
      table.threadId,
    ),
    check("canvases_name_check", sql`length(trim(${table.name})) > 0`),
    check("canvases_position_check", sql`${table.position} >= 0`),
  ],
);

export const canvasComponents = pgTable(
  "canvas_components",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    canvasId: uuid("canvas_id")
      .notNull()
      .references(() => canvases.id, { onDelete: "cascade" }),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    componentType: text("component_type").notNull(),
    title: text("title").notNull(),
    sourceKey: text("source_key"),
    datasetId: uuid("dataset_id").references(() => datasets.id, {
      onDelete: "set null",
    }),
    datasetVersion: integer("dataset_version"),
    mapping: jsonb("mapping").notNull().default(sql`'{}'::jsonb`),
    provenance: jsonb("provenance").notNull().default(sql`'{}'::jsonb`),
    props: jsonb("props").notNull().default(sql`'{}'::jsonb`),
    appearance: jsonb("appearance").notNull().default(sql`'{}'::jsonb`),
    inputValue: jsonb("input_value"),
    position: integer("position").notNull().default(0),
    size: text("size").notNull().default("setengah"),
    createdBy: uuid("created_by").references(() => profiles.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("canvas_components_canvas_order_idx").on(
      table.canvasId,
      table.position,
    ),
    index("canvas_components_workspace_idx").on(table.workspaceId),
    index("canvas_components_dataset_idx").on(table.datasetId),
    uniqueIndex("canvas_components_canvas_position_unique").on(
      table.canvasId,
      table.position,
    ),
    check(
      "canvas_components_type_check",
      sql`${table.componentType} in ('metric_card','table','bar_chart','line_chart','comparison','finding_list','insight','action_proposal','source_detail','input_field','kpi_scorecard','pivot_table','variance_bridge')`,
    ),
    check(
      "canvas_components_title_check",
      sql`length(trim(${table.title})) > 0`,
    ),
    check(
      "canvas_components_source_check",
      sql`${table.sourceKey} is null or length(trim(${table.sourceKey})) > 0`,
    ),
    check(
      "canvas_components_input_only",
      sql`${table.componentType} = 'input_field' or ${table.inputValue} is null`,
    ),
    check(
      "canvas_components_input_value_type",
      sql`${table.inputValue} is null or jsonb_typeof(${table.inputValue}) in ('number','string','boolean','object')`,
    ),
    check("canvas_components_position_check", sql`${table.position} >= 0`),
    check(
      "canvas_components_size_check",
      sql`${table.size} in ('penuh','setengah','sepertiga')`,
    ),
  ],
);

export const canvasLinks = pgTable(
  "canvas_links",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    sourceComponentId: uuid("source_component_id")
      .notNull()
      .references(() => canvasComponents.id, { onDelete: "cascade" }),
    sourcePort: text("source_port").notNull(),
    targetComponentId: uuid("target_component_id")
      .notNull()
      .references(() => canvasComponents.id, { onDelete: "cascade" }),
    targetPort: text("target_port").notNull(),
    relationKind: text("relation_kind").notNull().default("value"),
    config: jsonb("config").notNull().default(sql`'{}'::jsonb`),
    createdBy: uuid("created_by").references(() => profiles.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "canvas_links_ports_check",
      sql`length(trim(${table.sourcePort})) > 0 and length(trim(${table.targetPort})) > 0`,
    ),
    check(
      "canvas_links_relation_kind_check",
      sql`${table.relationKind} in ('value','record_field','dataset_feed')`,
    ),
    check(
      "canvas_links_no_self",
      sql`${table.sourceComponentId} <> ${table.targetComponentId}`,
    ),
    unique("canvas_links_unique_edge").on(
      table.sourceComponentId,
      table.sourcePort,
      table.targetComponentId,
      table.targetPort,
    ),
    unique("canvas_links_one_incoming").on(
      table.targetComponentId,
      table.targetPort,
    ),
    index("canvas_links_workspace_idx").on(table.workspaceId),
    index("canvas_links_source_idx").on(table.sourceComponentId),
    index("canvas_links_target_idx").on(table.targetComponentId),
  ],
);

export const canvasRevisions = pgTable(
  "canvas_revisions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    canvasId: uuid("canvas_id").references(() => canvases.id, {
      onDelete: "set null",
    }),
    revision: integer("revision").notNull(),
    snapshot: jsonb("snapshot").notNull(),
    actor: text("actor").notNull().default("agent"),
    runId: uuid("run_id"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("canvas_revisions_workspace_idx").on(
      table.workspaceId,
      desc(table.createdAt),
    ),
    index("canvas_revisions_canvas_idx").on(
      table.canvasId,
      desc(table.revision),
    ),
    check("canvas_revisions_revision_check", sql`${table.revision} >= 1`),
    check(
      "canvas_revisions_actor_check",
      sql`${table.actor} in ('agent', 'user', 'system')`,
    ),
  ],
);

export const canvasForms = pgTable(
  "canvas_forms",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    canvasId: uuid("canvas_id")
      .notNull()
      .references(() => canvases.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description"),
    submitLabel: text("submit_label").notNull().default("Simpan"),
    createdBy: uuid("created_by").references(() => profiles.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("canvas_forms_workspace_id_id_key").on(
      table.workspaceId,
      table.id,
    ),
    index("canvas_forms_workspace_canvas_idx").on(
      table.workspaceId,
      table.canvasId,
    ),
    check("canvas_forms_title_check", sql`length(trim(${table.title})) > 0`),
  ],
);

export const canvasFormInputs = pgTable(
  "canvas_form_inputs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    formId: uuid("form_id")
      .notNull()
      .references(() => canvasForms.id, { onDelete: "cascade" }),
    inputComponentId: uuid("input_component_id")
      .notNull()
      .references(() => canvasComponents.id, { onDelete: "cascade" }),
    position: integer("position").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("canvas_form_inputs_form_input_key").on(
      table.formId,
      table.inputComponentId,
    ),
    unique("canvas_form_inputs_single_form_key").on(table.inputComponentId),
    index("canvas_form_inputs_workspace_idx").on(table.workspaceId),
  ],
);

export const canvasFormSubmissions = pgTable(
  "canvas_form_submissions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    formId: uuid("form_id")
      .notNull()
      .references(() => canvasForms.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    idempotencyKey: text("idempotency_key").notNull(),
    payloadHash: text("payload_hash").notNull(),
    result: jsonb("result").notNull().default(sql`'{}'::jsonb`),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("canvas_form_submissions_workspace_form_idempotency_idx").on(
      table.workspaceId,
      table.formId,
      table.idempotencyKey,
    ),
    foreignKey({
      columns: [table.workspaceId, table.formId],
      foreignColumns: [canvasForms.workspaceId, canvasForms.id],
      name: "canvas_form_submissions_workspace_form_fk",
    }).onDelete("cascade"),
    index("canvas_form_submissions_workspace_idx").on(table.workspaceId),
    index("canvas_form_submissions_user_idx").on(table.userId),
  ],
);

export type DatasetRow = typeof datasets.$inferSelect;
export type DatasetDataRow = typeof datasetRows.$inferSelect;
export type RecipeRow = typeof recipes.$inferSelect;
export type CanvasBaseRow = typeof frameBase.$inferSelect;
export type CanvasRow = typeof canvases.$inferSelect;
export type CanvasComponentRow = typeof canvasComponents.$inferSelect;
export type CanvasLinkRow = typeof canvasLinks.$inferSelect;
export type CanvasRevisionRow = typeof canvasRevisions.$inferSelect;
export type CanvasFormRow = typeof canvasForms.$inferSelect;
export type CanvasFormInputRow = typeof canvasFormInputs.$inferSelect;
export type CanvasFormSubmissionRow = typeof canvasFormSubmissions.$inferSelect;
