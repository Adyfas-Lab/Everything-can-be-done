import { AppApiError } from "@/lib/api-error";
import {
  compactAppearanceForStorage,
  DEFAULT_COMPONENT_APPEARANCE,
  normalizeAppearance,
  validateAppearance,
} from "@/lib/ai-ui/appearance";
import {
  getComponentManifest,
  getPortShape,
  isCatalogComponent,
} from "@/lib/ai-ui/catalog";
import { detectCyclePath } from "@/lib/ai-ui/resolver";
import {
  FileInputRefSchema,
  validateComponentConfigProps,
  type ComponentConfigPropsValidation,
  type CanvasSize,
  type InputFieldValue,
  type WidgetComponentType,
} from "@/lib/ai-ui/schemas";
import { getDb } from "@/lib/db/client";
import {
  deleteComponentRow,
  deleteFrameRow,
  deleteLinkRow,
  findComponentById,
  findFrameById,
  findLinkById,
  insertComponent,
  insertFrame,
  insertLink,
  listComponentsByCanvas,
  listComponentsByWorkspace,
  listFrames,
  listLinksByWorkspace,
  listLinksTouchingComponent,
  renumberCanvasComponents,
  touchFrame,
  updateComponentRow,
} from "@/lib/db/repositories/canvas";
import { insertCanvasRevision } from "@/lib/db/repositories/revisions";
import { getWorkspaceDatasetMeta } from "@/lib/db/repositories/generic-datasets";
import { lockWorkspace } from "@/lib/db/repositories/workspaces";
import { log } from "@/lib/observability/log";

export const MAX_FRAMES_PER_WORKSPACE = 12;
export const MAX_COMPONENTS_PER_FRAME = 50;

function propsValidationError(
  check: Extract<ComponentConfigPropsValidation, { ok: false }>,
): AppApiError {
  return new AppApiError("VALIDATION_ERROR", check.error, 400, {
    ...(check.field ? { field: check.field } : {}),
    ...(check.suggestions?.length ? { suggestions: check.suggestions } : {}),
    issues: check.issues,
  });
}
export const MAX_LINKS_PER_WORKSPACE = 100;

