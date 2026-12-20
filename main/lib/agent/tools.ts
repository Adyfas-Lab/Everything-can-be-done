import { AsyncLocalStorage } from "node:async_hooks";
import { tool } from "@langchain/core/tools";
import { interrupt } from "@langchain/langgraph";
import { z } from "zod";
import {
  ANALYSIS_TEMPLATES,
  runVerifikasiHasil,
  type AnalysisTemplateId,
  type WidgetType,
} from "@/lib/analysis";
import { getDb } from "@/lib/db/client";
import { findActionById } from "@/lib/db/repositories/actions";
import { saveAnswerOnce } from "@/lib/db/repositories/answers";
import { loadWorkspaceData } from "@/lib/db/repositories/workspaces";
import {
  applyTemplateService,
  patchCanvasWidgetService,
  replaceCustomCanvasService,
  runAnalisisBisnisService,
  runEstimasiService,
  runRekonsiliasiService,
  saveProductHppService,
} from "@/lib/db/services/analysis";
import {
  createPendingActionService,
  decidePendingActionService,
} from "@/lib/db/services/approvals";
import {
  applyColumnMappingService,
  readFileService,
} from "@/lib/db/services/files";
import { seedDemoAction } from "@/lib/db/services/workspace";

export type RunContext = {
  userId: string;
  workspaceId: string;
  threadId: string;
  runId: string;
  mode: "message" | "resume";
  actorId: string;
};

const runContextStorage = new AsyncLocalStorage<RunContext>();

export function runWithRunContext<T>(
  ctx: RunContext,
  fn: () => Promise<T>,
): Promise<T> {
  return runContextStorage.run(ctx, fn);
}

function currentRunContext(): RunContext {
  const ctx = runContextStorage.getStore();
  if (!ctx) {
    throw new Error("RunContext tidak tersedia untuk eksekusi tool.");
  }
  return ctx;
}

const PlanTaskSchema = z.object({
  id: z.string(),
  judul: z.string(),
  status: z.enum(["pending", "in_progress", "done", "blocked"]),
});

export const perbaruiRencanaTool = tool(
  async (args) => {
    return JSON.stringify({ ok: true, tugas: args.tugas });
  },
  {
    name: "perbarui_rencana",
    description:
      "Simpan atau perbarui daftar rencana tugas agen beserta status masing-masing langkah.",
    schema: z.object({
      tugas: z.array(PlanTaskSchema),
    }),
  },
);

export const tanyaPenggunaTool = tool(
  async (args) => {
    const jawaban = interrupt({
      type: "question",
      question_id: args.question_id,
      pertanyaan: args.pertanyaan,
      pilihan: args.pilihan,
      field: args.field,
      alasan: args.alasan,
    });

    const ctx = currentRunContext();
    const saved = await saveAnswerOnce(getDb(), {
      workspaceId: ctx.workspaceId,
      threadId: ctx.threadId,
      questionId: args.question_id,
      field: args.field,
      answer: jawaban,
      answeredBy: ctx.userId || null,
    });

    if (
      saved.existed &&
      JSON.stringify(saved.answer) !== JSON.stringify(jawaban)
    ) {
      console.warn("[USER_ANSWER_CONFLICT]", {
        threadId: ctx.threadId,
        questionId: args.question_id,
      });
    }

    return JSON.stringify({ ok: true, field: args.field, jawaban: saved.answer });
  },
  {
    name: "tanya_pengguna",
    description:
      "Jeda eksekusi untuk menanyakan satu klarifikasi wajib kepada penjual (misalnya HPP atau kolom ambigu).",
    schema: z.object({
      question_id: z.string(),
      pertanyaan: z.string(),
      pilihan: z.array(z.string()).optional(),
      field: z.string(),
      alasan: z.string(),
    }),
  },
);

