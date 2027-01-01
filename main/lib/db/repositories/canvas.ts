import { frameBase as canvases } from "@/lib/db/schema/datasets";
import { and, asc, eq, or } from "drizzle-orm";
import {
  canvasComponents,
  canvasLinks,
  type CanvasBaseRow,
  type CanvasComponentRow,
  type CanvasLinkRow,
} from "@/lib/db/schema";
import type { DbOrTx, DbTx } from "./workspaces";

export async function listFrames(
  db: DbOrTx,
  workspaceId: string,
  options: { threadId?: string } = {},
): Promise<CanvasBaseRow[]> {
  return db
    .select()
    .from(canvases)
    .where(
      options.threadId
        ? and(
            eq(canvases.workspaceId, workspaceId),
            eq(canvases.threadId, options.threadId),
          )
        : eq(canvases.workspaceId, workspaceId),
    )
    .orderBy(asc(canvases.position), asc(canvases.createdAt));
}

export async function findFrameById(
  db: DbOrTx,
  workspaceId: string,
  canvasId: string,
): Promise<CanvasBaseRow | null> {
  const [row] = await db
    .select()
    .from(canvases)
    .where(and(eq(canvases.workspaceId, workspaceId), eq(canvases.id, canvasId)))
    .limit(1);
  return row ?? null;
}

export async function insertFrame(
  tx: DbTx,
  params: {
    workspaceId: string;
    threadId?: string | null;
    name: string;
    description: string | null;
    position: number;
    createdBy: string | null;
  },
): Promise<CanvasBaseRow> {
  const [row] = await tx
    .insert(canvases)
    .values({
      workspaceId: params.workspaceId,
      threadId: params.threadId ?? null,
      name: params.name,
      description: params.description,
      position: params.position,
      createdBy: params.createdBy,
    })
    .returning();
  return row;
}

export async function touchFrame(
  tx: DbTx,
  workspaceId: string,
  canvasId: string,
): Promise<void> {
  await tx
    .update(canvases)
    .set({ updatedAt: new Date() })
    .where(and(eq(canvases.workspaceId, workspaceId), eq(canvases.id, canvasId)));
}

export async function listComponentsByWorkspace(
  db: DbOrTx,
  workspaceId: string,
): Promise<CanvasComponentRow[]> {
  return db
    .select()
    .from(canvasComponents)
    .where(eq(canvasComponents.workspaceId, workspaceId))
    .orderBy(asc(canvasComponents.position), asc(canvasComponents.createdAt));
}

export async function listComponentsByCanvas(
  db: DbOrTx,
  workspaceId: string,
  canvasId: string,
): Promise<CanvasComponentRow[]> {
  return db
    .select()
    .from(canvasComponents)
    .where(
      and(
        eq(canvasComponents.workspaceId, workspaceId),
        eq(canvasComponents.canvasId, canvasId),
      ),
    )
    .orderBy(asc(canvasComponents.position), asc(canvasComponents.createdAt));
}

