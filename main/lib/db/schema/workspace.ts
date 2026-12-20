import {
  check,
  index,
  numeric,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { authUsers } from "./identity";

export const workspaces = pgTable(
  "workspaces",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: uuid("owner_id")
      .notNull()
      .unique()
      .references(() => authUsers.id, { onDelete: "restrict" }),
    name: text("name").notNull().default("Workspace Saya"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check("workspaces_name_check", sql`length(trim(${table.name})) > 0`),
  ],
);

export const feeRules = pgTable(
  "fee_rules",
  {
    workspaceId: uuid("workspace_id")
      .primaryKey()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    channel: text("channel").notNull().default("Marketplace Default"),
    feePercent: numeric("fee_percent", { precision: 5, scale: 2 })
      .notNull()
      .default("8"),
    fixedFee: numeric("fixed_fee", { precision: 14, scale: 2 })
      .notNull()
      .default("0"),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "fee_rules_percent_check",
      sql`${table.feePercent} >= 0 and ${table.feePercent} <= 80`,
    ),
    check("fee_rules_fixed_fee_check", sql`${table.fixedFee} >= 0`),
  ],
);

export const products = pgTable(
  "products",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    hpp: numeric("hpp", { precision: 14, scale: 2 }),
    salePrice: numeric("sale_price", { precision: 14, scale: 2 }).notNull(),
    previousPrice: numeric("previous_price", { precision: 14, scale: 2 }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("products_workspace_id_name_key").on(table.workspaceId, table.name),
    index("products_workspace_idx").on(table.workspaceId),
    check("products_name_check", sql`length(trim(${table.name})) > 0`),
    check("products_hpp_check", sql`${table.hpp} is null or ${table.hpp} >= 0`),
    check("products_sale_price_check", sql`${table.salePrice} >= 0`),
    check(
      "products_previous_price_check",
      sql`${table.previousPrice} is null or ${table.previousPrice} >= 0`,
    ),
  ],
);

export type WorkspaceRow = typeof workspaces.$inferSelect;
export type FeeRuleRow = typeof feeRules.$inferSelect;
export type ProductRow = typeof products.$inferSelect;
