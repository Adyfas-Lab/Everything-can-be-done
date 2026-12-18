import { z } from "zod";
import {
  ANALYSIS_TEMPLATES,
  applyTemplateToWorkspace,
  decidePendingAction,
  getOrCreateWorkspace,
  resolveCanvas,
  runCocokkanIncome,
  runHitungEstimasiLaba,
  runRingkasanEksekutif,
  runStrategiHarga,
  runVerifikasiHasil,
  seedDefaultSuggestedActions,
  seedDemoWorkspace,
  toUploadedFileSummary,
  undoAuditEntry,
  type AnalysisTemplateId,
  type WorkspaceData,
} from "@/lib/analysis";

function buildWorkspaceSnapshot(ws: WorkspaceData) {
  const selfCheck = ws.datasets.rekonsiliasi
    ? runVerifikasiHasil(ws, "rekonsiliasi")
    : ws.datasets.estimasi
      ? runVerifikasiHasil(ws, "estimasi")
      : null;

  return {
    workspaceId: ws.workspaceId,
    activeTemplateId: ws.activeTemplateId,
    templates: Object.values(ANALYSIS_TEMPLATES).map((item) => ({
      id: item.id,
      nama: item.nama,
      deskripsi: item.deskripsi,
      fokus: item.fokus,
    })),
    feeRule: ws.feeRule,
    files: ws.files.map(toUploadedFileSummary),
    canvas: resolveCanvas(ws),
    pendingActions: ws.pendingActions,
    auditLogs: ws.auditLogs,
    selfCheck,
  };
}

function recomputeAndResolve(ws: WorkspaceData) {
  if (ws.salesRows.length > 0) {
    runHitungEstimasiLaba(ws);
    if (ws.incomeRows.length > 0) {
      runCocokkanIncome(ws);
    }
    runStrategiHarga(ws);
    runRingkasanEksekutif(ws);
  }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const workspaceId = searchParams.get("workspaceId")?.trim() || "default";
  const shouldSeed = searchParams.get("seed") === "1";

  const ws = getOrCreateWorkspace(workspaceId);
  if (shouldSeed && ws.salesRows.length === 0) {
    seedDemoWorkspace(workspaceId);
    recomputeAndResolve(ws);
    seedDefaultSuggestedActions(ws);
    applyTemplateToWorkspace(ws, "ringkasan_eksekutif");
  }

  return Response.json(buildWorkspaceSnapshot(ws));
}

const SeedDemoSchema = z.object({
  workspaceId: z.string().min(1).optional(),
  action: z.literal("seed_demo"),
});

const ApplyTemplateSchema = z.object({
  workspaceId: z.string().min(1).optional(),
  action: z.literal("apply_template"),
  templateId: z.enum([
    "estimasi_laba",
    "rekonsiliasi_income",
    "strategi_harga",
    "ringkasan_eksekutif",
  ]),
  targetMarginPersen: z.number().min(1).max(70).optional(),
});

const DecideActionSchema = z.object({
  workspaceId: z.string().min(1).optional(),
  action: z.literal("decide_action"),
  actionId: z.string().min(1),
  decision: z.enum(["setuju", "ubah", "tolak"]),
  parameterFinal: z
    .record(z.string(), z.union([z.string(), z.number()]))
    .optional(),
  catatan: z.string().optional(),
});

const UndoAuditSchema = z.object({
  workspaceId: z.string().min(1).optional(),
  action: z.literal("undo_audit"),
  auditId: z.string().min(1),
});

const WorkspacePostSchema = z.discriminatedUnion("action", [
  SeedDemoSchema,
  ApplyTemplateSchema,
  DecideActionSchema,
  UndoAuditSchema,
]);

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "Body JSON tidak valid." },
      { status: 400 },
    );
  }

  const parsed = WorkspacePostSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: "Payload tidak valid.", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const workspaceId = parsed.data.workspaceId?.trim() || "default";
  const ws = getOrCreateWorkspace(workspaceId);

  if (parsed.data.action === "seed_demo") {
    seedDemoWorkspace(workspaceId);
    recomputeAndResolve(ws);
    seedDefaultSuggestedActions(ws);
    applyTemplateToWorkspace(ws, "ringkasan_eksekutif");
    return Response.json(buildWorkspaceSnapshot(ws));
  }

  if (parsed.data.action === "apply_template") {
    if (ws.salesRows.length === 0) {
      seedDemoWorkspace(workspaceId);
    }
    applyTemplateToWorkspace(
      ws,
      parsed.data.templateId as AnalysisTemplateId,
      parsed.data.targetMarginPersen ?? 15,
    );
    return Response.json(buildWorkspaceSnapshot(ws));
  }

  if (parsed.data.action === "decide_action") {
    const res = decidePendingAction(
      ws,
      parsed.data.actionId,
      parsed.data.decision,
      parsed.data.parameterFinal,
      parsed.data.catatan,
    );
    if (!res.ok) {
      return Response.json({ error: res.error }, { status: 400 });
    }
    if (parsed.data.decision !== "tolak") {
      recomputeAndResolve(ws);
    }
    return Response.json(buildWorkspaceSnapshot(ws));
  }

  const undoRes = undoAuditEntry(ws, parsed.data.auditId);
  if (!undoRes.ok) {
    return Response.json({ error: undoRes.error }, { status: 400 });
  }
  recomputeAndResolve(ws);
  return Response.json(buildWorkspaceSnapshot(ws));
}
