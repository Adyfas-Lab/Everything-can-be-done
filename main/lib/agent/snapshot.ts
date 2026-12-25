import { asc, desc, eq, and } from "drizzle-orm";
import {
  isDefaultAppearance,
  normalizeAppearance,
  type ComponentAppearance,
} from "@/lib/ai-ui/appearance";
import type {
  DataRow,
  GenericDatasetMeta,
  QueryExecutionResult,
} from "@/lib/data/types";
import { toIso } from "@/lib/db/mappers";
import { mapDatasetRowToMeta } from "@/lib/db/repositories/generic-datasets";
import { type ThreadRecipeDto } from "@/lib/db/repositories/recipes";
import type { DbOrTx } from "@/lib/db/repositories/workspaces";
import {
  canvasComponents,
  canvases,
  canvasLinks,
  datasets,
  messages,
  recipes,
} from "@/lib/db/schema";
import { log } from "@/lib/observability/log";
import { computeArgsHash } from "@/lib/observability/log";

export type SnapshotCanvasFrame = {
  id: string;
  name: string;
  description: string | null;
  position: number;
};

export type SnapshotComponent = {
  id: string;
  canvasId: string;
  componentType: string;
  title: string;
  datasetId: string | null;
  datasetVersion: number | null;
  mapping: Record<string, unknown>;
  props: Record<string, unknown>;
  appearance?: ComponentAppearance;
  inputValue: number | string | boolean | Record<string, unknown> | null;
  position: number;
  size: string;
};

export type SnapshotLink = {
  id: string;
  sourceComponentId: string;
  sourcePort: string;
  targetComponentId: string;
  targetPort: string;
  relationKind?: "value" | "record_field" | "dataset_feed";
  config?: Record<string, unknown>;
};

export type SnapshotMessage = {
  role: "user" | "assistant" | "system" | "decision";
  content: string;
  createdAt: string;
};

export type RunSnapshot = {
  workspaceId: string;
  threadId: string;
  datasets: Map<string, GenericDatasetMeta>;
  datasetRowsCache: Map<string, DataRow[]>;
  recipes: Map<string, ThreadRecipeDto>;
  canvases: Map<string, SnapshotCanvasFrame>;
  components: Map<string, SnapshotComponent>;
  links: Map<string, SnapshotLink>;
  recentMessages: SnapshotMessage[];
  approvedTargets: Set<string>;
  queryCache: Map<string, QueryExecutionResult>;
  hydrateCount: number;
  hydrateMs: number;
};

const MAX_THREAD_CACHE_ENTRIES = 64;
const threadQueryCacheStore = new Map<string, Map<string, QueryExecutionResult>>();

export function getThreadQueryCache(threadId: string): Map<string, QueryExecutionResult> {
  let cache = threadQueryCacheStore.get(threadId);
  if (!cache) {
    cache = new Map();
    threadQueryCacheStore.set(threadId, cache);
  }
  return cache;
}

export function buildQueryCacheKey(
  snapshot: RunSnapshot,
  spec: unknown,
): string {
  const versionParts = Array.from(snapshot.datasets.values())
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((d) => `${d.id}@${d.version}`)
    .join(",");
  return `${computeArgsHash(versionParts)}:${computeArgsHash(spec)}`;
}

export function setThreadQueryCacheEntry(
  cache: Map<string, QueryExecutionResult>,
  key: string,
  value: QueryExecutionResult,
): void {
  if (cache.size >= MAX_THREAD_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) cache.delete(oldestKey);
  }
  cache.set(key, value);
}

export function clearThreadQueryCache(threadId: string): void {
  threadQueryCacheStore.delete(threadId);
}

