import { relatedWidgets, reviewSelection } from "../selection";
import { transferWidgets } from "@/lib/db/services/transfer";
import { writableSources } from "@/lib/data/record-source";
import { interrupt } from "@langchain/langgraph";
import { askForRecords } from "../record-choice";
import { loadRunSnapshot } from "../snapshot";
import { getDb } from "@/lib/db/client";
import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { ComponentAppearanceSchema } from "@/lib/ai-ui/appearance";
import type { StructuredToolError } from "@/lib/data/types";
import {
  addComponentService,
  connectComponentsService,
  createCanvasService,
  deleteCanvasService,
  deleteComponentService,
  disconnectLinkService,
  moveComponentService,
  updateComponentService,
} from "@/lib/db/services/canvas";
import { configureRecordFlowService } from "@/lib/db/services/forms";
import { emitAgentEvent } from "../trace";
import {
  requireContext,
  toStructuredToolError,
  validateWidgetMapping,
  validateWidgetProps,
  WIDGET_MAPPING_SCHEMA,
  WIDGET_SIZE,
  WIDGET_TYPES,
} from "./shared";

export const listCanvasesTool = tool(
  async () => {
    const { snapshot } = requireContext();
    const frames = Array.from(snapshot.canvases.values()).map((f) => ({
      id: f.id,
      name: f.name,
      description: f.description,
      position: f.position,
      widgets: Array.from(snapshot.components.values())
        .filter((c) => c.canvasId === f.id)
        .sort((a, b) => a.position - b.position)
        .map((c) => ({
          id: c.id,
          type: c.componentType,
          title: c.title,
          dataset_id: c.datasetId,
          mapping: c.mapping,
          size: c.size,
          position: c.position,
        })),
    }));
    return JSON.stringify({ ok: true, canvases: frames });
  },
  {
    name: "list_canvases",
    description: "List workspace canvas frames and their widgets.",
    schema: z.object({}),
  },
);

export const createCanvasTool = tool(
  async ({ name, description }) => {
    const { workspaceId, threadId, actorId, snapshot } = requireContext();
    const created = await createCanvasService({
      workspaceId,
      threadId,
      actorId,
      nama: name,
      deskripsi: description ?? null,
    });
    snapshot.canvases.set(created.id, {
      id: created.id,
      name: created.nama,
      description: created.deskripsi,
      position: created.urutan,
    });
    emitAgentEvent({
      event: "canvas_updated",
      data: {
        op: "canvas_created",
        canvas_id: created.id,
        canvas: {
          id: created.id,
          name: created.nama,
          description: created.deskripsi,
          position: created.urutan,
        },
      },
    });
    return JSON.stringify({ ok: true, canvas: created });
  },
  {
    name: "create_canvas",
    description: "Create a new canvas frame in the workspace.",
    schema: z.object({
      name: z.string().min(1).max(80),
      description: z.string().max(300).optional(),
    }),
  },
);

export const deleteCanvasTool = tool(
  async ({ canvas_id }) => {
    const { workspaceId, actorId, snapshot } = requireContext();
    const approvalKey = `delete_canvas:${canvas_id}`;
    if (!snapshot.approvedTargets.has(approvalKey)) {
      return JSON.stringify({
        ok: false,
        code: "APPROVAL_REQUIRED",
        field: canvas_id,
        message: `Deleting canvas "${canvas_id}" requires explicit approval via request_decision(kind="approval", target="${approvalKey}").`,
      } satisfies StructuredToolError);
    }
    snapshot.approvedTargets.delete(approvalKey);
    const res = await deleteCanvasService({
      workspaceId,
      actorId,
      canvasId: canvas_id,
      threadId: snapshot.threadId,
      expectedName: snapshot.canvases.get(canvas_id)?.name,
      expectedIds: [...snapshot.components.values()]
        .filter((c) => c.canvasId === canvas_id)
        .map((c) => c.id)
        .sort(),
    });
    snapshot.canvases.delete(canvas_id);
    for (const [compId, comp] of snapshot.components.entries()) {
      if (comp.canvasId === canvas_id) snapshot.components.delete(compId);
    }
    emitAgentEvent({
      event: "canvas_updated",
      data: {
        op: "canvas_deleted",
        deleted_id: canvas_id,
      },
    });
    return JSON.stringify({ ok: true, ...res });
  },
  {
    name: "delete_canvas",
    description:
      "Delete a canvas frame and its widgets. Requires prior user approval via request_decision(kind='approval').",
    schema: z.object({
      canvas_id: z.string().uuid(),
    }),
  },
);

