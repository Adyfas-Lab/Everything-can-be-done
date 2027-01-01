import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { desc, sql } from "drizzle-orm";
import { profiles } from "./identity";
import { workspaces } from "./workspace";
import { threads } from "./hitl";

export const files = pgTable(
  "files",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    threadId: uuid("thread_id").references(() => threads.id, {
      onDelete: "set null",
    }),
    kind: text("kind").notNull(),
    name: text("name").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    storagePath: text("storage_path").notNull().unique(),
    sha256: text("sha256").notNull(),
    rowCount: integer("row_count").notNull().default(0),
    status: text("status").notNull().default("terunggah"),
    headers: jsonb("headers").notNull().default(sql`'[]'::jsonb`),
    columnProfile: jsonb("column_profile").notNull().default(sql`'[]'::jsonb`),
    maskedSample: jsonb("masked_sample").notNull().default(sql`'[]'::jsonb`),
    duplicateRowsRemoved: integer("duplicate_rows_removed").notNull().default(0),
    conflictRows: integer("conflict_rows").notNull().default(0),
    uploadedBy: uuid("uploaded_by")
      .notNull()
      .references(() => profiles.id, { onDelete: "restrict" }),
    uploadedAt: timestamp("uploaded_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("files_workspace_id_sha256_key").on(table.workspaceId, table.sha256),
    index("files_workspace_idx").on(table.workspaceId, desc(table.uploadedAt)),
    index("files_thread_idx").on(table.threadId),
    check(
      "files_kind_check",
      sql`${table.kind} in ('generic', 'penjualan', 'income')`,
    ),
    check(
      "files_size_bytes_check",
      sql`${table.sizeBytes} > 0 and ${table.sizeBytes} <= 5242880`,
    ),
    check("files_sha256_check", sql`${table.sha256} ~ '^[0-9a-f]{64}$'`),
    check(
      "files_row_count_check",
      sql`${table.rowCount} >= 0 and ${table.rowCount} <= 5000`,
    ),
    check(
      "files_status_check",
      sql`${table.status} in ('terunggah', 'terpetakan')`,
    ),
    check(
      "files_duplicate_rows_removed_check",
      sql`${table.duplicateRowsRemoved} >= 0`,
    ),
    check("files_conflict_rows_check", sql`${table.conflictRows} >= 0`),
  ],
);

export const fileMappings = pgTable(
  "file_mappings",
  {
    fileId: uuid("file_id")
      .primaryKey()
      .references(() => files.id, { onDelete: "cascade" }),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    mapping: jsonb("mapping").notNull(),
    confirmedBy: uuid("confirmed_by").references(() => profiles.id, {
      onDelete: "set null",
    }),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("file_mappings_workspace_idx").on(table.workspaceId)],
);

export const salesRows = pgTable(
  "sales_rows",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    fileId: uuid("file_id")
      .notNull()
      .references(() => files.id, { onDelete: "cascade" }),
    sourceRowIndex: integer("source_row_index").notNull(),
    orderId: text("order_id").notNull(),
    product: text("product").notNull(),
    qty: integer("qty").notNull(),
    unitPrice: numeric("unit_price", { precision: 14, scale: 2 }).notNull(),
    saleDate: date("sale_date").notNull(),
    status: text("status").notNull(),
    rowHash: text("row_hash").notNull(),
    isDuplicate: boolean("is_duplicate").notNull().default(false),
    excluded: boolean("excluded").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("sales_rows_file_id_source_row_index_key").on(
      table.fileId,
      table.sourceRowIndex,
    ),
    index("sales_rows_workspace_idx").on(table.workspaceId, table.excluded),
    index("sales_rows_file_idx").on(table.fileId),
    index("sales_rows_order_idx").on(table.workspaceId, table.orderId),
    index("sales_rows_product_idx").on(table.workspaceId, table.product),
    check("sales_rows_source_row_index_check", sql`${table.sourceRowIndex} >= 1`),
    check("sales_rows_qty_check", sql`${table.qty} > 0`),
    check("sales_rows_unit_price_check", sql`${table.unitPrice} >= 0`),
    check(
      "sales_rows_status_check",
      sql`${table.status} in ('selesai', 'diproses', 'batal', 'retur')`,
    ),
    check("sales_rows_row_hash_check", sql`${table.rowHash} ~ '^[0-9a-f]{16}$'`),
  ],
);

export const incomeRows = pgTable(
  "income_rows",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    fileId: uuid("file_id")
      .notNull()
      .references(() => files.id, { onDelete: "cascade" }),
    sourceRowIndex: integer("source_row_index").notNull(),
    orderId: text("order_id").notNull(),
    netAmount: numeric("net_amount", { precision: 14, scale: 2 }).notNull(),
    totalDeduction: numeric("total_deduction", { precision: 14, scale: 2 }),
    payoutDate: date("payout_date").notNull(),
    isRefund: boolean("is_refund").notNull().default(false),
    rowHash: text("row_hash").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("income_rows_file_id_source_row_index_key").on(
      table.fileId,
      table.sourceRowIndex,
    ),
    index("income_rows_workspace_idx").on(table.workspaceId, table.orderId),
    index("income_rows_file_idx").on(table.fileId),
    check("income_rows_source_row_index_check", sql`${table.sourceRowIndex} >= 1`),
    check(
      "income_rows_total_deduction_check",
      sql`${table.totalDeduction} is null or ${table.totalDeduction} >= 0`,
    ),
    check("income_rows_row_hash_check", sql`${table.rowHash} ~ '^[0-9a-f]{16}$'`),
  ],
);

export type FileRow = typeof files.$inferSelect;
export type FileMappingRow = typeof fileMappings.$inferSelect;
export type SalesRowDb = typeof salesRows.$inferSelect;
export type IncomeRowDb = typeof incomeRows.$inferSelect;