export const muatDataDemoTool = tool(
  async () => {
    const ctx = currentRunContext();
    try {
      await seedDemoAction({
        workspaceId: ctx.workspaceId,
        actorId: ctx.actorId,
      });
    } catch (err) {
      if (
        err instanceof Error &&
        "code" in err &&
        (err as { code?: string }).code === "WORKSPACE_NOT_EMPTY"
      ) {
        return JSON.stringify({
          ok: false,
          error:
            "Workspace sudah berisi data. Reset hanya lewat akun demo/seed.",
        });
      }
      throw err;
    }

    const ws = await loadWorkspaceData(getDb(), ctx.workspaceId);
    return JSON.stringify({
      ok: true,
      workspaceId: ws.workspaceId,
      jumlahBarisPenjualan: ws.salesRows.length,
      jumlahBarisIncome: ws.incomeRows.length,
      estimasi: ws.datasets.estimasi?.total ?? null,
      rekonsiliasi: ws.datasets.rekonsiliasi?.total ?? null,
      strategiHarga: ws.datasets.strategiHarga?.ringkasan ?? null,
      eksekutif: ws.datasets.ringkasanEksekutif?.kpi ?? null,
      jumlahUsulan: ws.pendingActions.length,
    });
  },
  {
    name: "muat_data_demo",
    description:
      "Muat dataset demo penjualan dan income sintetis ke workspace kosong, jalankan hitung awal, dan siapkan kanvas ringkasan eksekutif.",
    schema: z.object({}),
  },
);

export const hitungEstimasiLabaTool = tool(
  async () => {
    const ctx = currentRunContext();
    const res = await runEstimasiService({
      workspaceId: ctx.workspaceId,
      actorId: ctx.actorId,
    });
    if (!res.ok) {
      return JSON.stringify({ ok: false, error: res.error });
    }
    return JSON.stringify({
      ok: true,
      versi: res.dataset.versi,
      params: res.dataset.params,
      barisDiAnalisis: res.dataset.barisDiAnalisis,
      barisDuplikat: res.dataset.barisDuplikat,
      total: res.dataset.total,
      perProduk: res.dataset.perProduk,
      produkRugi: res.dataset.produkRugi,
    });
  },
  {
    name: "hitung_estimasi_laba",
    description:
      "Hitung omzet, HPP, estimasi potongan, dan laba bersih per baris/produk/pesanan secara deterministik.",
    schema: z.object({}),
  },
);

export const cocokkanIncomeTool = tool(
  async () => {
    const ctx = currentRunContext();
    const res = await runRekonsiliasiService({
      workspaceId: ctx.workspaceId,
      actorId: ctx.actorId,
    });
    if (!res.ok) {
      return JSON.stringify({ ok: false, error: res.error });
    }
    return JSON.stringify({
      ok: true,
      versi: res.dataset.versi,
      total: res.dataset.total,
      tarifEfektifPersen: res.dataset.tarifEfektifPersen,
      ringkasanKlasifikasi: res.dataset.ringkasanKlasifikasi,
      temuan: res.dataset.temuan,
    });
  },
  {
    name: "cocokkan_income",
    description:
      "Rekonsiliasi estimasi penjualan dengan laporan pencairan dana (income) per nomor pesanan dan temukan selisihnya.",
    schema: z.object({}),
  },
);

export const analisisBisnisTool = tool(
  async (args) => {
    const ctx = currentRunContext();
    const res = await runAnalisisBisnisService({
      workspaceId: ctx.workspaceId,
      actorId: ctx.actorId,
      templateId: args.template_id as AnalysisTemplateId,
      targetMarginPersen: args.target_margin_persen ?? 15,
    });
    if (!res.ok) {
      return JSON.stringify({ ok: false, error: res.error });
    }
    const { workspace: ws, template } = res;
    return JSON.stringify({
      ok: true,
      templateAktif: {
        id: template.id,
        nama: template.nama,
        fokus: template.fokus,
      },
      estimasiTotal: ws.datasets.estimasi?.total ?? null,
      rekonsiliasiTotal: ws.datasets.rekonsiliasi?.total ?? null,
      tarifEfektifPersen: ws.datasets.rekonsiliasi?.tarifEfektifPersen ?? null,
      strategiHarga: ws.datasets.strategiHarga ?? null,
      ringkasanEksekutif: ws.datasets.ringkasanEksekutif ?? null,
      usulanAktif: ws.pendingActions.map((a) => ({
        id: a.id,
        jenis: a.jenis,
        target: a.target,
        preview: a.preview,
        status: a.status,
      })),
    });
  },
  {
    name: "analisis_bisnis",
    description:
      "Jalankan analisis bisnis lengkap (estimasi laba, rekonsiliasi income, strategi harga & break-even, atau ringkasan eksekutif) sekaligus menerapkan template kanvas yang sesuai.",
    schema: z.object({
      template_id: z.enum([
        "estimasi_laba",
        "rekonsiliasi_income",
        "strategi_harga",
        "ringkasan_eksekutif",
      ]),
      target_margin_persen: z.number().min(1).max(70).optional(),
    }),
  },
);

