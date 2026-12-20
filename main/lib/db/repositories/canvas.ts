import { and, asc, eq } from "drizzle-orm";
import { AppApiError } from "@/lib/api-error";
import {
  canvases,
  canvasWidgets,
  type CanvasRow,
} from "@/lib/db/schema";
import type {
  AnalysisTemplateId,
  CanvasSection,
  CanvasWidgetSpec,
  WidgetType,
} from "@/lib/analysis";
import type { DbOrTx, DbTx } from "./workspaces";

export async function ensureCanvasForWorkspace(
  tx: DbTx,
  workspaceId: string,
): Promise<CanvasRow> {
  await tx
    .insert(canvases)
    .values({
      workspaceId,
      name: "Utama",
      templateId: "ringkasan_eksekutif",
    })
    .onConflictDoNothing({ target: canvases.workspaceId });

  const [row] = await tx
    .select()
    .from(canvases)
    .where(eq(canvases.workspaceId, workspaceId))
    .limit(1);

  return row;
}

export async function replaceCanvasWidgets(
  tx: DbTx,
  workspaceId: string,
  templateId: AnalysisTemplateId | null,
  widgets: CanvasWidgetSpec[],
): Promise<void> {
  const now = new Date();
  const canvas = await ensureCanvasForWorkspace(tx, workspaceId);

  if (templateId !== null) {
    await tx
      .update(canvases)
      .set({ templateId, updatedAt: now })
      .where(eq(canvases.id, canvas.id));
  }

  await tx.delete(canvasWidgets).where(eq(canvasWidgets.canvasId, canvas.id));

  if (widgets.length > 0) {
    await tx.insert(canvasWidgets).values(
      widgets.map((w, idx) => ({
        canvasId: canvas.id,
        workspaceId,
        widgetKey: w.id,
        section: w.section,
        type: w.type,
        title: w.judul,
        sourceKey: w.sumber,
        options: w.opsi ?? {},
        position: idx,
        updatedAt: now,
      })),
    );
  }
}

export async function patchCanvasWidget(
  tx: DbTx,
  workspaceId: string,
  widgetKey: string,
  patch: Partial<Pick<CanvasWidgetSpec, "type" | "judul" | "sumber">>,
): Promise<CanvasWidgetSpec> {
  const [existing] = await tx
    .select()
    .from(canvasWidgets)
    .where(
      and(
        eq(canvasWidgets.workspaceId, workspaceId),
        eq(canvasWidgets.widgetKey, widgetKey),
      ),
    )
    .limit(1);

  if (!existing) {
    throw new AppApiError(
      "VALIDATION_ERROR",
      `Widget "${widgetKey}" tidak ditemukan.`,
      404,
    );
  }

  const [updated] = await tx
    .update(canvasWidgets)
    .set({
      ...(patch.type ? { type: patch.type } : {}),
      ...(patch.judul ? { title: patch.judul } : {}),
      ...(patch.sumber ? { sourceKey: patch.sumber } : {}),
      updatedAt: new Date(),
    })
    .where(eq(canvasWidgets.id, existing.id))
    .returning();

  return {
    id: updated.widgetKey,
    section: updated.section as CanvasSection,
    type: updated.type as WidgetType,
    judul: updated.title,
    sumber: updated.sourceKey,
    opsi: (updated.options as Record<string, string | number | boolean>) ?? {},
  };
}

export async function listCanvasWidgets(
  db: DbOrTx,
  workspaceId: string,
): Promise<CanvasWidgetSpec[]> {
  const rows = await db
    .select()
    .from(canvasWidgets)
    .where(eq(canvasWidgets.workspaceId, workspaceId))
    .orderBy(asc(canvasWidgets.position));

  return rows.map((w) => ({
    id: w.widgetKey,
    section: w.section as CanvasSection,
    type: w.type as WidgetType,
    judul: w.title,
    sumber: w.sourceKey,
    opsi: (w.options as Record<string, string | number | boolean>) ?? {},
  }));
}