export const createWidgetTool = tool(
  async ({
    canvas_id,
    type,
    title,
    dataset_id,
    mapping,
    props,
    appearance,
    size,
    after_id,
  }) => {
    const { workspaceId, actorId, runId, snapshot } = requireContext();
    const propsErr = validateWidgetProps(type, props ?? {});
    if (propsErr) return JSON.stringify(propsErr);
    const mappingErr = validateWidgetMapping(
      snapshot,
      dataset_id,
      mapping as Record<string, unknown> | undefined,
    );
    if (mappingErr) return JSON.stringify(mappingErr);

    const dsMeta = dataset_id ? snapshot.datasets.get(dataset_id) : undefined;
    const created = await addComponentService({
      workspaceId,
      actorId,
      runId,
      canvasId: canvas_id,
      tipe: type,
      judul: title,
      datasetId: dataset_id ?? null,
      datasetVersion: dsMeta?.version ?? null,
      mapping: (mapping as Record<string, unknown>) ?? {},
      provenance: dsMeta
        ? { datasetName: dsMeta.name, version: dsMeta.version }
        : {},
      props: props ?? {},
      appearance,
      ukuran: size,
      setelahId: after_id ?? null,
    });

    snapshot.components.set(created.id, {
      id: created.id,
      canvasId: created.canvas_id,
      componentType: created.tipe,
      title: created.judul,
      datasetId: created.dataset_id,
      datasetVersion: created.dataset_version,
      mapping: created.mapping,
      props: created.props,
      appearance: created.appearance,
      inputValue: null,
      position: created.urutan,
      size: created.ukuran,
    });

    emitAgentEvent({
      event: "canvas_updated",
      data: {
        op: "widget_created",
        canvas_id: created.canvas_id,
        widget: created,
      },
    });
    return JSON.stringify({ ok: true, widget: created });
  },
  {
    name: "create_widget",
    description:
      "Add a widget to a canvas frame bound to a raw or derived dataset_id with column mapping. Default appearance is transparent without border.",
    schema: z.object({
      canvas_id: z.string().uuid(),
      type: WIDGET_TYPES,
      title: z.string().min(1).max(120),
      dataset_id: z.string().uuid().optional(),
      mapping: WIDGET_MAPPING_SCHEMA,
      props: z.record(z.string(), z.unknown()).optional(),
      appearance: ComponentAppearanceSchema.optional(),
      size: WIDGET_SIZE.optional(),
      after_id: z.string().uuid().nullable().optional(),
    }),
  },
);

export const updateWidgetTool = tool(
  async ({
    widget_id,
    title,
    dataset_id,
    mapping,
    props,
    appearance,
    size,
    type,
  }) => {
    const { workspaceId, actorId, runId, snapshot } = requireContext();
    const existing = snapshot.components.get(widget_id);
    const effectiveDatasetId =
      dataset_id !== undefined
        ? dataset_id
        : (existing?.datasetId ?? undefined);
    const effectiveMapping =
      mapping !== undefined ? mapping : existing?.mapping;
    if (existing && effectiveMapping !== undefined) {
      const mappingErr = validateWidgetMapping(
        snapshot,
        effectiveDatasetId ?? undefined,
        effectiveMapping as Record<string, unknown> | undefined,
      );
      if (mappingErr) return JSON.stringify(mappingErr);
    }
    if (existing) {
      const effectiveType = type ?? existing.componentType;
      const effectiveProps =
        props !== undefined
          ? props
          : type !== undefined && type !== existing.componentType
            ? {}
            : existing.props;
      const propsErr = validateWidgetProps(effectiveType, effectiveProps);
      if (propsErr) return JSON.stringify(propsErr);
    }

    const dsMeta = dataset_id ? snapshot.datasets.get(dataset_id) : undefined;
    const updated = await updateComponentService({
      workspaceId,
      actorId,
      runId,
      komponenId: widget_id,
      patch: {
        ...(title !== undefined ? { judul: title } : {}),
        ...(dataset_id !== undefined
          ? { datasetId: dataset_id, datasetVersion: dsMeta?.version ?? null }
          : {}),
        ...(mapping !== undefined
          ? { mapping: mapping as Record<string, unknown> }
          : {}),
        ...(props !== undefined ? { props } : {}),
        ...(appearance !== undefined ? { appearance } : {}),
        ...(size !== undefined ? { ukuran: size } : {}),
        ...(type !== undefined ? { tipe: type } : {}),
      },
    });

    snapshot.components.set(widget_id, {
      id: updated.id,
      canvasId: updated.canvas_id,
      componentType: updated.tipe,
      title: updated.judul,
      datasetId: updated.dataset_id,
      datasetVersion: updated.dataset_version,
      mapping: updated.mapping,
      props: updated.props,
      appearance: updated.appearance,
      inputValue: existing?.inputValue ?? null,
      position: updated.urutan,
      size: updated.ukuran,
    });

    emitAgentEvent({
      event: "canvas_updated",
      data: {
        op: "widget_updated",
        canvas_id: updated.canvas_id,
        widget: updated,
      },
    });
    return JSON.stringify({ ok: true, widget: updated });
  },
  {
    name: "update_widget",
    description:
      "Update a widget's title, dataset binding, column mapping, props, appearance, or size.",
    schema: z.object({
      widget_id: z.string().uuid(),
      title: z.string().min(1).max(120).optional(),
      dataset_id: z.string().uuid().optional(),
      mapping: WIDGET_MAPPING_SCHEMA,
      props: z.record(z.string(), z.unknown()).optional(),
      appearance: ComponentAppearanceSchema.optional(),
      size: WIDGET_SIZE.optional(),
      type: WIDGET_TYPES.optional(),
    }),
  },
);