export const verifikasiHasilTool = tool(
  async (args) => {
    const ctx = currentRunContext();
    const ws = await loadWorkspaceData(getDb(), ctx.workspaceId);
    const res = runVerifikasiHasil(ws, args.jenis);
    return JSON.stringify(res);
  },
  {
    name: "verifikasi_hasil",
    description:
      "Jalankan self-check invarian matematis (konservasi baris, total laba, kelengkapan selisih) sebelum menyatakan hasil final.",
    schema: z.object({
      jenis: z.enum(["estimasi", "rekonsiliasi"]),
    }),
  },
);

const WidgetSpecSchema = z.object({
  id: z.string().optional(),
  section: z.enum(["estimasi", "sudah_pasti", "perlu_ditindak"]),
  type: z.enum(["kartu", "tabel", "grafik_batang", "usulan"]),
  judul: z.string(),
  sumber: z.string(),
});

export const buatKanvasTool = tool(
  async (args) => {
    const ctx = currentRunContext();

    if (args.template_id) {
      const def = await applyTemplateService({
        workspaceId: ctx.workspaceId,
        actorId: ctx.actorId,
        templateId: args.template_id as AnalysisTemplateId,
      });
      return JSON.stringify({
        ok: true,
        mode: "template",
        templateId: def.id,
        jumlahWidget: def.widgets.length,
        widgets: def.widgets,
      });
    }

    const res = await replaceCustomCanvasService({
      workspaceId: ctx.workspaceId,
      actorId: ctx.actorId,
      widgets: args.widgets ?? [],
    });
    if (!res.ok) {
      return JSON.stringify({ ok: false, error: res.error });
    }
    return JSON.stringify({
      ok: true,
      mode: "custom",
      jumlahWidget: res.widgets.length,
      widgets: res.widgets,
    });
  },
  {
    name: "buat_kanvas",
    description:
      "Terapkan template kanvas preset atau susun widget kanvas dari sumber data terdaftar (tanpa menulis angka langsung).",
    schema: z.object({
      template_id: z
        .enum([
          "estimasi_laba",
          "rekonsiliasi_income",
          "strategi_harga",
          "ringkasan_eksekutif",
        ])
        .optional(),
      widgets: z.array(WidgetSpecSchema).optional(),
    }),
  },
);

export const ubahWidgetTool = tool(
  async (args) => {
    const ctx = currentRunContext();
    const res = await patchCanvasWidgetService({
      workspaceId: ctx.workspaceId,
      actorId: ctx.actorId,
      widgetId: args.widget_id,
      patch: {
        ...(args.type ? { type: args.type as WidgetType } : {}),
        ...(args.judul ? { judul: args.judul } : {}),
        ...(args.sumber ? { sumber: args.sumber } : {}),
      },
    });
    if (!res.ok) {
      return JSON.stringify({ ok: false, error: res.error });
    }
    return JSON.stringify({ ok: true, widget: res.widget });
  },
  {
    name: "ubah_widget",
    description:
      "Ubah tipe, judul, atau sumber data pada salah satu widget yang ada di kanvas.",
    schema: z.object({
      widget_id: z.string(),
      type: z.enum(["kartu", "tabel", "grafik_batang", "usulan"]).optional(),
      judul: z.string().optional(),
      sumber: z.string().optional(),
    }),
  },
);

export const usulkanTindakanTool = tool(
  async (args) => {
    const ctx = currentRunContext();
    const parameter: Record<string, string | number> = {};
    if (args.persen_potongan !== undefined) {
      parameter.persen_potongan = args.persen_potongan;
    }
    if (args.harga_baru !== undefined) {
      parameter.harga_baru = args.harga_baru;
    }
    if (args.ringkasan !== undefined) {
      parameter.ringkasan = args.ringkasan;
    }

    const bukti: Record<string, string | number> = {};
    if (args.order_id !== undefined) bukti.order_id = args.order_id;
    if (args.nominal_bukti_rp !== undefined) {
      bukti.nominal_bukti_rp = args.nominal_bukti_rp;
    }
    if (args.catatan_bukti !== undefined) {
      bukti.catatan = args.catatan_bukti;
    }

    const { action, existing } = await createPendingActionService({
      workspaceId: ctx.workspaceId,
      actorId: ctx.actorId,
      threadId: ctx.threadId,
      jenis: args.jenis,
      target: args.target,
      parameter,
      alasan: args.alasan,
      bukti,
    });

    return JSON.stringify({
      ok: true,
      existing,
      action,
      info: existing
        ? "Usulan terbuka yang sama sudah ada."
        : "Usulan dibuat dengan status 'diusulkan'. Belum ada data bisnis yang berubah sebelum persetujuan penjual.",
    });
  },
  {
    name: "usulkan_tindakan",
    description:
      "Buat usulan tindakan bisnis (perbarui tarif potongan, usulkan harga baru, atau buat draf komplain) dengan status 'diusulkan' tanpa langsung mengubah data.",
    schema: z.object({
      jenis: z.enum([
        "perbarui_tarif_potongan",
        "usulkan_harga_baru",
        "buat_draf_komplain",
      ]),
      target: z.string(),
      alasan: z.string(),
      persen_potongan: z.number().min(0).max(80).optional(),
      harga_baru: z.number().positive().optional(),
      ringkasan: z.string().optional(),
      order_id: z.string().optional(),
      nominal_bukti_rp: z.number().optional(),
      catatan_bukti: z.string().optional(),
    }),
  },
);

