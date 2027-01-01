import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { desc, sql } from "drizzle-orm";
import { profiles } from "./identity";

export const userLimits = pgTable(
  "user_limits",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => profiles.id, { onDelete: "cascade" }),
    dailyTokens: integer("daily_tokens").notNull().default(20000),
    monthlyTokens: integer("monthly_tokens").notNull().default(200000),
    dailyRuns: integer("daily_runs").notNull().default(50),
    maxOutputTokens: integer("max_output_tokens").notNull().default(320),
    isActive: boolean("is_active").notNull().default(true),
    updatedBy: uuid("updated_by").references(() => profiles.id, {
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
    check("user_limits_daily_tokens_check", sql`${table.dailyTokens} >= 0`),
    check("user_limits_monthly_tokens_check", sql`${table.monthlyTokens} >= 0`),
    check("user_limits_daily_runs_check", sql`${table.dailyRuns} >= 0`),
    check(
      "user_limits_max_output_tokens_check",
      sql`${table.maxOutputTokens} between 16 and 4096`,
    ),
  ],
);

export const usageDaily = pgTable(
  "usage_daily",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    day: date("day").notNull(),
    tokensIn: bigint("tokens_in", { mode: "number" }).notNull().default(0),
    tokensOut: bigint("tokens_out", { mode: "number" }).notNull().default(0),
    runs: integer("runs").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.day] }),
    index("usage_daily_day_idx").on(table.day),
    check("usage_daily_tokens_in_check", sql`${table.tokensIn} >= 0`),
    check("usage_daily_tokens_out_check", sql`${table.tokensOut} >= 0`),
    check("usage_daily_runs_check", sql`${table.runs} >= 0`),
  ],
);

export const limitAuditLog = pgTable(
  "limit_audit_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "restrict" }),
    changedBy: uuid("changed_by")
      .notNull()
      .references(() => profiles.id, { onDelete: "restrict" }),
    beforeValue: jsonb("before_value").notNull(),
    afterValue: jsonb("after_value").notNull(),
    reason: text("reason"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("limit_audit_log_user_idx").on(table.userId, desc(table.createdAt)),
    index("limit_audit_log_changed_by_idx").on(table.changedBy),
  ],
);

export const archivedUsage = pgTable(
  "archived_usage",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    day: date("day").notNull(),
    tokensIn: bigint("tokens_in", { mode: "number" }).notNull(),
    tokensOut: bigint("tokens_out", { mode: "number" }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.day] })],
);

export type UserLimit = typeof userLimits.$inferSelect;
export type UsageDailyRow = typeof usageDaily.$inferSelect;
export type LimitAuditLogRow = typeof limitAuditLog.$inferSelect;
export type ArchivedUsageRow = typeof archivedUsage.$inferSelect;