export const deleteWidgetTool = tool(
  async ({ widget_id }) => {
    const { workspaceId, actorId, snapshot } = requireContext();
    const res = await deleteComponentService({
      workspaceId,
      actorId,
      komponenId: widget_id,
    });
    snapshot.components.delete(widget_id);
    for (const lid of res.removed_link_ids) {
      snapshot.links.delete(lid);
    }
    emitAgentEvent({
      event: "canvas_updated",
      data: {
        op: "widget_deleted",
        deleted_id: widget_id,
        removed_link_ids: res.removed_link_ids,
      },
    });
    return JSON.stringify({ ok: true, ...res });
  },
  {
    name: "delete_widget",
    description: "Remove a widget and any links connected to it.",
    schema: z.object({
      widget_id: z.string().uuid(),
    }),
  },
);

export const moveWidgetTool = tool(
  async ({ widget_id, after_id, to_position, target_canvas_id }) => {
    const { workspaceId, actorId, snapshot } = requireContext();
    if (target_canvas_id) {
      const res = await transferWidgets(
        workspaceId,
        actorId,
        snapshot.threadId,
        widget_id,
        target_canvas_id,
        relatedWidgets(snapshot, widget_id),
      );
      emitAgentEvent({
        event: "canvas_updated",
        data: {
          op: "widget_moved",
          canvas_id: target_canvas_id,
          widget: { id: widget_id, position: res.urutan },
        },
      });
      const fresh = await loadRunSnapshot(
        getDb(),
        workspaceId,
        snapshot.threadId,
      );
      Object.assign(snapshot, {
        forms: fresh.forms,
        components: fresh.components,
        links: fresh.links,
      });
      return JSON.stringify({ ok: true, ...res });
    }
    const res = await moveComponentService({
      workspaceId,
      actorId,
      komponenId: widget_id,
      setelahId: after_id,
      keUrutan: to_position,
    });
    const comp = snapshot.components.get(widget_id);
    if (comp) comp.position = res.urutan;
    emitAgentEvent({
      event: "canvas_updated",
      data: {
        op: "widget_moved",
        canvas_id: res.canvas_id,
        widget: { id: widget_id, position: res.urutan },
      },
    });
    return JSON.stringify({ ok: true, ...res });
  },
  {
    name: "move_widget",
    description:
      "Reorder within a frame or move to target_canvas_id in this thread. Moves linked form, inputs and record table together. Never recreate them.",
    schema: z.object({
      widget_id: z.string().uuid(),
      after_id: z.string().uuid().nullable().optional(),
      target_canvas_id: z.string().uuid().optional(),
      to_position: z.number().int().min(0).optional(),
    }),
  },
);