export const terapkanPerubahanTool = tool(
  async (args) => {
    const ctx = currentRunContext();
    const pending = await findActionById(
      getDb(),
      ctx.workspaceId,
      args.action_id,
    );
    if (!pending) {
      return JSON.stringify({
        ok: false,
        error: `Usulan "${args.action_id}" tidak ditemukan.`,
      });
    }
    if (pending.status !== "diusulkan") {
      return JSON.stringify({
        ok: false,
        error: `Usulan "${args.action_id}" sudah berstatus "${pending.status}".`,
      });
    }

    const resumePayload = interrupt({
      type: "approval",
      action_id: pending.id,
      jenis: pending.kind,
      target: pending.target,
      preview: pending.preview,
      parameter: pending.parameters,
      alasan: pending.reason,
    });

    const parsedDecision =
      typeof resumePayload === "string"
        ? { decision: resumePayload }
        : typeof resumePayload === "object" && resumePayload !== null
          ? (resumePayload as {
              decision?: string;
              parameter_final?: Record<string, string | number>;
              catatan?: string;
            })
          : { decision: "tolak" };

    const decision =
      parsedDecision.decision === "setuju" ||
      parsedDecision.decision === "ubah" ||
      parsedDecision.decision === "tolak"
        ? parsedDecision.decision
        : "tolak";

    const applied = await decidePendingActionService({
      workspaceId: ctx.workspaceId,
      actorId: ctx.actorId,
      actionId: pending.id,
      decision,
      parameterFinal: parsedDecision.parameter_final,
      catatan: parsedDecision.catatan,
      mode: "tool",
    });

    if (!applied.ok) {
      return JSON.stringify({ ok: false, error: applied.error });
    }

    return JSON.stringify({
      ok: true,
      ...(applied.alreadyDecided ? { already_decided: true } : {}),
      decision: applied.decision,
      action: applied.action,
      audit: applied.audit,
    });
  },
  {
    name: "terapkan_perubahan",
    description:
      "Minta persetujuan eksplisit penjual via interrupt sebelum mengeksekusi usulan tindakan ke data workspace.",
    schema: z.object({
      action_id: z.string(),
    }),
  },
);

export const bacaFileTool = tool(
  async (args) => {
    const ctx = currentRunContext();
    const res = await readFileService({
      workspaceId: ctx.workspaceId,
      fileId: args.file_id,
    });
    return JSON.stringify(res);
  },
  {
    name: "baca_file",
    description:
      "Baca profil kolom, tipe data, contoh baris tersamar, dan deteksi kolom ambigu dari file CSV/XLSX yang diunggah.",
    schema: z.object({
      file_id: z.string().min(1),
    }),
  },
);

export const petakanKolomTool = tool(
  async (args) => {
    const ctx = currentRunContext();
    const mapping: Record<string, string> = {};
    if (args.order_id) mapping.order_id = args.order_id;
    if (args.produk) mapping.produk = args.produk;
    if (args.qty) mapping.qty = args.qty;
    if (args.harga_satuan) mapping.harga_satuan = args.harga_satuan;
    if (args.tanggal) mapping.tanggal = args.tanggal;
    if (args.status) mapping.status = args.status;
    if (args.jumlah_bersih) mapping.jumlah_bersih = args.jumlah_bersih;
    if (args.potongan_total) mapping.potongan_total = args.potongan_total;
    if (args.tanggal_cair) mapping.tanggal_cair = args.tanggal_cair;

    const result = await applyColumnMappingService({
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
      fileId: args.file_id,
      mapping,
      konfirmasiPengguna: Boolean(args.konfirmasi_pengguna),
    });
    return JSON.stringify(result);
  },
  {
    name: "petakan_kolom",
    description:
      "Petakan nama kolom asli file ke skema kanonik penjualan atau income, normalisasi angka Indonesia, dan hapus duplikat identik.",
    schema: z.object({
      file_id: z.string().min(1),
      order_id: z.string().min(1),
      produk: z.string().optional(),
      qty: z.string().optional(),
      harga_satuan: z.string().optional(),
      tanggal: z.string().optional(),
      status: z.string().optional(),
      jumlah_bersih: z.string().optional(),
      potongan_total: z.string().optional(),
      tanggal_cair: z.string().optional(),
      konfirmasi_pengguna: z.boolean().optional(),
    }),
  },
);