function readInputValue(raw: unknown): InputFieldValue {
  if (typeof raw === "number" || typeof raw === "string" || typeof raw === "boolean") {
    return raw;
  }
  if (typeof raw === "object" && raw !== null && !Array.isArray(raw)) {
    const parsed = FileInputRefSchema.safeParse(raw);
    return parsed.success ? parsed.data : null;
  }
  return null;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValueCompatibleWithInputProps(
  props: Record<string, unknown>,
  value: InputFieldValue,
): { ok: true; normalized: InputFieldValue } | { ok: false; error: string } {
  if (value === null) {
    return { ok: true, normalized: null };
  }

  const inputType = props.input_type;
  if (inputType === "number") {
    if (typeof value !== "number" || !Number.isFinite(value)) {
      return { ok: false, error: "Nilai input harus berupa angka finite." };
    }
    if (typeof props.min === "number" && value < props.min) {
      return { ok: false, error: `Nilai tidak boleh kurang dari ${props.min}.` };
    }
    if (typeof props.max === "number" && value > props.max) {
      return { ok: false, error: `Nilai tidak boleh lebih dari ${props.max}.` };
    }
    return { ok: true, normalized: value };
  }

  if (inputType === "text") {
    if (typeof value !== "string") {
      return { ok: false, error: "Nilai input harus berupa teks." };
    }
    const maxLen = typeof props.max_length === "number" ? props.max_length : 500;
    const trimmed = value.trim();
    if (trimmed.length > maxLen) {
      return { ok: false, error: `Nilai teks maksimal ${maxLen} karakter.` };
    }
    return { ok: true, normalized: trimmed };
  }

  if (inputType === "date") {
    if (typeof value !== "string" || !ISO_DATE_RE.test(value)) {
      return { ok: false, error: "Nilai tanggal harus berformat YYYY-MM-DD." };
    }
    if (typeof props.min_date === "string" && value < props.min_date) {
      return { ok: false, error: `Tanggal tidak boleh sebelum ${props.min_date}.` };
    }
    if (typeof props.max_date === "string" && value > props.max_date) {
      return { ok: false, error: `Tanggal tidak boleh setelah ${props.max_date}.` };
    }
    return { ok: true, normalized: value };
  }

  if (inputType === "checkbox") {
    if (typeof value !== "boolean") {
      return { ok: false, error: "Nilai checkbox harus boolean (true/false)." };
    }
    return { ok: true, normalized: value };
  }

  if (inputType === "file") {
    if (typeof value !== "object" || Array.isArray(value)) {
      return { ok: false, error: "Nilai file harus berupa referensi file tervalidasi." };
    }
    const parsed = FileInputRefSchema.safeParse(value);
    if (!parsed.success) {
      return { ok: false, error: "Referensi file tidak valid." };
    }
    return { ok: true, normalized: parsed.data };
  }

  if (inputType === "select") {
    if (typeof value !== "string") {
      return { ok: false, error: "Nilai pilihan harus berupa teks." };
    }
    const options = Array.isArray(props.options) ? (props.options as string[]) : [];
    if (!options.includes(value)) {
      return {
        ok: false,
        error: `Pilihan "${value}" tidak tersedia dalam daftar options.`,
      };
    }
    return { ok: true, normalized: value };
  }

  return { ok: false, error: "Konfigurasi input_type tidak valid." };
}

export async function createCanvasService(params: {
  workspaceId: string;
  actorId: string;
  threadId?: string | null;
  nama: string;
  deskripsi?: string | null;
}) {
  const nama = params.nama.trim();
  if (!nama || nama.length > 80) {
    throw new AppApiError(
      "VALIDATION_ERROR",
      "Nama frame harus berisi 1 sampai 80 karakter.",
      400,
    );
  }
  const deskripsi = params.deskripsi ? params.deskripsi.trim() : null;
  if (deskripsi && deskripsi.length > 300) {
    throw new AppApiError(
      "VALIDATION_ERROR",
      "Deskripsi frame maksimal 300 karakter.",
      400,
    );
  }

  const db = getDb();
  return db.transaction(async (tx) => {
    await lockWorkspace(tx, params.workspaceId, params.actorId);
    const existing = await listFrames(
      tx,
      params.workspaceId,
      params.threadId ? { threadId: params.threadId } : undefined,
    );
    if (existing.length >= MAX_FRAMES_PER_WORKSPACE) {
      throw new AppApiError(
        "VALIDATION_ERROR",
        `Jumlah frame maksimum per workspace adalah ${MAX_FRAMES_PER_WORKSPACE}.`,
        400,
      );
    }

    const row = await insertFrame(tx, {
      workspaceId: params.workspaceId,
      threadId: params.threadId ?? null,
      name: nama,
      description: deskripsi,
      position: existing.length,
      createdBy: params.actorId,
    });

    return {
      id: row.id,
      nama: row.name,
      deskripsi: row.description ?? null,
      urutan: row.position,
    };
  });
}

export async function listCanvasesService(params: { workspaceId: string }) {
  const db = getDb();
  const [frames, components, links] = await Promise.all([
    listFrames(db, params.workspaceId),
    listComponentsByWorkspace(db, params.workspaceId),
    listLinksByWorkspace(db, params.workspaceId),
  ]);

  const componentsByFrame = new Map<string, typeof components>();
  const frameByCompId = new Map<string, string>();
  for (const comp of components) {
    frameByCompId.set(comp.id, comp.canvasId);
    const list = componentsByFrame.get(comp.canvasId) ?? [];
    list.push(comp);
    componentsByFrame.set(comp.canvasId, list);
  }

  return frames.map((frame) => {
    const frameComps = componentsByFrame.get(frame.id) ?? [];
    const frameLinks = links.filter(
      (l) =>
        frameByCompId.get(l.sourceComponentId) === frame.id ||
        frameByCompId.get(l.targetComponentId) === frame.id,
    );
    return {
      id: frame.id,
      nama: frame.name,
      deskripsi: frame.description ?? null,
      urutan: frame.position,
      komponen: frameComps.map((c) => ({
        id: c.id,
        tipe: c.componentType,
        judul: c.title,
        sumber: c.sourceKey ?? null,
        props: (c.props as Record<string, unknown>) ?? {},
        appearance: normalizeAppearance(c.appearance),
        input_value: readInputValue(c.inputValue),
        ukuran: c.size as CanvasSize,
        urutan: c.position,
      })),
      link: frameLinks.map((l) => ({
        id: l.id,
        sumber_komponen_id: l.sourceComponentId,
        sumber_port: l.sourcePort,
        target_komponen_id: l.targetComponentId,
        target_port: l.targetPort,
      })),
    };
  });
}

export async function deleteCanvasService(params: {
  threadId: string;
  expectedName: string | undefined;
  expectedIds: string[];
  workspaceId: string;
  actorId: string;
  canvasId: string;
}) {
  const db = getDb();
  return db.transaction(async (tx) => {
    await lockWorkspace(tx, params.workspaceId, params.actorId);
    const frame = await findFrameById(tx, params.workspaceId, params.canvasId);
    if (!frame) {
      throw new AppApiError(
        "CANVAS_NOT_FOUND",
        `Canvas frame "${params.canvasId}" not found.`,
        404,
      );
    }

    const removedComponents = await listComponentsByCanvas(
      tx,
      params.workspaceId,
      params.canvasId,
    );
    if (
      frame.threadId !== params.threadId ||
      frame.name !== params.expectedName ||
      removedComponents
        .map((c) => c.id)
        .sort()
        .join() !== params.expectedIds.join()
    )
      throw new AppApiError("VALIDATION_ERROR", "Kanvas telah berubah.", 409);
    await deleteFrameRow(tx, params.workspaceId, params.canvasId);
    await insertCanvasRevision(tx, {
      workspaceId: params.workspaceId,
      canvasId: null,
      actor: "agent",
      snapshot: {
        op: "canvas_deleted",
        deleted_canvas_id: frame.id,
        deleted_name: frame.name,
        removed_component_count: removedComponents.length,
      },
    });
    log.info("widget.deleted", {
      canvas_id: frame.id,
      kind: "canvas",
      removed_component_count: removedComponents.length,
    });
    return {
      deleted_id: frame.id,
      removed_component_count: removedComponents.length,
    };
  });
}

function validateSourceForType(
  type: WidgetComponentType,
  sourceKey: string | null,
  datasetId: string | null,
): void {
  if (type === "input_field") {
    if (sourceKey !== null || datasetId !== null) {
      throw new AppApiError(
        "COMPONENT_INCOMPATIBLE",
        "input_field cannot bind to a source_key or dataset_id.",
        400,
      );
    }
    return;
  }
  // Widgets bind dynamically via datasetId + mapping; legacy sourceKey is accepted only when null/optional.
}

export async function addComponentService(params: {
  workspaceId: string;
  actorId: string;
  canvasId: string;
  tipe: string;
  judul: string;
  sumber?: string | null;
  datasetId?: string | null;
  datasetVersion?: number | null;
  mapping?: Record<string, unknown>;
  provenance?: Record<string, unknown>;
  props?: unknown;
  appearance?: unknown;
  ukuran?: CanvasSize;
  setelahId?: string | null;
  runId?: string | null;
}) {
  if (!isCatalogComponent(params.tipe)) {
    throw new AppApiError(
      "VALIDATION_ERROR",
      `Component type "${params.tipe}" is not registered.`,
      400,
    );
  }
  const type = params.tipe;
  const manifest = getComponentManifest(type);
  const judul = params.judul.trim();
  if (!judul || judul.length > 120) {
    throw new AppApiError(
      "VALIDATION_ERROR",
      "Widget title must be 1 to 120 characters.",
      400,
    );
  }

  const sourceKey =
    params.sumber === undefined || params.sumber === null || params.sumber.trim() === ""
      ? null
      : params.sumber.trim();
  const datasetId = params.datasetId?.trim() || null;
  validateSourceForType(type, sourceKey, datasetId);

  const propsCheck = validateComponentConfigProps(type, params.props);
  if (!propsCheck.ok) {
    throw propsValidationError(propsCheck);
  }

  const appearanceCheck = validateAppearance(params.appearance);
  if (!appearanceCheck.ok) {
    throw new AppApiError("VALIDATION_ERROR", appearanceCheck.error, 400);
  }
  const normalizedAppearance = appearanceCheck.data;

  const ukuran: CanvasSize = params.ukuran ?? manifest.defaultSize;

  const db = getDb();
  return db.transaction(async (tx) => {
    await lockWorkspace(tx, params.workspaceId, params.actorId);
    const frame = await findFrameById(tx, params.workspaceId, params.canvasId);
    if (!frame) {
      throw new AppApiError(
        "CANVAS_NOT_FOUND",
        `Canvas frame "${params.canvasId}" not found.`,
        404,
      );
    }

    if (datasetId) {
      const ds = await getWorkspaceDatasetMeta(tx, params.workspaceId, datasetId);
      if (!ds) {
        throw new AppApiError(
          "DATASET_NOT_FOUND",
          `Dataset "${datasetId}" not found in workspace.`,
          404,
        );
      }
    }

    const existing = await listComponentsByCanvas(
      tx,
      params.workspaceId,
      params.canvasId,
    );
    if (existing.length >= MAX_COMPONENTS_PER_FRAME) {
      throw new AppApiError(
        "VALIDATION_ERROR",
        `Maximum widgets per frame is ${MAX_COMPONENTS_PER_FRAME}.`,
        400,
      );
    }

    let insertIndex = existing.length;
    if (params.setelahId) {
      const idx = existing.findIndex((c) => c.id === params.setelahId);
      if (idx === -1) {
        throw new AppApiError(
          "COMPONENT_NOT_FOUND",
          `Anchor component "${params.setelahId}" not found in this frame.`,
          404,
        );
      }
      insertIndex = idx + 1;
    }

    const maxPos = existing.reduce((m, c) => Math.max(m, c.position), -1);
    const inserted = await insertComponent(tx, {
      canvasId: params.canvasId,
      workspaceId: params.workspaceId,
      componentType: type,
      title: judul,
      sourceKey,
      datasetId,
      datasetVersion: params.datasetVersion ?? null,
      mapping: params.mapping ?? {},
      provenance: params.provenance ?? {},
      props: propsCheck.data,
      appearance: compactAppearanceForStorage(normalizedAppearance),
      position: maxPos + 1,
      size: ukuran,
      createdBy: params.actorId,
    });

    if (insertIndex < existing.length || maxPos + 1 !== existing.length) {
      const orderedIds = existing.map((c) => c.id);
      orderedIds.splice(insertIndex, 0, inserted.id);
      await renumberCanvasComponents(
        tx,
        params.workspaceId,
        params.canvasId,
        orderedIds,
      );
    }

    await touchFrame(tx, params.workspaceId, params.canvasId);
    await insertCanvasRevision(tx, {
      workspaceId: params.workspaceId,
      canvasId: params.canvasId,
      actor: "agent",
      runId: params.runId ?? null,
      snapshot: {
        op: "widget_created",
        widget_id: inserted.id,
        canvas_id: inserted.canvasId,
        component_type: inserted.componentType,
        title: inserted.title,
        dataset_id: inserted.datasetId ?? null,
        dataset_version: inserted.datasetVersion ?? null,
        mapping: (inserted.mapping as Record<string, unknown>) ?? {},
        size: inserted.size,
        position: insertIndex,
      },
    });

    log.info("widget.created", {
      canvas_id: inserted.canvasId,
      widget_id: inserted.id,
      component_type: inserted.componentType,
      dataset_id: inserted.datasetId ?? null,
      actor: "agent",
    });

    return {
      id: inserted.id,
      canvas_id: inserted.canvasId,
      tipe: inserted.componentType as WidgetComponentType,
      judul: inserted.title,
      sumber: inserted.sourceKey ?? null,
      dataset_id: inserted.datasetId ?? null,
      dataset_version: inserted.datasetVersion ?? null,
      mapping: (inserted.mapping as Record<string, unknown>) ?? {},
      props: (inserted.props as Record<string, unknown>) ?? {},
      appearance: normalizeAppearance(inserted.appearance),
      ...(appearanceCheck.warnings.length > 0 ? { warnings: appearanceCheck.warnings } : {}),
      input_value: null,
      ukuran: inserted.size as CanvasSize,
      urutan: insertIndex,
    };
  });
}

export async function updateComponentService(params: {
  workspaceId: string;
  actorId: string;
  komponenId: string;
  runId?: string | null;
  patch: {
    judul?: string;
    sumber?: string | null;
    datasetId?: string | null;
    datasetVersion?: number | null;
    mapping?: Record<string, unknown>;
    provenance?: Record<string, unknown>;
    props?: unknown;
    appearance?: unknown;
    ukuran?: CanvasSize;
    tipe?: string;
  };
}) {
  const db = getDb();
  return db.transaction(async (tx) => {
    await lockWorkspace(tx, params.workspaceId, params.actorId);
    const existing = await findComponentById(
      tx,
      params.workspaceId,
      params.komponenId,
    );
    if (!existing) {
      throw new AppApiError(
        "COMPONENT_NOT_FOUND",
        `Komponen "${params.komponenId}" tidak ditemukan.`,
        404,
      );
    }

    const nextTypeStr = params.patch.tipe ?? existing.componentType;
    if (!isCatalogComponent(nextTypeStr)) {
      throw new AppApiError(
        "VALIDATION_ERROR",
        `Tipe komponen "${nextTypeStr}" tidak terdaftar di katalog.`,
        400,
      );
    }
    const nextType = nextTypeStr;
    const typeChanged = nextType !== existing.componentType;

    const nextTitle =
      params.patch.judul !== undefined ? params.patch.judul.trim() : existing.title;
    if (!nextTitle || nextTitle.length > 120) {
      throw new AppApiError(
        "VALIDATION_ERROR",
        "Judul komponen harus berisi 1 sampai 120 karakter.",
        400,
      );
    }

    const nextSourceKey =
      params.patch.sumber !== undefined
        ? params.patch.sumber === null || params.patch.sumber.trim() === ""
          ? null
          : params.patch.sumber.trim()
        : existing.sourceKey ?? null;
    const nextDatasetId =
      params.patch.datasetId !== undefined
        ? params.patch.datasetId?.trim() || null
        : existing.datasetId ?? null;
    const nextDatasetVersion =
      params.patch.datasetVersion !== undefined
        ? params.patch.datasetVersion
        : existing.datasetVersion ?? null;
    const nextMapping =
      params.patch.mapping !== undefined
        ? params.patch.mapping
        : (existing.mapping as Record<string, unknown>) ?? {};
    const nextProvenance =
      params.patch.provenance !== undefined
        ? params.patch.provenance
        : (existing.provenance as Record<string, unknown>) ?? {};
    validateSourceForType(nextType, nextSourceKey, nextDatasetId);

    if (nextDatasetId) {
      const ds = await getWorkspaceDatasetMeta(tx, params.workspaceId, nextDatasetId);
      if (!ds) {
        throw new AppApiError(
          "DATASET_NOT_FOUND",
          `Dataset "${nextDatasetId}" not found in workspace.`,
          404,
        );
      }
    }

    let nextProps = (existing.props as Record<string, unknown>) ?? {};
    if (params.patch.props !== undefined) {
      const checked = validateComponentConfigProps(nextType, params.patch.props);
      if (!checked.ok) {
        throw propsValidationError(checked);
      }
      nextProps = checked.data;
    } else if (typeChanged) {
      const checked = validateComponentConfigProps(nextType, {});
      if (!checked.ok) {
        throw propsValidationError(checked);
      }
      nextProps = checked.data;
    }

    const existingValue = readInputValue(existing.inputValue);
    if (existing.componentType === "input_field" && nextType !== "input_field" && existingValue !== null) {
      throw new AppApiError(
        "COMPONENT_INCOMPATIBLE",
        "Tidak dapat mengubah tipe input_field yang sudah berisi nilai pengguna.",
        409,
      );
    }

    const touchingLinks = await listLinksTouchingComponent(
      tx,
      params.workspaceId,
      existing.id,
    );
    if (touchingLinks.length > 0) {
      const allComps = await listComponentsByWorkspace(tx, params.workspaceId);
      const compMap = new Map(allComps.map((c) => [c.id, c]));

      for (const link of touchingLinks) {
        const isSource = link.sourceComponentId === existing.id;
        const srcComp = isSource ? null : compMap.get(link.sourceComponentId);
        const tgtComp = !isSource ? null : compMap.get(link.targetComponentId);

        const srcShape = isSource
          ? getPortShape(nextType, nextProps, "output", link.sourcePort)
          : srcComp && isCatalogComponent(srcComp.componentType)
            ? getPortShape(
                srcComp.componentType,
                (srcComp.props as Record<string, unknown>) ?? {},
                "output",
                link.sourcePort,
              )
            : null;
        const tgtShape = !isSource
          ? getPortShape(nextType, nextProps, "input", link.targetPort)
          : tgtComp && isCatalogComponent(tgtComp.componentType)
            ? getPortShape(
                tgtComp.componentType,
                (tgtComp.props as Record<string, unknown>) ?? {},
                "input",
                link.targetPort,
              )
            : null;

        if (!srcShape || !tgtShape || srcShape !== tgtShape) {
          throw new AppApiError(
            "COMPONENT_INCOMPATIBLE",
            "Perubahan tipe/props tidak kompatibel dengan link yang masih terpasang. Putus link terlebih dahulu.",
            409,
          );
        }
      }
    }

    if (nextType === "input_field" && existing.inputValue !== null) {
      const inputCheck = isValueCompatibleWithInputProps(nextProps, existingValue);
      if (!inputCheck.ok) {
        throw new AppApiError(
          "COMPONENT_INCOMPATIBLE",
          `Perubahan konfigurasi input tidak cocok dengan nilai tersimpan: ${inputCheck.error}`,
          409,
        );
      }
    }

    const existingAppearance = normalizeAppearance(existing.appearance);
    let nextAppearance = existingAppearance;
    let appearanceWarnings: string[] = [];
    if (params.patch.appearance !== undefined) {
      const checked = validateAppearance(params.patch.appearance);
      if (!checked.ok) {
        throw new AppApiError("VALIDATION_ERROR", checked.error, 400);
      }
      nextAppearance = checked.data;
      appearanceWarnings = checked.warnings;
    }

    const updated = await updateComponentRow(tx, params.workspaceId, existing.id, {
      componentType: nextType,
      title: nextTitle,
      sourceKey: nextSourceKey,
      datasetId: nextDatasetId,
      datasetVersion: nextDatasetVersion,
      mapping: nextMapping,
      provenance: nextProvenance,
      props: nextProps,
      appearance: compactAppearanceForStorage(nextAppearance ?? DEFAULT_COMPONENT_APPEARANCE),
      size: params.patch.ukuran ?? existing.size,
    });
    await touchFrame(tx, params.workspaceId, existing.canvasId);
    await insertCanvasRevision(tx, {
      workspaceId: params.workspaceId,
      canvasId: updated.canvasId,
      actor: "agent",
      runId: params.runId ?? null,
      snapshot: {
        op: "widget_updated",
        widget_id: updated.id,
        canvas_id: updated.canvasId,
        component_type: updated.componentType,
        title: updated.title,
        dataset_id: updated.datasetId ?? null,
        dataset_version: updated.datasetVersion ?? null,
        mapping: (updated.mapping as Record<string, unknown>) ?? {},
        size: updated.size,
      },
    });
    log.info("widget.updated", {
      canvas_id: updated.canvasId,
      widget_id: updated.id,
      dataset_id: updated.datasetId ?? null,
      actor: "agent",
    });

    return {
      id: updated.id,
      canvas_id: updated.canvasId,
      tipe: updated.componentType as WidgetComponentType,
      judul: updated.title,
      sumber: updated.sourceKey ?? null,
      dataset_id: updated.datasetId ?? null,
      dataset_version: updated.datasetVersion ?? null,
      mapping: (updated.mapping as Record<string, unknown>) ?? {},
      props: (updated.props as Record<string, unknown>) ?? {},
      appearance: normalizeAppearance(updated.appearance),
      ...(appearanceWarnings.length > 0 ? { warnings: appearanceWarnings } : {}),
      input_value: readInputValue(updated.inputValue),
      ukuran: updated.size as CanvasSize,
      urutan: updated.position,
    };
  });
}

export async function deleteComponentService(params: {
  workspaceId: string;
  actorId: string;
  komponenId: string;
}) {
  const db = getDb();
  return db.transaction(async (tx) => {
    await lockWorkspace(tx, params.workspaceId, params.actorId);
    const existing = await findComponentById(
      tx,
      params.workspaceId,
      params.komponenId,
    );
    if (!existing) {
      throw new AppApiError(
        "COMPONENT_NOT_FOUND",
        `Komponen "${params.komponenId}" tidak ditemukan.`,
        404,
      );
    }

    const links = await listLinksTouchingComponent(
      tx,
      params.workspaceId,
      existing.id,
    );
    const removedLinkIds = links.map((l) => l.id);

    await deleteComponentRow(tx, params.workspaceId, existing.id);

    const remaining = await listComponentsByCanvas(
      tx,
      params.workspaceId,
      existing.canvasId,
    );
    await renumberCanvasComponents(
      tx,
      params.workspaceId,
      existing.canvasId,
      remaining.map((c) => c.id),
    );
    await touchFrame(tx, params.workspaceId, existing.canvasId);
    await insertCanvasRevision(tx, {
      workspaceId: params.workspaceId,
      canvasId: existing.canvasId,
      actor: "agent",
      snapshot: {
        op: "widget_deleted",
        deleted_id: existing.id,
        canvas_id: existing.canvasId,
        removed_link_ids: removedLinkIds,
      },
    });
    log.info("widget.deleted", {
      canvas_id: existing.canvasId,
      widget_id: existing.id,
      removed_link_count: removedLinkIds.length,
      actor: "agent",
    });

    return {
      deleted_id: existing.id,
      removed_link_ids: removedLinkIds,
    };
  });
}

export async function moveComponentService(params: {
  workspaceId: string;
  actorId: string;
  komponenId: string;
  setelahId?: string | null;
  keUrutan?: number;
}) {
  const hasSetelah = params.setelahId !== undefined;
  const hasKeUrutan = params.keUrutan !== undefined;
  if (hasSetelah === hasKeUrutan) {
    throw new AppApiError(
      "VALIDATION_ERROR",
      "Kirim tepat satu dari setelah_id atau ke_urutan.",
      400,
    );
  }

  const db = getDb();
  return db.transaction(async (tx) => {
    await lockWorkspace(tx, params.workspaceId, params.actorId);
    const target = await findComponentById(
      tx,
      params.workspaceId,
      params.komponenId,
    );
    if (!target) {
      throw new AppApiError(
        "COMPONENT_NOT_FOUND",
        `Komponen "${params.komponenId}" tidak ditemukan.`,
        404,
      );
    }

    const frameComps = await listComponentsByCanvas(
      tx,
      params.workspaceId,
      target.canvasId,
    );
    const withoutTarget = frameComps
      .filter((c) => c.id !== target.id)
      .map((c) => c.id);

    let insertIdx = 0;
    if (hasKeUrutan) {
      if (
        typeof params.keUrutan !== "number" ||
        !Number.isInteger(params.keUrutan) ||
        params.keUrutan < 0 ||
        params.keUrutan >= frameComps.length
      ) {
        throw new AppApiError(
          "VALIDATION_ERROR",
          `ke_urutan harus di antara 0 dan ${Math.max(0, frameComps.length - 1)}.`,
          400,
        );
      }
      insertIdx = params.keUrutan;
    } else if (params.setelahId === null) {
      insertIdx = 0;
    } else {
      const anchorIdx = withoutTarget.indexOf(params.setelahId!);
      if (anchorIdx === -1) {
        throw new AppApiError(
          "COMPONENT_NOT_FOUND",
          `Komponen acuan "${params.setelahId}" tidak ditemukan di frame yang sama.`,
          404,
        );
      }
      insertIdx = anchorIdx + 1;
    }

    withoutTarget.splice(insertIdx, 0, target.id);
    await renumberCanvasComponents(
      tx,
      params.workspaceId,
      target.canvasId,
      withoutTarget,
    );
    await touchFrame(tx, params.workspaceId, target.canvasId);

    return {
      komponen_id: target.id,
      canvas_id: target.canvasId,
      urutan: insertIdx,
    };
  });
}

export async function connectComponentsService(params: {
  workspaceId: string;
  actorId: string;
  sumberKomponenId: string;
  sumberPort: string;
  targetKomponenId: string;
  targetPort: string;
}) {
  if (params.sumberKomponenId === params.targetKomponenId) {
    throw new AppApiError(
      "LINK_CYCLE",
      "Tidak dapat menghubungkan komponen ke dirinya sendiri.",
      409,
    );
  }

  const db = getDb();
  return db.transaction(async (tx) => {
    await lockWorkspace(tx, params.workspaceId, params.actorId);
    const [source, target, existingLinks] = await Promise.all([
      findComponentById(tx, params.workspaceId, params.sumberKomponenId),
      findComponentById(tx, params.workspaceId, params.targetKomponenId),
      listLinksByWorkspace(tx, params.workspaceId),
    ]);

    if (!source || !target) {
      throw new AppApiError(
        "COMPONENT_NOT_FOUND",
        "Komponen sumber atau target tidak ditemukan di workspace.",
        404,
      );
    }

    if (
      !isCatalogComponent(source.componentType) ||
      !isCatalogComponent(target.componentType)
    ) {
      throw new AppApiError(
        "COMPONENT_INCOMPATIBLE",
        "Tipe komponen tidak terdaftar di katalog.",
        400,
      );
    }

    if (source.componentType !== "input_field") {
      throw new AppApiError(
        "INVALID_PORT",
        `Komponen ${source.componentType} tidak memiliki port output pada v1.`,
        400,
      );
    }

    const srcShape = getPortShape(
      source.componentType,
      (source.props as Record<string, unknown>) ?? {},
      "output",
      params.sumberPort,
    );
    if (!srcShape) {
      throw new AppApiError(
        "INVALID_PORT",
        `Port output "${params.sumberPort}" tidak valid untuk ${source.componentType}.`,
        400,
      );
    }

    const tgtShape = getPortShape(
      target.componentType,
      (target.props as Record<string, unknown>) ?? {},
      "input",
      params.targetPort,
    );
    if (!tgtShape) {
      throw new AppApiError(
        "INVALID_PORT",
        `Port input "${params.targetPort}" tidak valid untuk ${target.componentType}.`,
        400,
      );
    }

    if (srcShape !== tgtShape) {
      throw new AppApiError(
        "LINK_SHAPE_MISMATCH",
        `Tipe data port tidak cocok (${srcShape} -> ${tgtShape}).`,
        400,
      );
    }

    const duplicate = existingLinks.find(
      (l) =>
        l.sourceComponentId === source.id &&
        l.sourcePort === params.sumberPort &&
        l.targetComponentId === target.id &&
        l.targetPort === params.targetPort,
    );
    if (duplicate) {
      throw new AppApiError(
        "LINK_TARGET_OCCUPIED",
        "Link identik sudah ada.",
        409,
      );
    }

    const targetOccupied = existingLinks.find(
      (l) =>
        l.targetComponentId === target.id && l.targetPort === params.targetPort,
    );
    if (targetOccupied) {
      throw new AppApiError(
        "LINK_TARGET_OCCUPIED",
        `Port "${params.targetPort}" pada komponen target sudah memiliki link masuk.`,
        409,
      );
    }

    if (detectCyclePath(existingLinks, source.id, target.id)) {
      throw new AppApiError(
        "LINK_CYCLE",
        "Link ditolak karena akan membentuk siklus (DAG violation).",
        409,
      );
    }

    if (existingLinks.length >= MAX_LINKS_PER_WORKSPACE) {
      throw new AppApiError(
        "VALIDATION_ERROR",
        `Jumlah link maksimum per workspace adalah ${MAX_LINKS_PER_WORKSPACE}.`,
        400,
      );
    }

    const row = await insertLink(tx, {
      workspaceId: params.workspaceId,
      sourceComponentId: source.id,
      sourcePort: params.sumberPort,
      targetComponentId: target.id,
      targetPort: params.targetPort,
      createdBy: params.actorId,
    });

    return {
      id: row.id,
      sumber_komponen_id: row.sourceComponentId,
      sumber_port: row.sourcePort,
      target_komponen_id: row.targetComponentId,
      target_port: row.targetPort,
    };
  });
}

export async function disconnectLinkService(params: {
  workspaceId: string;
  actorId: string;
  linkId: string;
}) {
  const db = getDb();
  return db.transaction(async (tx) => {
    await lockWorkspace(tx, params.workspaceId, params.actorId);
    const existing = await findLinkById(tx, params.workspaceId, params.linkId);
    if (!existing) {
      throw new AppApiError(
        "LINK_NOT_FOUND",
        `Link "${params.linkId}" tidak ditemukan.`,
        404,
      );
    }
    await deleteLinkRow(tx, params.workspaceId, existing.id);
    return { deleted_link_id: existing.id };
  });
}

export async function saveLayoutService(params: {
  workspaceId: string;
  actorId: string;
  canvasId: string;
  order: string[];
}) {
  const db = getDb();
  return db.transaction(async (tx) => {
    await lockWorkspace(tx, params.workspaceId, params.actorId);
    const frame = await findFrameById(tx, params.workspaceId, params.canvasId);
    if (!frame) {
      throw new AppApiError(
        "CANVAS_NOT_FOUND",
        `Frame kanvas "${params.canvasId}" tidak ditemukan.`,
        404,
      );
    }

    const frameComps = await listComponentsByCanvas(
      tx,
      params.workspaceId,
      params.canvasId,
    );
    const actualIds = new Set(frameComps.map((c) => c.id));
    const uniqueOrder = new Set(params.order);

    if (
      params.order.length !== frameComps.length ||
      uniqueOrder.size !== params.order.length ||
      params.order.some((id) => !actualIds.has(id))
    ) {
      throw new AppApiError(
        "LAYOUT_INVALID",
        "Urutan layout harus berisi seluruh ID komponen frame tanpa duplikat atau komponen frame lain.",
        400,
      );
    }

    await renumberCanvasComponents(
      tx,
      params.workspaceId,
      params.canvasId,
      params.order,
    );
    await touchFrame(tx, params.workspaceId, params.canvasId);
    return { ok: true };
  });
}

export async function setInputValueService(params: {
  workspaceId: string;
  actorId: string;
  componentId: string;
  value: InputFieldValue;
}) {
  const db = getDb();
  return db.transaction(async (tx) => {
    await lockWorkspace(tx, params.workspaceId, params.actorId);
    const comp = await findComponentById(
      tx,
      params.workspaceId,
      params.componentId,
    );
    if (!comp) {
      throw new AppApiError(
        "COMPONENT_NOT_FOUND",
        `Komponen "${params.componentId}" tidak ditemukan.`,
        404,
      );
    }

    if (comp.componentType !== "input_field") {
      throw new AppApiError(
        "VALIDATION_ERROR",
        "set_input_value hanya berlaku untuk komponen input_field.",
        400,
      );
    }

    const touchingLinks = await listLinksTouchingComponent(
      tx,
      params.workspaceId,
      comp.id,
    );
    const hasIncoming = touchingLinks.some(
      (l) => l.targetComponentId === comp.id && l.targetPort === "value",
    );
    if (hasIncoming) {
      throw new AppApiError(
        "COMPONENT_READONLY",
        "Input ini bersifat read-only karena menerima nilai dari link.",
        409,
      );
    }

    const check = isValueCompatibleWithInputProps(
      (comp.props as Record<string, unknown>) ?? {},
      params.value,
    );
    if (!check.ok) {
      throw new AppApiError("VALIDATION_ERROR", check.error, 400);
    }

    await updateComponentRow(tx, params.workspaceId, comp.id, {
      inputValue: check.normalized as number | string | boolean | Record<string, unknown> | null,
    });
    await touchFrame(tx, params.workspaceId, comp.canvasId);

    return { ok: true, value: check.normalized };
  });
}