// Loads thread metadata and canvas topology once per run; row payloads load lazily on demand.
export async function loadRunSnapshot(
  db: DbOrTx,
  workspaceId: string,
  threadId: string,
): Promise<RunSnapshot> {
  const startMs = performance.now();

  const [
    datasetDbRows,
    recipeDbRows,
    canvasDbRows,
    componentDbRows,
    linkDbRows,
    msgDbRows,
  ] = await Promise.all([
    db
      .select()
      .from(datasets)
      .where(and(eq(datasets.workspaceId, workspaceId), eq(datasets.threadId, threadId)))
      .orderBy(desc(datasets.createdAt)),
    db
      .select()
      .from(recipes)
      .where(and(eq(recipes.workspaceId, workspaceId), eq(recipes.threadId, threadId)))
      .orderBy(desc(recipes.updatedAt)),
    db
      .select()
      .from(canvases)
      .where(
        and(
          eq(canvases.workspaceId, workspaceId),
          eq(canvases.threadId, threadId),
        ),
      )
      .orderBy(asc(canvases.position), asc(canvases.createdAt)),
    db
      .select()
      .from(canvasComponents)
      .where(eq(canvasComponents.workspaceId, workspaceId))
      .orderBy(asc(canvasComponents.position), asc(canvasComponents.createdAt)),
    db
      .select()
      .from(canvasLinks)
      .where(eq(canvasLinks.workspaceId, workspaceId))
      .orderBy(asc(canvasLinks.createdAt)),
    db
      .select({
        role: messages.role,
        content: messages.content,
        createdAt: messages.createdAt,
      })
      .from(messages)
      .where(and(eq(messages.workspaceId, workspaceId), eq(messages.threadId, threadId)))
      .orderBy(desc(messages.createdAt))
      .limit(10),
  ]);

  const datasetMap = new Map<string, GenericDatasetMeta>();
  for (const row of datasetDbRows) {
    const meta = mapDatasetRowToMeta(row);
    datasetMap.set(meta.id, meta);
  }

  const recipeMap = new Map<string, ThreadRecipeDto>();
  for (const row of recipeDbRows) {
    recipeMap.set(row.id, {
      id: row.id,
      workspaceId: row.workspaceId,
      threadId: row.threadId,
      name: row.name,
      description: row.description,
      spec: row.spec as ThreadRecipeDto["spec"],
      outputColumns: (row.outputColumns as string[]) ?? [],
      version: row.version,
      createdBy: row.createdBy === "user" ? "user" : "agent",
      createdAt: toIso(row.createdAt),
      updatedAt: toIso(row.updatedAt),
    });
  }

  const canvasMap = new Map<string, SnapshotCanvasFrame>();
  for (const row of canvasDbRows) {
    canvasMap.set(row.id, {
      id: row.id,
      name: row.name,
      description: row.description ?? null,
      position: row.position,
    });
  }

  const scopedCanvasIds = new Set(canvasMap.keys());
  const scopedComponentRows = componentDbRows.filter((row) =>
    scopedCanvasIds.has(row.canvasId),
  );
  const scopedComponentIds = new Set(scopedComponentRows.map((row) => row.id));

  const componentMap = new Map<string, SnapshotComponent>();
  for (const row of scopedComponentRows) {
    componentMap.set(row.id, {
      id: row.id,
      canvasId: row.canvasId,
      componentType: row.componentType,
      title: row.title,
      datasetId: row.datasetId ?? null,
      datasetVersion: row.datasetVersion ?? null,
      mapping: (row.mapping as Record<string, unknown>) ?? {},
      props: (row.props as Record<string, unknown>) ?? {},
      appearance: normalizeAppearance(row.appearance),
      inputValue:
        typeof row.inputValue === "number" ||
        typeof row.inputValue === "string" ||
        typeof row.inputValue === "boolean" ||
        (typeof row.inputValue === "object" && row.inputValue !== null && !Array.isArray(row.inputValue))
          ? (row.inputValue as number | string | boolean | Record<string, unknown>)
          : null,
      position: row.position,
      size: row.size,
    });
  }

  const linkMap = new Map<string, SnapshotLink>();
  for (const row of linkDbRows) {
    if (
      !scopedComponentIds.has(row.sourceComponentId) ||
      !scopedComponentIds.has(row.targetComponentId)
    ) {
      continue;
    }
    linkMap.set(row.id, {
      id: row.id,
      sourceComponentId: row.sourceComponentId,
      sourcePort: row.sourcePort,
      targetComponentId: row.targetComponentId,
      targetPort: row.targetPort,
      relationKind:
        row.relationKind === "record_field" || row.relationKind === "dataset_feed"
          ? row.relationKind
          : "value",
      config: (row.config as Record<string, unknown>) ?? {},
    });
  }

  const durationMs = Math.round(performance.now() - startMs);
  log.debug("workspace.hydrated", {
    workspace_id: workspaceId,
    thread_id: threadId,
    duration_ms: durationMs,
    row_count: datasetMap.size + componentMap.size + linkMap.size,
    query_count: 6,
  });

  return {
    workspaceId,
    threadId,
    datasets: datasetMap,
    datasetRowsCache: new Map(),
    recipes: recipeMap,
    canvases: canvasMap,
    components: componentMap,
    links: linkMap,
    recentMessages: msgDbRows.reverse().map((m) => ({
      role: m.role as SnapshotMessage["role"],
      content: m.content,
      createdAt: toIso(m.createdAt),
    })),
    approvedTargets: new Set(),
    queryCache: getThreadQueryCache(threadId),
    hydrateCount: 1,
    hydrateMs: durationMs,
  };
}

export function buildSnapshotPromptContext(snapshot: RunSnapshot): string {
  const datasetLines = Array.from(snapshot.datasets.values()).map((ds) => {
    const colSummary = ds.columns
      .map((c) => `${c.name}:${c.type}(${c.role}${c.unit ? `,${c.unit}` : ""})`)
      .join(", ");
    return `  - ${ds.id} name="${ds.name}" kind=${ds.kind} v${ds.version} rows=${ds.rowCount} cols=[${colSummary}]`;
  });

  const recipeLines = Array.from(snapshot.recipes.values()).map(
    (r) => `  - ${r.id} name="${r.name}" v${r.version} desc="${r.description}"`,
  );

  const canvasLines = Array.from(snapshot.canvases.values()).map((c) => {
    const comps = Array.from(snapshot.components.values()).filter(
      (comp) => comp.canvasId === c.id,
    );
    const compStr =
      comps.length > 0
        ? comps
            .map((comp) => {
              const appNote =
                comp.appearance && !isDefaultAppearance(comp.appearance)
                  ? `,bg=${comp.appearance.background}`
                  : "";
              return `${comp.id}:${comp.componentType}("${comp.title}",ds=${comp.datasetId ?? "none"}${appNote})`;
            })
            .join(", ")
        : "empty";
    return `  - ${c.id} name="${c.name}" widgets=[${compStr}]`;
  });

  return [
    `Thread context (workspace=${snapshot.workspaceId}, thread=${snapshot.threadId}):`,
    datasetLines.length > 0
      ? `- Datasets:\n${datasetLines.join("\n")}`
      : "- Datasets: none uploaded yet",
    recipeLines.length > 0
      ? `- Recipes:\n${recipeLines.join("\n")}`
      : "- Recipes: none",
    canvasLines.length > 0
      ? `- Canvases:\n${canvasLines.join("\n")}`
      : "- Canvases: none",
  ].join("\n");
}