export const linkCanvasesTool = tool(
  async ({ source_widget_id, source_port, target_widget_id, target_port }) => {
    const { workspaceId, actorId, snapshot } = requireContext();
    const created = await connectComponentsService({
      workspaceId,
      actorId,
      sumberKomponenId: source_widget_id,
      sumberPort: source_port,
      targetKomponenId: target_widget_id,
      targetPort: target_port,
    });
    snapshot.links.set(created.id, {
      id: created.id,
      sourceComponentId: created.sumber_komponen_id,
      sourcePort: created.sumber_port,
      targetComponentId: created.target_komponen_id,
      targetPort: created.target_port,
    });
    emitAgentEvent({
      event: "canvas_updated",
      data: {
        op: "link_created",
        link: created,
      },
    });
    return JSON.stringify({ ok: true, link: created });
  },
  {
    name: "link_canvases",
    description:
      "Connect an input_field output port to a compatible target widget input port.",
    schema: z.object({
      source_widget_id: z.string().uuid(),
      source_port: z.string().min(1),
      target_widget_id: z.string().uuid(),
      target_port: z.string().min(1),
    }),
  },
);

export const unlinkCanvasesTool = tool(
  async ({ link_id }) => {
    const { workspaceId, actorId, snapshot } = requireContext();
    const res = await disconnectLinkService({
      workspaceId,
      actorId,
      linkId: link_id,
    });
    snapshot.links.delete(link_id);
    emitAgentEvent({
      event: "canvas_updated",
      data: {
        op: "link_deleted",
        deleted_id: link_id,
      },
    });
    return JSON.stringify({ ok: true, ...res });
  },
  {
    name: "unlink_canvases",
    description: "Remove a link between two widgets.",
    schema: z.object({
      link_id: z.string().uuid(),
    }),
  },
);

export const inspectCanvasTool = tool(
  async ({ canvas_id, include }) => {
    const { snapshot } = requireContext();
    const wantAll = !include || include.length === 0;
    const includeSet = new Set(include ?? []);
    const targetCanvases = Array.from(snapshot.canvases.values()).filter(
      (c) => !canvas_id || c.id === canvas_id,
    );
    const canvasIds = new Set(targetCanvases.map((c) => c.id));
    const widgets = Array.from(snapshot.components.values()).filter((w) =>
      canvasIds.has(w.canvasId),
    );
    const widgetIds = new Set(widgets.map((w) => w.id));
    const links = Array.from(snapshot.links.values()).filter(
      (l) =>
        widgetIds.has(l.sourceComponentId) ||
        widgetIds.has(l.targetComponentId),
    );

    const formsOut: Array<{
      id: string;
      canvas_id: string;
      title: string;
      description: string | null;
      submit_label: string;
      field_widget_ids: string[];
      inputs: Array<{ input_widget_id: string; position: number }>;
      bindings: Array<{
        link_id: string;
        input_widget_id: string;
        target_table_widget_id: string;
        target_column: string;
        relation_kind: "record_field" | "dataset_feed";
      }>;
    }> = [];
    if (wantAll || includeSet.has("forms")) {
      const snapshotForms = snapshot.forms ?? new Map();
      for (const f of snapshotForms.values()) {
        if (!canvasIds.has(f.canvasId)) continue;
        const orderedInputs = [...f.inputs]
          .sort((a, b) => a.position - b.position)
          .map((i) => ({
            input_widget_id: i.componentId,
            position: i.position,
          }));
        const inputIds = orderedInputs.map((i) => i.input_widget_id);
        const inputSet = new Set(inputIds);
        const bindings = Array.from(snapshot.links.values())
          .filter(
            (l) =>
              inputSet.has(l.sourceComponentId) &&
              (l.relationKind === "record_field" ||
                l.relationKind === "dataset_feed"),
          )
          .map((l) => ({
            link_id: l.id,
            input_widget_id: l.sourceComponentId,
            target_table_widget_id: l.targetComponentId,
            target_column:
              typeof l.config?.target_column === "string"
                ? l.config.target_column
                : l.targetPort.replace(/^column:/, ""),
            relation_kind: (l.relationKind ?? "record_field") as
              | "record_field"
              | "dataset_feed",
          }));
        formsOut.push({
          id: f.id,
          canvas_id: f.canvasId,
          title: f.title,
          description: f.description,
          submit_label: f.submitLabel,
          field_widget_ids: inputIds,
          inputs: orderedInputs,
          bindings,
        });
      }
    }

    const issues: Array<{
      severity: "warning" | "error";
      code: string;
      message: string;
      widget_id?: string;
    }> = [];
    for (const w of widgets) {
      if (w.datasetId && !snapshot.datasets.has(w.datasetId)) {
        issues.push({
          severity: "error",
          code: "MISSING_DATASET",
          widget_id: w.id,
          message: `Widget "${w.title}" references missing dataset ${w.datasetId}.`,
        });
      }
    }

    return JSON.stringify({
      ok: true,
      canvases: targetCanvases.map((c) => ({
        id: c.id,
        name: c.name,
        description: c.description,
      })),
      ...(wantAll || includeSet.has("widgets")
        ? {
            widgets: widgets.map((w) => ({
              id: w.id,
              canvas_id: w.canvasId,
              type: w.componentType,
              title: w.title,
              size: w.size,
              dataset_id: w.datasetId,
              mapping: w.mapping,
              props: w.props,
              appearance: w.appearance,
            })),
          }
        : {}),
      ...(wantAll || includeSet.has("links")
        ? {
            links: links.map((l) => ({
              id: l.id,
              source_widget_id: l.sourceComponentId,
              source_port: l.sourcePort,
              target_widget_id: l.targetComponentId,
              target_port: l.targetPort,
              relation_kind: l.relationKind ?? "value",
              config: l.config ?? {},
            })),
          }
        : {}),
      ...(wantAll || includeSet.has("forms") ? { forms: formsOut } : {}),
      ...(wantAll || includeSet.has("datasets")
        ? {
            datasets: Array.from(snapshot.datasets.values()).map((d) => ({
              id: d.id,
              name: d.name,
              kind: d.kind,
              row_count: d.rowCount,
              columns: d.columns.map((c) => ({ name: c.name, type: c.type })),
            })),
          }
        : {}),
      issues,
    });
  },
  {
    name: "inspect_canvas",
    description:
      "Read-only inspection of canvas frames, widgets, typed links, forms, bound datasets, and structural issues.",
    schema: z.object({
      canvas_id: z.string().uuid().optional(),
      include: z
        .array(z.enum(["widgets", "links", "forms", "datasets", "issues"]))
        .optional(),
    }),
  },
);

