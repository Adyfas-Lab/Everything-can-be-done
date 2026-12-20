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
      .unique()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    name: text("name").notNull().default("Utama"),
    templateId: text("template_id"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "canvases_template_id_check",
      sql`${table.templateId} in ('estimasi_laba', 'rekonsiliasi_income', 'strategi_harga', 'ringkasan_eksekutif')`,
    ),
  ],
);

export const canvasWidgets = pgTable(
  "canvas_widgets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    canvasId: uuid("canvas_id")
      .notNull()
      .references(() => canvases.id, { onDelete: "cascade" }),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    widgetKey: text("widget_key").notNull(),
    section: text("section").notNull(),
    type: text("type").notNull(),
    title: text("title").notNull(),
    sourceKey: text("source_key").notNull(),
    options: jsonb("options").notNull().default(sql`'{}'::jsonb`),
    position: integer("position").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("canvas_widgets_canvas_id_widget_key_key").on(
      table.canvasId,
      table.widgetKey,
    ),
    index("canvas_widgets_order_idx").on(
      table.workspaceId,
      table.canvasId,
      table.position,
    ),
    check(
      "canvas_widgets_widget_key_check",
      sql`length(trim(${table.widgetKey})) > 0`,
    ),
    check(
      "canvas_widgets_section_check",
      sql`${table.section} in ('estimasi', 'sudah_pasti', 'perlu_ditindak')`,
    ),
    check(
      "canvas_widgets_type_check",
      sql`${table.type} in ('kartu', 'tabel', 'grafik_batang', 'usulan')`,
    ),
    check(
      "canvas_widgets_source_key_check",
      sql`length(trim(${table.sourceKey})) > 0`,
    ),
    check("canvas_widgets_position_check", sql`${table.position} >= 0`),
  ],
);

export type DatasetRow = typeof datasets.$inferSelect;
export type CanvasRow = typeof canvases.$inferSelect;
export type CanvasWidgetRow = typeof canvasWidgets.$inferSelect;
