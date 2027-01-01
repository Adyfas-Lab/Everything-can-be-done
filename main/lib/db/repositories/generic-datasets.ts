import { and, asc, desc, eq, inArray, lte, sql } from "drizzle-orm";
import type {
  ColumnMeta,
  DataRow,
  DatasetProvenance,
  GenericDatasetMeta,
} from "@/lib/data/types";
import { toIso } from "@/lib/db/mappers";
import { datasetRows, datasets, type DatasetRow } from "@/lib/db/schema";
import { log } from "@/lib/observability/log";
import type { DbOrTx, DbTx } from "./workspaces";

const ROW_INSERT_BATCH_SIZE = 250;
const DEFAULT_MAX_ROWS_PER_DATASET = 5000;

export function mapDatasetRowToMeta(row: DatasetRow): GenericDatasetMeta {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    threadId: row.threadId ?? "",
    name: row.name,
    kind: row.kind === "derived" ? "derived" : row.kind === "records" ? "records" : "raw",
    version: row.version,
    columns: (row.columns as ColumnMeta[]) ?? [],
    rowCount: row.rowCount,
    provenance: (row.provenance as DatasetProvenance) ?? {},
    contentHash: row.contentHash ?? null,
    createdByRole: row.createdByRole === "user" ? "user" : "agent",
    createdAt: toIso(row.createdAt),
  };
}

export async function createGenericDataset(
  tx: DbOrTx,
  input: {
    workspaceId: string;
    threadId: string;
    name: string;
    kind: "raw" | "derived" | "records";
    columns: ColumnMeta[];
    rows: DataRow[];
    provenance: DatasetProvenance;
    contentHash?: string | null;
    createdByRole: "user" | "agent";
    createdByUserId?: string | null;
    sourceFileIds?: string[];
    knownNextVersion?: number;
  },
): Promise<GenericDatasetMeta> {
  const safeName = input.name.trim().slice(0, 120) || "dataset";
  let nextVersion = input.knownNextVersion;
  if (nextVersion === undefined) {
    const [maxRow] = await tx
      .select({
        maxVersion: sql<number>`coalesce(max(${datasets.version}), 0)`,
      })
      .from(datasets)
      .where(and(eq(datasets.threadId, input.threadId), eq(datasets.name, safeName)));
    nextVersion = Number(maxRow?.maxVersion ?? 0) + 1;
  }
  const now = new Date();

  const [inserted] = await tx
    .insert(datasets)
    .values({
      workspaceId: input.workspaceId,
      threadId: input.threadId,
      name: safeName,
      kind: input.kind,
      version: nextVersion,
      sourceFileIds: input.sourceFileIds ?? input.provenance.fileIds ?? [],
      columns: input.columns,
      rowCount: input.rows.length,
      provenance: input.provenance,
      contentHash: input.contentHash ?? null,
      createdByRole: input.createdByRole,
      parameters: {},
      payload: {},
      isActive: true,
      createdBy: input.createdByUserId ?? null,
      createdAt: now,
    })
    .returning();

  for (let i = 0; i < input.rows.length; i += ROW_INSERT_BATCH_SIZE) {
    const chunk = input.rows.slice(i, i + ROW_INSERT_BATCH_SIZE);
    await tx.insert(datasetRows).values(
      chunk.map((data, idx) => ({
        workspaceId: input.workspaceId,
        datasetId: inserted.id,
        rowIndex: i + idx,
        data,
      })),
    );
  }

  log.info("dataset.created", {
    dataset_id: inserted.id,
    kind: input.kind,
    version: nextVersion,
    row_count: input.rows.length,
    created_by: input.createdByRole,
    origin: input.provenance.recipeId
      ? "recipe"
      : input.provenance.query
        ? "query"
        : input.provenance.parents?.length
          ? "snapshot_copy"
          : input.provenance.fileIds?.length
            ? "upload"
            : "inline",
  });

  return mapDatasetRowToMeta(inserted);
}

export async function listThreadDatasets(
  db: DbOrTx,
  workspaceId: string,
  threadId: string,
): Promise<GenericDatasetMeta[]> {
  const rows = await db
    .select()
    .from(datasets)
    .where(and(eq(datasets.workspaceId, workspaceId), eq(datasets.threadId, threadId)))
    .orderBy(desc(datasets.createdAt));

  return rows.map(mapDatasetRowToMeta);
}

export async function getThreadDatasetMeta(
  db: DbOrTx,
  workspaceId: string,
  threadId: string,
  datasetId: string,
): Promise<GenericDatasetMeta | null> {
  const [row] = await db
    .select()
    .from(datasets)
    .where(
      and(
        eq(datasets.workspaceId, workspaceId),
        eq(datasets.threadId, threadId),
        eq(datasets.id, datasetId),
      ),
    )
    .limit(1);

  return row ? mapDatasetRowToMeta(row) : null;
}

export async function getWorkspaceDatasetMeta(
  db: DbOrTx,
  workspaceId: string,
  datasetId: string,
): Promise<GenericDatasetMeta | null> {
  const [row] = await db
    .select()
    .from(datasets)
    .where(and(eq(datasets.workspaceId, workspaceId), eq(datasets.id, datasetId)))
    .limit(1);

  return row ? mapDatasetRowToMeta(row) : null;
}