export const simpanHppTool = tool(
  async (args) => {
    const ctx = currentRunContext();
    const res = await saveProductHppService({
      workspaceId: ctx.workspaceId,
      actorId: ctx.actorId,
      items: args.items,
    });
    return JSON.stringify({
      ok: true,
      updated: res.updated,
      hppMasihKosong: res.hppMasihKosong,
    });
  },
  {
    name: "simpan_hpp",
    description:
      "Simpan modal/HPP per unit produk setelah penjual memberikan nilainya agar estimasi laba bisa dihitung.",
    schema: z.object({
      items: z
        .array(
          z.object({
            produk: z.string().min(1),
            hpp: z.number().nonnegative(),
          }),
        )
        .min(1),
    }),
  },
);

export const AGENT_TOOLS = [
  perbaruiRencanaTool,
  tanyaPenggunaTool,
  bacaFileTool,
  petakanKolomTool,
  simpanHppTool,
  muatDataDemoTool,
  hitungEstimasiLabaTool,
  cocokkanIncomeTool,
  analisisBisnisTool,
  verifikasiHasilTool,
  buatKanvasTool,
  ubahWidgetTool,
  usulkanTindakanTool,
  terapkanPerubahanTool,
] as const;

export type AgentTool = (typeof AGENT_TOOLS)[number];

export const TOOLS_BY_NAME = new Map<string, AgentTool>(
  AGENT_TOOLS.map((item) => [item.name, item]),
);

export const TOOL_ALLOWLIST = new Set<string>(TOOLS_BY_NAME.keys());

export const BUTUH_PERSETUJUAN = new Set<string>(["terapkan_perubahan"]);

export interface GuardContext {
  workspaceId: string;
  hppKosong: string[];
  adaEstimasi: boolean;
  fileIds?: Set<string>;
  actionStatuses?: Map<string, string>;
  decisionFor?: (actionId: string) => { status: string } | null;
}

export function periksaTool(
  namaTool: string,
  args: unknown,
  ctx: GuardContext,
): string | null {
  if (!TOOL_ALLOWLIST.has(namaTool)) {
    return "Ditolak: tool tidak dikenal";
  }
  if (namaTool === "baca_file" || namaTool === "petakan_kolom") {
    const fileId =
      typeof args === "object" &&
      args !== null &&
      "file_id" in args &&
      typeof (args as { file_id: unknown }).file_id === "string"
        ? (args as { file_id: string }).file_id
        : "";
    if (ctx.fileIds && !ctx.fileIds.has(fileId)) {
      return `Ditolak: file_id ${fileId} tidak ditemukan di workspace`;
    }
  }
  if (namaTool === "hitung_estimasi_laba" && ctx.hppKosong.length > 0) {
    return `Ditolak: HPP belum lengkap untuk produk ${ctx.hppKosong.join(", ")}`;
  }
  if (namaTool === "cocokkan_income" && !ctx.adaEstimasi) {
    return "Ditolak: belum ada hasil estimasi";
  }
  if (namaTool === "terapkan_perubahan") {
    const actionId =
      typeof args === "object" &&
      args !== null &&
      "action_id" in args &&
      typeof (args as { action_id: unknown }).action_id === "string"
        ? (args as { action_id: string }).action_id
        : "";
    if (ctx.actionStatuses) {
      const status = ctx.actionStatuses.get(actionId);
      if (!status) {
        return `Ditolak: usulan ${actionId} tidak ditemukan`;
      }
      if (status !== "diusulkan") {
        return `Ditolak: usulan ${actionId} sudah berstatus ${status}`;
      }
    }
  }
  return null;
}

export { ANALYSIS_TEMPLATES };
