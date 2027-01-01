import {
  boolean,
  check,
  index,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { desc, sql } from "drizzle-orm";
import { profiles } from "./identity";
import { workspaces } from "./workspace";

export const threads = pgTable(
  "threads",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    title: text("title").notNull().default("Percakapan Baru"),
    status: text("status").notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("threads_workspace_idx").on(table.workspaceId, desc(table.updatedAt)),
    check("threads_status_check", sql`${table.status} in ('active', 'archived')`),
  ],
);

export const pendingActions = pgTable(
  "pending_actions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    threadId: uuid("thread_id").references(() => threads.id, {
      onDelete: "set null",
    }),
    kind: text("kind").notNull(),
    target: text("target").notNull(),
    parameters: jsonb("parameters").notNull().default(sql`'{}'::jsonb`),
    finalParameters: jsonb("final_parameters"),
    reason: text("reason").notNull(),
    evidence: jsonb("evidence").notNull().default(sql`'{}'::jsonb`),
    preview: text("preview").notNull(),
    status: text("status").notNull().default("diusulkan"),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    appliedAt: timestamp("applied_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("pending_actions_one_open_per_target")
      .on(table.workspaceId, table.kind, table.target)
      .where(sql`${table.status} = 'diusulkan'`),
    index("pending_actions_workspace_idx").on(
      table.workspaceId,
      table.status,
      desc(table.createdAt),
    ),
    index("pending_actions_thread_idx").on(table.threadId),
    check(
      "pending_actions_kind_check",
      sql`${table.kind} in ('perbarui_tarif_potongan', 'usulkan_harga_baru', 'buat_draf_komplain')`,
    ),
    check(
      "pending_actions_status_check",
      sql`${table.status} in ('diusulkan', 'diterapkan', 'ditolak', 'dibatalkan')`,
    ),
  ],
);

export const approvalDecisions = pgTable(
  "approval_decisions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actionId: uuid("action_id")
      .notNull()
      .unique()
      .references(() => pendingActions.id, { onDelete: "restrict" }),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    decidedBy: uuid("decided_by")
      .notNull()
      .references(() => profiles.id, { onDelete: "restrict" }),
    decision: text("decision").notNull(),
    finalParameters: jsonb("final_parameters"),
    note: text("note"),
    decidedAt: timestamp("decided_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("approval_decisions_workspace_idx").on(
      table.workspaceId,
      desc(table.decidedAt),
    ),
    check(
      "approval_decisions_decision_check",
      sql`${table.decision} in ('setuju', 'ubah', 'tolak')`,
    ),
  ],
);

export const drafts = pgTable(
  "drafts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    target: text("target").notNull(),
    content: text("content").notNull(),
    archived: boolean("archived").notNull().default(false),
    sourceActionId: uuid("source_action_id").references(
      () => pendingActions.id,
      { onDelete: "set null" },
    ),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("drafts_workspace_idx").on(
      table.workspaceId,
      table.archived,
      desc(table.createdAt),
    ),
  ],
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "restrict" }),
    actor: text("actor").notNull(),
    actorId: uuid("actor_id").references(() => profiles.id, {
      onDelete: "set null",
    }),
    action: text("action").notNull(),
    target: text("target").notNull(),
    beforeValue: jsonb("before_value"),
    afterValue: jsonb("after_value"),
    refActionId: uuid("ref_action_id").references(() => pendingActions.id, {
      onDelete: "set null",
    }),
    undoSnapshot: jsonb("undo_snapshot"),
    undoOfAuditId: uuid("undo_of_audit_id")
      .unique()
      .references((): AnyPgColumn => auditLogs.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("audit_logs_workspace_idx").on(
      table.workspaceId,
      desc(table.createdAt),
    ),
    index("audit_logs_action_idx").on(table.workspaceId, table.refActionId),
    check(
      "audit_logs_actor_check",
      sql`${table.actor} in ('agen', 'user', 'sistem')`,
    ),
    check(
      "audit_logs_undo_self_check",
      sql`${table.undoOfAuditId} is null or ${table.undoOfAuditId} <> ${table.id}`,
    ),
  ],
);

export const chatCleanup = pgTable(
  "chat_cleanup",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    target: text("target").notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.kind, table.target] })],
);

export type ThreadRow = typeof threads.$inferSelect;
export type PendingActionRow = typeof pendingActions.$inferSelect;
export type ApprovalDecisionRow = typeof approvalDecisions.$inferSelect;
export type DraftRow = typeof drafts.$inferSelect;
export type AuditLogRow = typeof auditLogs.$inferSelect;
export type ChatCleanupRow = typeof chatCleanup.$inferSelect;
