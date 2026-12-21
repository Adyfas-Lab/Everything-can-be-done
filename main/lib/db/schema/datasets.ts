import {
  boolean,
  check,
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

export const datasets = pgTable(
  "datasets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    version: integer("version").notNull(),
    sourceFileIds: uuid("source_file_ids")
      .array()
      .notNull()
      .default(sql`'{}'::uuid[]`),
    parameters: jsonb("parameters").notNull().default(sql`'{}'::jsonb`),
    payload: jsonb("payload").notNull(),
    isActive: boolean("is_active").notNull().default(false),
    createdBy: uuid("created_by").references(() => profiles.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("datasets_workspace_id_kind_version_key").on(
      table.workspaceId,
      table.kind,
      table.version,
    ),
    uniqueIndex("datasets_one_active_per_kind")
      .on(table.workspaceId, table.kind)
      .where(sql`${table.isActive} = true`),
    index("datasets_workspace_idx").on(
      table.workspaceId,
      table.kind,
      desc(table.version),
    ),
    check(
      "datasets_kind_check",
      sql`${table.kind} in ('estimasi', 'rekonsiliasi', 'strategi_harga', 'ringkasan_eksekutif')`,
    ),
    check("datasets_version_check", sql`${table.version} >= 1`),
  ],
);

export const canvases = pgTable(
  "canvases",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    name: text("name").notNull().default("Utama"),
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
  },
  (table) => [
    index("canvases_workspace_idx").on(
      table.workspaceId,
      table.position,
      table.createdAt,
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
    props: jsonb("props").notNull().default(sql`'{}'::jsonb`),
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
    uniqueIndex("canvas_components_canvas_position_unique").on(
      table.canvasId,
      table.position,
    ),
    check(
      "canvas_components_type_check",
      sql`${table.componentType} in ('metric_card','table','bar_chart','line_chart','comparison','finding_list','insight','action_proposal','source_detail','input_field')`,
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
      sql`${table.inputValue} is null or jsonb_typeof(${table.inputValue}) in ('number','string')`,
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

export type DatasetRow = typeof datasets.$inferSelect;
export type CanvasRow = typeof canvases.$inferSelect;
export type CanvasComponentRow = typeof canvasComponents.$inferSelect;
export type CanvasLinkRow = typeof canvasLinks.$inferSelect;