export async function getWorkspaceDatasetMetasByIds(
  db: DbOrTx,
  workspaceId: string,
  datasetIds: string[],
): Promise<GenericDatasetMeta[]> {
  const uniqueIds = Array.from(new Set(datasetIds.filter(Boolean)));
  if (uniqueIds.length === 0) return [];
  const rows = await db
    .select()
    .from(datasets)
    .where(
      and(eq(datasets.workspaceId, workspaceId), inArray(datasets.id, uniqueIds)),
    );
  return rows.map(mapDatasetRowToMeta);
}

export async function loadDatasetRows(
  db: DbOrTx,
  workspaceId: string,
  datasetId: string,
  options?: { limit?: number; offset?: number },
): Promise<DataRow[]> {
  const baseQuery = db
    .select({ data: datasetRows.data })
    .from(datasetRows)
    .where(
      and(
        eq(datasetRows.workspaceId, workspaceId),
        eq(datasetRows.datasetId, datasetId),
      ),
    )
    .orderBy(asc(datasetRows.rowIndex));

  const rows =
    options?.limit !== undefined
      ? await baseQuery.limit(options.limit).offset(options.offset ?? 0)
      : await baseQuery;

  return rows.map((r) => (r.data as DataRow) ?? {});
}

export async function loadDatasetsRowsByIds(
  db: DbOrTx,
  workspaceId: string,
  datasetIds: string[],
  options?: { maxRowsPerDataset?: number },
): Promise<Map<string, DataRow[]>> {
  const result = new Map<string, DataRow[]>();
  const uniqueIds = Array.from(new Set(datasetIds.filter(Boolean)));
  if (uniqueIds.length === 0) return result;

  for (const id of uniqueIds) {
    result.set(id, []);
  }

  const maxRows = Math.max(
    1,
    Math.trunc(options?.maxRowsPerDataset ?? DEFAULT_MAX_ROWS_PER_DATASET),
  );
  const ranked = db
    .select({
      datasetId: datasetRows.datasetId,
      data: datasetRows.data,
      rn: sql<number>`row_number() over (partition by ${datasetRows.datasetId} order by ${datasetRows.rowIndex})`.as(
        "rn",
      ),
    })
    .from(datasetRows)
    .where(
      and(
        eq(datasetRows.workspaceId, workspaceId),
        inArray(datasetRows.datasetId, uniqueIds),
      ),
    )
    .as("ranked");

  const rows = await db
    .select({ datasetId: ranked.datasetId, data: ranked.data })
    .from(ranked)
    .where(lte(ranked.rn, maxRows))
    .orderBy(asc(ranked.datasetId), asc(ranked.rn));

  for (const row of rows) {
    const bucket = result.get(row.datasetId);
    if (bucket) {
      bucket.push((row.data as DataRow) ?? {});
    }
  }

  return result;
}

export async function updateDatasetColumns(
  db: DbOrTx,
  workspaceId: string,
  threadId: string,
  datasetId: string,
  columns: ColumnMeta[],
): Promise<GenericDatasetMeta | null> {
  const [updated] = await db
    .update(datasets)
    .set({ columns })
    .where(
      and(
        eq(datasets.workspaceId, workspaceId),
        eq(datasets.threadId, threadId),
        eq(datasets.id, datasetId),
      ),
    )
    .returning();

  if (!updated) return null;
  log.info("dataset.updated", {
    dataset_id: updated.id,
    column_count: columns.length,
  });
  return mapDatasetRowToMeta(updated);
}

export async function copyDatasetSnapshotToThread(
  tx: DbTx,
  input: {
    workspaceId: string;
    sourceThreadId: string;
    sourceDatasetId: string;
    targetThreadId: string;
    createdByUserId?: string | null;
  },
): Promise<{ dataset: GenericDatasetMeta; deduped: boolean } | null> {
  const sourceMeta = await getThreadDatasetMeta(
    tx,
    input.workspaceId,
    input.sourceThreadId,
    input.sourceDatasetId,
  );
  if (!sourceMeta) return null;

  if (sourceMeta.contentHash) {
    const [existing] = await tx
      .select()
      .from(datasets)
      .where(
        and(
          eq(datasets.workspaceId, input.workspaceId),
          eq(datasets.threadId, input.targetThreadId),
          eq(datasets.contentHash, sourceMeta.contentHash),
        ),
      )
      .limit(1);
    if (existing) {
      return { dataset: mapDatasetRowToMeta(existing), deduped: true };
    }
  }

  const rows = await loadDatasetRows(tx, input.workspaceId, sourceMeta.id);
  const copied = await createGenericDataset(tx, {
    workspaceId: input.workspaceId,
    threadId: input.targetThreadId,
    name: `${sourceMeta.name}_snapshot`,
    kind: sourceMeta.kind,
    columns: sourceMeta.columns,
    rows,
    provenance: {
      ...sourceMeta.provenance,
      parents: [
        ...(sourceMeta.provenance.parents ?? []),
        {
          threadId: input.sourceThreadId,
          datasetId: sourceMeta.id,
          version: sourceMeta.version,
        },
      ],
    },
    contentHash: sourceMeta.contentHash,
    createdByRole: "agent",
    createdByUserId: input.createdByUserId ?? null,
    sourceFileIds: sourceMeta.provenance.fileIds ?? [],
  });

  return { dataset: copied, deduped: false };
}

export async function deleteThreadDataset(
  db: DbOrTx,
  workspaceId: string,
  threadId: string,
  datasetId: string,
): Promise<boolean> {
  const [deleted] = await db
    .delete(datasets)
    .where(
      and(
        eq(datasets.workspaceId, workspaceId),
        eq(datasets.threadId, threadId),
        eq(datasets.id, datasetId),
      ),
    )
    .returning({ id: datasets.id });
  return Boolean(deleted);
}
