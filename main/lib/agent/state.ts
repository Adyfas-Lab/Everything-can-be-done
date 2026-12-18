import { Annotation, MessagesAnnotation } from "@langchain/langgraph";

export type PlanTaskStatus = "pending" | "in_progress" | "done" | "blocked";

export type PlanTask = {
  id: string;
  judul: string;
  status: PlanTaskStatus;
};

export type CanvasWidgetSummary = {
  id: string;
  type: string;
  section: string;
  judul: string;
  sumber: string;
};

export type PendingInterruptPayload = {
  type: "question" | "approval";
  [key: string]: unknown;
};

export const AgentState = Annotation.Root({
  ...MessagesAnnotation.spec,
  workspaceId: Annotation<string>({
    reducer: (_, next) => next,
    default: () => "",
  }),
  threadId: Annotation<string>({
    reducer: (_, next) => next,
    default: () => "",
  }),
  plan: Annotation<PlanTask[]>({
    reducer: (_, next) => next,
    default: () => [],
  }),
  canvasSummary: Annotation<CanvasWidgetSummary[]>({
    reducer: (_, next) => next,
    default: () => [],
  }),
  datasetRefs: Annotation<Record<string, string>>({
    reducer: (_, next) => next,
    default: () => ({}),
  }),
  pendingInterrupt: Annotation<PendingInterruptPayload | null>({
    reducer: (_, next) => next,
    default: () => null,
  }),
});

export type AgentStateType = typeof AgentState.State;
