import { transferGroup } from "@/lib/transfer-group";
import { frameBase as canvases } from "@/lib/db/schema/datasets";
import { MAX_COMPONENTS_PER_FRAME } from "./canvas";
import { and, eq, inArray } from "drizzle-orm";
import { AppApiError } from "@/lib/api-error";
import { getDb } from "../client";
import {
  canvasComponents,
  canvasLinks,
  canvasForms,
  canvasFormInputs,
} from "../schema";
import { lockWorkspace } from "../repositories/workspaces";
import {
  listComponentsByCanvas,
  renumberCanvasComponents,
} from "../repositories/canvas";
import { insertCanvasRevision } from "../repositories/revisions";
import { appendAuditLog } from "../repositories/audit";

export async function transferWidgets(
  workspaceId: string,
  actorId: string,
  threadId: string,
  widgetId: string,
  destination: string,
  expectedGroup?: string[],
) {
  return getDb().transaction(async (tx) => {
    await lockWorkspace(tx, workspaceId, actorId);
    const frames = await tx
      .select()
      .from(canvases)
      .where(
        and(
          eq(canvases.workspaceId, workspaceId),
          eq(canvases.threadId, threadId),
        ),
      );
    const [widget] = await tx
      .select()
      .from(canvasComponents)
      .where(
        and(
          eq(canvasComponents.workspaceId, workspaceId),
          eq(canvasComponents.id, widgetId),
        ),
      );
    if (
      !widget ||
      ![widget.canvasId, destination].every((id) =>
        frames.some((f) => f.id === id),
      )
    )
      throw new AppApiError(
        "CANVAS_NOT_FOUND",
        "Pilih dua kanvas dalam percakapan yang sama.",
        404,
      );
    const source = widget.canvasId;
    if (source === destination)
      return {
        canvas_id: destination,
        urutan: widget.position,
        moved: [widgetId],
      };
    const original = await listComponentsByCanvas(tx, workspaceId, source);
    const existing = await listComponentsByCanvas(tx, workspaceId, destination);
    const links = await tx
      .select()
      .from(canvasLinks)
      .where(eq(canvasLinks.workspaceId, workspaceId));
    const inputs = await tx
      .select({
        form: canvasForms.id,
        input: canvasFormInputs.inputComponentId,
      })
      .from(canvasFormInputs)
      .innerJoin(canvasForms, eq(canvasForms.id, canvasFormInputs.formId))
      .where(
        and(
          eq(canvasForms.workspaceId, workspaceId),
          eq(canvasForms.canvasId, source),
        ),
      );
    const { group, forms, moved } = transferGroup(
      widgetId,
      new Set(original.map((c) => c.id)),
      links,
      inputs,
    );
    if (
      expectedGroup &&
      (moved.length !== expectedGroup.length ||
        moved.some((id) => !expectedGroup.includes(id)))
    )
      throw new AppApiError(
        "VALIDATION_ERROR",
        "Grup berubah. Pilih ulang komponen yang ingin dipindahkan.",
        409,
      );
    if (moved.length !== group.size)
      throw new AppApiError(
        "VALIDATION_ERROR",
        "Periksa koneksi antarformulir sebelum memindahkan.",
        409,
      );
    if (existing.length + moved.length > MAX_COMPONENTS_PER_FRAME)
      throw new AppApiError(
        "VALIDATION_ERROR",
        "Kanvas tujuan tidak cukup untuk semua komponen terkait.",
        409,
      );
    const start = Math.max(-1, ...existing.map((c) => c.position)) + 1;
    for (const [i, id] of moved.entries())
      await tx
        .update(canvasComponents)
        .set({
          canvasId: destination,
          position: start + i,
          updatedAt: new Date(),
        })
        .where(eq(canvasComponents.id, id));
    if (forms.size)
      await tx
        .update(canvasForms)
        .set({ canvasId: destination, updatedAt: new Date() })
        .where(inArray(canvasForms.id, [...forms]));
    await renumberCanvasComponents(
      tx,
      workspaceId,
      source,
      original.filter((c) => !group.has(c.id)).map((c) => c.id),
    );
    await renumberCanvasComponents(tx, workspaceId, destination, [
      ...existing.map((c) => c.id),
      ...moved,
    ]);
    const snapshot = { op: "widgets_transferred", source, destination, moved };
    await appendAuditLog(tx, {
      workspaceId,
      actor: "agen",
      actorId,
      action: "Memindahkan komponen",
      target: widgetId,
      beforeValue: { source },
      afterValue: snapshot,
    });
    for (const canvasId of [source, destination])
      await insertCanvasRevision(tx, {
        workspaceId,
        canvasId,
        actor: "agent",
        snapshot,
      });
    return {
      canvas_id: destination,
      urutan: existing.length + moved.indexOf(widgetId),
      moved,
    };
  });
}
