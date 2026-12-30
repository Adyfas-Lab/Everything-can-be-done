import { Annotation, messagesStateReducer } from "@langchain/langgraph";
import { isToolMessage, ToolMessage, type BaseMessage } from "@langchain/core/messages";

export type PlanTaskStatus = "pending" | "in_progress" | "done" | "blocked";

export type PlanTask = {
  id: string;
  judul: string;
  status: PlanTaskStatus;
};

export type PendingDecisionPayload = {
  decision_id: string;
  kind: "question" | "input_data" | "approval";
  question: string;
  reason: string;
  options?: Array<{ label: string; value: unknown; recommended?: boolean }>;
  impact?: { summary: string; diff?: unknown };
  target?: string;
};

const MAX_STATE_MESSAGES = 32;
const MAX_TOOL_MESSAGE_CHARS = 6000;
export function compactToolResult(raw: string) {
  try {
    const result = JSON.parse(raw);
    const summary = JSON.stringify(result, (_key, value) =>
      Array.isArray(value) && value.length > 6
        ? value.slice(0, 6)
        : typeof value === "string"
          ? value.slice(0, 400)
          : value,
    );
    if (summary.length <= MAX_TOOL_MESSAGE_CHARS) return summary;
    const {
      ok,
      code,
      dataset_id,
      widget_id,
      canvas_id,
      form_id,
      recipe_id,
      row_count,
      version,
      message,
    } = result;
    return JSON.stringify({
      ok,
      code,
      dataset_id,
      widget_id,
      canvas_id,
      form_id,
      recipe_id,
      row_count,
      version,
      message: message?.slice(0, 240),
      truncated: true,
    });
  } catch {
    return JSON.stringify({ truncated: true });
  }
}

function trimAndCapMessages(
  left: BaseMessage[],
  right: BaseMessage | BaseMessage[],
): BaseMessage[] {
  const merged = messagesStateReducer(left, right);
  const capped = merged.map((msg) => {
    if (isToolMessage(msg) && typeof msg.content === "string" && msg.content.length > MAX_TOOL_MESSAGE_CHARS) {
      return new ToolMessage({
        tool_call_id: msg.tool_call_id,
        name: msg.name,
        content: compactToolResult(msg.content),
      });
    }
    return msg;
  });

  if (capped.length <= MAX_STATE_MESSAGES) {
    return capped;
  }

  // Drop oldest messages while never leaving an orphaned ToolMessage at index 0.
  let slice = capped.slice(capped.length - MAX_STATE_MESSAGES);
  while (slice.length > 0 && isToolMessage(slice[0])) {
    slice = slice.slice(1);
  }
  return slice;
}

export const AgentState = Annotation.Root({
  targetScope: Annotation<import("./selection").SelectionScope>({
    reducer: (_, next) => next,
    default: () => ({ selected: [], created: [] }),
  }),
  reviewedScope: Annotation<string | null>({
    reducer: (_, next) => next,
    default: () => null,
  }),
  continuing: Annotation<boolean>({
    reducer: (_, v) => v,
    default: () => false,
  }),
  completedWrites: Annotation<Record<string, string>>({
    reducer: (_, v) => v,
    default: () => ({}),
  }),
  messages: Annotation<BaseMessage[], BaseMessage | BaseMessage[]>({
    reducer: trimAndCapMessages,
    default: () => [],
  }),
  workspaceId: Annotation<string>({
    reducer: (_, next) => next,
    default: () => "",
  }),
  threadId: Annotation<string>({
    reducer: (_, next) => next,
    default: () => "",
  }),
  runId: Annotation<string>({
    reducer: (_, next) => next,
    default: () => "",
  }),
  stepCount: Annotation<number>({
    reducer: (_, next) => next,
    default: () => 0,
  }),
  llmCalls: Annotation<number>({
    reducer: (_, next) => next,
    default: () => 0,
  }),
  toolCalls: Annotation<number>({
    reducer: (_, next) => next,
    default: () => 0,
  }),
  plan: Annotation<PlanTask[]>({
    reducer: (_, next) => next,
    default: () => [],
  }),
  lastDatasetId: Annotation<string | null>({
    reducer: (_, next) => next,
    default: () => null,
  }),
  pendingDecisionId: Annotation<string | null>({
    reducer: (_, next) => next,
    default: () => null,
  }),
  budgetExhausted: Annotation<boolean>({
    reducer: (_, next) => next,
    default: () => false,
  }),
  budgetReason: Annotation<string | null>({
    reducer: (_, next) => next,
    default: () => null,
  }),
  budgetCode: Annotation<string | null>({
    reducer: (_, next) => next,
    default: () => null,
  }),
});

export type AgentStateType = typeof AgentState.State;
