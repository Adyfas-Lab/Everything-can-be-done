import {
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
import { threads } from "./hitl";

export const agentRuns = pgTable(
  "agent_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    threadId: uuid("thread_id")
      .notNull()
      .references(() => threads.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "restrict" }),
    mode: text("mode").notNull(),
    model: text("model"),
    status: text("status").notNull(),
    tokensIn: integer("tokens_in").notNull().default(0),
    tokensOut: integer("tokens_out").notNull().default(0),
    metrics: jsonb("metrics").notNull().default(sql`'{}'::jsonb`),
    errorCode: text("error_code"),
    errorMessage: text("error_message"),
    startedAt: timestamp("started_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("agent_runs_one_running_per_thread")
      .on(table.threadId)
      .where(sql`${table.status} = 'running'`),
    index("agent_runs_thread_idx").on(table.threadId),
    index("agent_runs_workspace_idx").on(
      table.workspaceId,
      desc(table.startedAt),
    ),
    index("agent_runs_user_idx").on(table.userId, desc(table.startedAt)),
    check("agent_runs_mode_check", sql`${table.mode} in ('message', 'resume')`),
    check(
      "agent_runs_status_check",
      sql`${table.status} in ('running', 'completed', 'interrupted', 'partial', 'failed', 'quota_exceeded', 'cancelled')`,
    ),
    check("agent_runs_tokens_in_check", sql`${table.tokensIn} >= 0`),
    check("agent_runs_tokens_out_check", sql`${table.tokensOut} >= 0`),
  ],
);

export const toolTraces = pgTable(
  "tool_traces",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    threadId: uuid("thread_id").references(() => threads.id, {
      onDelete: "set null",
    }),
    runId: uuid("run_id")
      .notNull()
      .references(() => agentRuns.id, { onDelete: "cascade" }),
    traceId: text("trace_id").notNull().unique(),
    toolName: text("tool_name").notNull(),
    argsSummary: text("args_summary").notNull().default("-"),
    resultSummary: text("result_summary"),
    status: text("status").notNull(),
    durationMs: integer("duration_ms"),
    errorMessage: text("error_message"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (table) => [
    index("tool_traces_run_idx").on(table.runId),
    index("tool_traces_thread_idx").on(table.threadId),
    index("tool_traces_workspace_idx").on(
      table.workspaceId,
      desc(table.createdAt),
    ),
    check(
      "tool_traces_status_check",
      sql`${table.status} in ('running', 'ok', 'rejected', 'error')`,
    ),
    check(
      "tool_traces_duration_ms_check",
      sql`${table.durationMs} is null or ${table.durationMs} >= 0`,
    ),
  ],
);

export const userAnswers = pgTable(
  "user_answers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    threadId: uuid("thread_id")
      .notNull()
      .references(() => threads.id, { onDelete: "cascade" }),
    questionId: text("question_id").notNull(),
    field: text("field").notNull(),
    answer: jsonb("answer").notNull(),
    answeredBy: uuid("answered_by").references(() => profiles.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("user_answers_thread_id_question_id_key").on(
      table.threadId,
      table.questionId,
    ),
    index("user_answers_thread_idx").on(table.threadId, table.createdAt),
  ],
);

export const messages = pgTable(
  "messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    threadId: uuid("thread_id")
      .notNull()
      .references(() => threads.id, { onDelete: "cascade" }),
    runId: uuid("run_id").references(() => agentRuns.id, {
      onDelete: "set null",
    }),
    role: text("role").notNull(),
    content: text("content").notNull(),
    attachments: jsonb("attachments").notNull().default(sql`'[]'::jsonb`),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("messages_thread_created_idx").on(table.threadId, table.createdAt),
    index("messages_run_idx").on(table.runId),
    index("messages_workspace_idx").on(table.workspaceId),
    check(
      "messages_role_check",
      sql`${table.role} in ('user', 'assistant', 'system', 'decision')`,
    ),
  ],
);

export type AgentRunRow = typeof agentRuns.$inferSelect;
export type ToolTraceRow = typeof toolTraces.$inferSelect;
export type UserAnswerRow = typeof userAnswers.$inferSelect;
export type MessageRow = typeof messages.$inferSelect;