export const configureRecordFlowTool = tool(
  async ({
    canvas_id,
    form_id,
    title,
    description,
    submit_label,
    bindings,
    remove_binding_ids,
  }) => {
    const { workspaceId, actorId, snapshot } = requireContext();
    const sources = new Map<string, string>();
    for (const binding of bindings) {
      const target = snapshot.components.get(binding.target_table_widget_id);
      if (!target?.datasetId)
        return JSON.stringify({
          ok: false,
          code: "RECORD_TARGET_INVALID",
          message: "Pilih komponen analisis dalam percakapan ini.",
        });
      if (sources.has(target.id)) continue;
      const candidates = writableSources(target.datasetId, snapshot.datasets);
      if (!candidates.length)
        return JSON.stringify({
          ok: false,
          code: "RECORD_TARGET_INVALID",
          message: "Sumber asli tidak ditemukan dalam percakapan ini.",
        });
      let source = candidates[0];
      if (candidates.length > 1) {
        const decision_id = "source:" + target.id + ":" + candidates.join(",");
        const answer = interrupt({
          kind: "question",
          decision_id,
          question: "Ke tabel mana data baru harus disimpan?",
          reason: "Analisis ini menggunakan beberapa sumber.",
          options: candidates.map((id) => ({
            label: snapshot.datasets.get(id)!.name,
            value: id,
          })),
        }) as { answer?: string; decision_id?: string };
        if (
          answer.decision_id !== decision_id ||
          !answer.answer ||
          !candidates.includes(answer.answer)
        )
          return JSON.stringify({
            ok: false,
            code: "VALIDATION_ERROR",
            message: "Pilih sumber yang tersedia.",
          });
        source = answer.answer;
      }
      sources.set(target.id, source);
    }
    for (const b of bindings) {
      const dataset = snapshot.datasets.get(
        sources.get(b.target_table_widget_id)!,
      )!;
      if (!dataset.columns.some((c) => c.name === b.target_column))
        return JSON.stringify({
          ok: false,
          code: "COLUMN_NOT_FOUND",
          message: "Pilih kolom masukan asli.",
          columns: dataset.columns.map((c) => c.name),
        });
      const existing = [...snapshot.components.values()].find(
        (w) =>
          w.canvasId ===
            snapshot.components.get(b.target_table_widget_id)?.canvasId &&
          w.componentType === "table" &&
          w.datasetId === dataset.id,
      );
      if (existing) {
        b.target_table_widget_id = existing.id;
        sources.set(existing.id, dataset.id);
      }
    }
    // Resolving a derived chart can redirect the binding to another table.
    if (snapshot.targetScope?.selected.length) {
      const review = reviewSelection(
        [
          {
            name: "configure_record_flow",
            args: { canvas_id, form_id, bindings, remove_binding_ids },
          },
        ],
        snapshot,
        snapshot.targetScope,
        actorId,
      );
      if (review && "blocked" in review)
        return JSON.stringify({
          ok: false,
          code: "VALIDATION_ERROR",
          message: review.blocked,
        });
    }
    const ids = [...sources.values()];
    const choices = askForRecords(snapshot, ids);
    const knownForm = [...snapshot.forms.values()].find(
      (f) =>
        f.canvasId === canvas_id &&
        f.inputs.some((input) =>
          bindings.some(
            (b) =>
              b.input_widget_id === input.componentId ||
              [...snapshot.links.values()].some(
                (l) =>
                  l.sourceComponentId === input.componentId &&
                  l.targetComponentId === b.target_table_widget_id,
              ),
          ),
        ),
    );
    try {
      const res = await configureRecordFlowService({
        choices,
        workspaceId,
        actorId,
        canvasId: canvas_id,
        formId: form_id ?? knownForm?.id,
        title,
        description,
        submitLabel: submit_label,
        bindings: bindings.map((b) => ({
          ...b,
          sourceId: sources.get(b.target_table_widget_id),
        })),
        removeBindingIds: remove_binding_ids,
      });

      emitAgentEvent({
        event: "canvas_updated",
        data: {
          op: "record_flow_configured",
          canvas_id,
          form_id: res.form_id,
          bindings: res.bindings,
        },
      });
      // A read failure after commit must never turn a successful write into a retry.
      const fresh = await loadRunSnapshot(
        getDb(),
        workspaceId,
        snapshot.threadId,
      ).catch((error) => {
        console.error("record_flow.refresh", {
          threadId: snapshot.threadId,
          error,
        });
        return null;
      });
      if (fresh)
        Object.assign(snapshot, {
          datasets: fresh.datasets,
          components: fresh.components,
          links: fresh.links,
          forms: fresh.forms,
        });
      snapshot.datasetRowsCache.clear();
      snapshot.queryCache.clear();
      const outcome = Object.entries(choices)
        .map(
          ([id, c]) =>
            snapshot.datasets.get(id)?.name +
            ": " +
            (c.mode === "replace"
              ? c.rowCount + " baris lama sudah diarsipkan, tabel kini kosong."
              : c.rowCount
                ? c.rowCount + " baris lama dipertahankan."
                : "Tabel siap menerima data."),
        )
        .join(" ");
      return JSON.stringify({
        ok: true,
        ...res,
        choices,
        outcome,
        decision_completed: true,
        instruction:
          "User has already selected. Report outcome and analysis now. Never ask for this choice again.",
      });
    } catch (err) {
      return JSON.stringify(
        toStructuredToolError(err, "Failed to configure record flow."),
      );
    }
  },
  {
    name: "configure_record_flow",
    description:
      "Structure-only tool that creates or updates a canvas form and binds input_field widgets to original input columns. Targets can be on another canvas in the same thread. canvas_id identifies the input frame. target_table_widget_id may be a table, chart or KPI of a derived analysis. Its writable source is resolved automatically. Never bind computed fields. Converts raw in place after a user decision. Never writes user rows.",
    schema: z.object({
      canvas_id: z.string().uuid(),
      form_id: z.string().uuid().optional(),
      title: z.string().min(1).max(120).optional(),
      description: z.string().max(300).optional(),
      submit_label: z.string().min(1).max(40).optional(),
      bindings: z
        .array(
          z.object({
            input_widget_id: z.string().uuid(),
            target_table_widget_id: z.string().uuid(),
            target_column: z.string().min(1).max(64),
          }),
        )
        .min(1)
        .max(30),
      remove_binding_ids: z.array(z.string().uuid()).optional(),
    }),
  },
);