export async function findComponentById(
  db: DbOrTx,
  workspaceId: string,
  componentId: string,
): Promise<CanvasComponentRow | null> {
  const [row] = await db
    .select()
    .from(canvasComponents)
    .where(
      and(
        eq(canvasComponents.workspaceId, workspaceId),
        eq(canvasComponents.id, componentId),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function deleteFrameRow(
  tx: DbTx,
  workspaceId: string,
  canvasId: string,
): Promise<boolean> {
  const [deleted] = await tx
    .delete(canvases)
    .where(and(eq(canvases.workspaceId, workspaceId), eq(canvases.id, canvasId)))
    .returning({ id: canvases.id });
  return Boolean(deleted);
}

export async function insertComponent(
  tx: DbTx,
  params: {
    canvasId: string;
    workspaceId: string;
    componentType: string;
    title: string;
    sourceKey: string | null;
    datasetId?: string | null;
    datasetVersion?: number | null;
    mapping?: Record<string, unknown>;
    provenance?: Record<string, unknown>;
    props: Record<string, unknown>;
    appearance?: Record<string, unknown>;
    position: number;
    size: string;
    createdBy: string | null;
  },
): Promise<CanvasComponentRow> {
  const [row] = await tx
    .insert(canvasComponents)
    .values({
      canvasId: params.canvasId,
      workspaceId: params.workspaceId,
      componentType: params.componentType,
      title: params.title,
      sourceKey: params.sourceKey,
      datasetId: params.datasetId ?? null,
      datasetVersion: params.datasetVersion ?? null,
      mapping: params.mapping ?? {},
      provenance: params.provenance ?? {},
      props: params.props,
      appearance: params.appearance ?? {},
      inputValue: null,
      position: params.position,
      size: params.size,
      createdBy: params.createdBy,
    })
    .returning();
  return row;
}

export async function updateComponentRow(
  tx: DbTx,
  workspaceId: string,
  componentId: string,
  patch: Partial<{
    componentType: string;
    title: string;
    sourceKey: string | null;
    datasetId: string | null;
    datasetVersion: number | null;
    mapping: Record<string, unknown>;
    provenance: Record<string, unknown>;
    props: Record<string, unknown>;
    appearance: Record<string, unknown>;
    inputValue: number | string | boolean | Record<string, unknown> | null;
    size: string;
  }>,
): Promise<CanvasComponentRow> {
  const [row] = await tx
    .update(canvasComponents)
    .set({
      ...patch,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(canvasComponents.workspaceId, workspaceId),
        eq(canvasComponents.id, componentId),
      ),
    )
    .returning();
  return row;
}

export async function deleteComponentRow(
  tx: DbTx,
  workspaceId: string,
  componentId: string,
): Promise<void> {
  await tx
    .delete(canvasComponents)
    .where(
      and(
        eq(canvasComponents.workspaceId, workspaceId),
        eq(canvasComponents.id, componentId),
      ),
    );
}

// Two-pass offset avoids transient collisions on unique (canvas_id, position) with CHECK position >= 0.
export async function renumberCanvasComponents(
  tx: DbTx,
  workspaceId: string,
  canvasId: string,
  orderedIds: string[],
): Promise<void> {
  const now = new Date();
  const offset = 100_000;

  for (let i = 0; i < orderedIds.length; i += 1) {
    await tx
      .update(canvasComponents)
      .set({ position: offset + i, updatedAt: now })
      .where(
        and(
          eq(canvasComponents.workspaceId, workspaceId),
          eq(canvasComponents.canvasId, canvasId),
          eq(canvasComponents.id, orderedIds[i]),
        ),
      );
  }

  for (let i = 0; i < orderedIds.length; i += 1) {
    await tx
      .update(canvasComponents)
      .set({ position: i, updatedAt: now })
      .where(
        and(
          eq(canvasComponents.workspaceId, workspaceId),
          eq(canvasComponents.canvasId, canvasId),
          eq(canvasComponents.id, orderedIds[i]),
        ),
      );
  }
}

export async function listLinksByWorkspace(
  db: DbOrTx,
  workspaceId: string,
): Promise<CanvasLinkRow[]> {
  return db
    .select()
    .from(canvasLinks)
    .where(eq(canvasLinks.workspaceId, workspaceId))
    .orderBy(asc(canvasLinks.createdAt));
}

export async function findLinkById(
  db: DbOrTx,
  workspaceId: string,
  linkId: string,
): Promise<CanvasLinkRow | null> {
  const [row] = await db
    .select()
    .from(canvasLinks)
    .where(
      and(eq(canvasLinks.workspaceId, workspaceId), eq(canvasLinks.id, linkId)),
    )
    .limit(1);
  return row ?? null;
}

export async function listLinksTouchingComponent(
  db: DbOrTx,
  workspaceId: string,
  componentId: string,
): Promise<CanvasLinkRow[]> {
  return db
    .select()
    .from(canvasLinks)
    .where(
      and(
        eq(canvasLinks.workspaceId, workspaceId),
        or(
          eq(canvasLinks.sourceComponentId, componentId),
          eq(canvasLinks.targetComponentId, componentId),
        ),
      ),
    );
}

export async function insertLink(
  tx: DbTx,
  params: {
    workspaceId: string;
    sourceComponentId: string;
    sourcePort: string;
    targetComponentId: string;
    targetPort: string;
    relationKind?: "value" | "record_field" | "dataset_feed";
    config?: Record<string, unknown>;
    createdBy: string | null;
  },
): Promise<CanvasLinkRow> {
  const [row] = await tx
    .insert(canvasLinks)
    .values({
      workspaceId: params.workspaceId,
      sourceComponentId: params.sourceComponentId,
      sourcePort: params.sourcePort,
      targetComponentId: params.targetComponentId,
      targetPort: params.targetPort,
      relationKind: params.relationKind ?? "value",
      config: params.config ?? {},
      createdBy: params.createdBy,
    })
    .returning();
  return row;
}

export async function deleteLinkRow(
  tx: DbTx,
  workspaceId: string,
  linkId: string,
): Promise<void> {
  await tx
    .delete(canvasLinks)
    .where(
      and(eq(canvasLinks.workspaceId, workspaceId), eq(canvasLinks.id, linkId)),
    );
}
