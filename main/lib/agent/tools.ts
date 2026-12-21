import { AsyncLocalStorage } from "node:async_hooks";
import { tool } from "@langchain/core/tools";
import { interrupt } from "@langchain/langgraph";
import { z } from "zod";
import { getAgentComponentCatalog } from "@/lib/ai-ui/catalog";
import {
  CANVAS_SIZES,
  WIDGET_COMPONENT_TYPES,
  type CanvasSize,
  type WidgetComponentType,
} from "@/lib/ai-ui/schemas";
import {
  runVerifikasiHasil,
  type AnalysisTemplateId,
} from "@/lib/analysis";
import { AppApiError } from "@/lib/api-error";
import { getDb } from "@/lib/db/client";
import { findActionById } from "@/lib/db/repositories/actions";
import { saveAnswerOnce } from "@/lib/db/repositories/answers";
import { loadWorkspaceData } from "@/lib/db/repositories/workspaces";
import {
  runAnalisisService,
  runEstimasiService,
  runRekonsiliasiService,
  saveProductHppService,
} from "@/lib/db/services/analysis";
import {
  createPendingActionService,
  decidePendingActionService,
} from "@/lib/db/services/approvals";
import {
  addComponentService,
  connectComponentsService,
  createCanvasService,
  deleteComponentService,
  disconnectLinkService,
  listCanvasesService,
  moveComponentService,
  updateComponentService,
} from "@/lib/db/services/canvas";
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

function formatToolError(err: unknown): string {
  if (err instanceof AppApiError) {
    return JSON.stringify({ ok: false, code: err.code, error: err.message });
  }
  const msg = err instanceof Error ? err.message : "Terjadi kesalahan tool.";
  return JSON.stringify({ ok: false, error: msg });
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

export const muatDataDemoTool = tool(
  async () => {
    const ctx = currentRunContext();
    try {
      await seedDemoAction({
        workspaceId: ctx.workspaceId,
        actorId: ctx.actorId,
      });
    } catch (err) {
      if (err instanceof AppApiError && err.code === "WORKSPACE_NOT_EMPTY") {
        return JSON.stringify({
          ok: false,
          code: err.code,
          error: "Workspace sudah berisi data. Reset hanya lewat akun demo/seed.",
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
      "Muat dataset demo penjualan dan income sintetis ke workspace kosong tanpa membuat frame kanvas.",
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

export const jalankanAnalisisTool = tool(
  async (args) => {
    const ctx = currentRunContext();
    try {
      const res = await runAnalisisService({
        workspaceId: ctx.workspaceId,
        actorId: ctx.actorId,
        jenis: args.jenis as AnalysisTemplateId,
        targetMarginPersen: args.target_margin_persen ?? 15,
      });
      return JSON.stringify(res);
    } catch (err) {
      return formatToolError(err);
    }
  },
  {
    name: "jalankan_analisis",
    description:
      "Jalankan analisis bisnis deterministik (estimasi_laba, rekonsiliasi_income, strategi_harga, atau ringkasan_eksekutif) tanpa mengubah kanvas.",
    schema: z.object({
      jenis: z.enum([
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

export const daftarKomponenTool = tool(
  async (args) => {
    const komponen = getAgentComponentCatalog(
      args.tipe as WidgetComponentType | undefined,
    );
    return JSON.stringify({ ok: true, komponen });
  },
  {
    name: "daftar_komponen",
    description:
      "Tampilkan katalog 10 komponen kanvas beserta sumber data, props konfigurasi, port link, dan ukuran default.",
    schema: z.object({
      tipe: z.enum(WIDGET_COMPONENT_TYPES).optional(),
    }),
  },
);

export const buatKanvasTool = tool(
  async (args) => {
    const ctx = currentRunContext();
    try {
      const kanvas = await createCanvasService({
        workspaceId: ctx.workspaceId,
        actorId: ctx.actorId,
        nama: args.nama,
        deskripsi: args.deskripsi ?? null,
      });
      return JSON.stringify({ ok: true, kanvas });
    } catch (err) {
      return formatToolError(err);
    }
  },
  {
    name: "buat_kanvas",
    description:
      "Buat satu frame kanvas kosong baru di workspace untuk menampung komponen.",
    schema: z.object({
      nama: z.string().trim().min(1).max(80),
      deskripsi: z.string().trim().max(300).optional(),
    }),
  },
);

export const daftarKanvasTool = tool(
  async () => {
    const ctx = currentRunContext();
    try {
      const kanvas = await listCanvasesService({
        workspaceId: ctx.workspaceId,
      });
      return JSON.stringify({ ok: true, kanvas });
    } catch (err) {
      return formatToolError(err);
    }
  },
  {
    name: "daftar_kanvas",
    description:
      "Lihat daftar seluruh frame kanvas, komponen, dan link yang ada di workspace.",
    schema: z.object({}),
  },
);

export const tambahKomponenTool = tool(
  async (args) => {
    const ctx = currentRunContext();
    try {
      const komponen = await addComponentService({
        workspaceId: ctx.workspaceId,
        actorId: ctx.actorId,
        canvasId: args.canvas_id,
        tipe: args.tipe,
        judul: args.judul,
        sumber: args.sumber ?? null,
        props: args.props,
        ukuran: args.ukuran as CanvasSize | undefined,
        setelahId: args.setelah_id ?? null,
      });
      return JSON.stringify({ ok: true, komponen });
    } catch (err) {
      return formatToolError(err);
    }
  },
  {
    name: "tambah_komponen",
    description:
      "Tambahkan satu komponen terdaftar ke sebuah frame kanvas (tanpa mengisi angka bisnis di props dan tanpa mengisi input_value).",
    schema: z.object({
      canvas_id: z.string().uuid(),
      tipe: z.enum(WIDGET_COMPONENT_TYPES),
      judul: z.string().trim().min(1).max(120),
      sumber: z.string().trim().min(1).nullable().optional(),
      props: z.record(z.string(), z.unknown()).optional(),
      ukuran: z.enum(CANVAS_SIZES).optional(),
      setelah_id: z.string().uuid().nullable().optional(),
    }),
  },
);

export const ubahKomponenTool = tool(
  async (args) => {
    const ctx = currentRunContext();
    try {
      const komponen = await updateComponentService({
        workspaceId: ctx.workspaceId,
        actorId: ctx.actorId,
        komponenId: args.komponen_id,
        patch: {
          ...(args.judul !== undefined ? { judul: args.judul } : {}),
          ...(args.sumber !== undefined ? { sumber: args.sumber } : {}),
          ...(args.props !== undefined ? { props: args.props } : {}),
          ...(args.ukuran !== undefined ? { ukuran: args.ukuran as CanvasSize } : {}),
          ...(args.tipe !== undefined ? { tipe: args.tipe } : {}),
        },
      });
      return JSON.stringify({ ok: true, komponen });
    } catch (err) {
      return formatToolError(err);
    }
  },
  {
    name: "ubah_komponen",
    description:
      "Ubah metadata, sumber, props konfigurasi, ukuran, atau tipe komponen kanvas (tidak boleh mengubah input_value pengguna).",
    schema: z.object({
      komponen_id: z.string().uuid(),
      judul: z.string().trim().min(1).max(120).optional(),
      sumber: z.string().trim().min(1).nullable().optional(),
      props: z.record(z.string(), z.unknown()).optional(),
      ukuran: z.enum(CANVAS_SIZES).optional(),
      tipe: z.enum(WIDGET_COMPONENT_TYPES).optional(),
    }),
  },
);

export const hapusKomponenTool = tool(
  async (args) => {
    const ctx = currentRunContext();
    try {
      const res = await deleteComponentService({
        workspaceId: ctx.workspaceId,
        actorId: ctx.actorId,
        komponenId: args.komponen_id,
      });
      return JSON.stringify({ ok: true, ...res });
    } catch (err) {
      return formatToolError(err);
    }
  },
  {
    name: "hapus_komponen",
    description:
      "Hapus satu komponen kanvas beserta seluruh link yang terhubung padanya.",
    schema: z.object({
      komponen_id: z.string().uuid(),
    }),
  },
);

export const pindahKomponenTool = tool(
  async (args) => {
    const ctx = currentRunContext();
    try {
      const res = await moveComponentService({
        workspaceId: ctx.workspaceId,
        actorId: ctx.actorId,
        komponenId: args.komponen_id,
        setelahId: args.setelah_id,
        keUrutan: args.ke_urutan,
      });
      return JSON.stringify({ ok: true, ...res });
    } catch (err) {
      return formatToolError(err);
    }
  },
  {
    name: "pindah_komponen",
    description:
      "Ubah urutan posisi komponen di dalam frame yang sama memakai salah satu dari setelah_id atau ke_urutan.",
    schema: z.object({
      komponen_id: z.string().uuid(),
      setelah_id: z.string().uuid().nullable().optional(),
      ke_urutan: z.number().int().min(0).optional(),
    }),
  },
);

export const hubungkanKanvasTool = tool(
  async (args) => {
    const ctx = currentRunContext();
    try {
      const link = await connectComponentsService({
        workspaceId: ctx.workspaceId,
        actorId: ctx.actorId,
        sumberKomponenId: args.sumber_komponen_id,
        sumberPort: args.sumber_port,
        targetKomponenId: args.target_komponen_id,
        targetPort: args.target_port,
      });
      return JSON.stringify({ ok: true, link });
    } catch (err) {
      return formatToolError(err);
    }
  },
  {
    name: "hubungkan_kanvas",
    description:
      "Hubungkan port output input_field.value ke port input komponen target yang kompatibel dalam DAG tanpa siklus.",
    schema: z.object({
      sumber_komponen_id: z.string().uuid(),
      sumber_port: z.string().trim().min(1),
      target_komponen_id: z.string().uuid(),
      target_port: z.string().trim().min(1),
    }),
  },
);

export const putusHubunganTool = tool(
  async (args) => {
    const ctx = currentRunContext();
    try {
      const res = await disconnectLinkService({
        workspaceId: ctx.workspaceId,
        actorId: ctx.actorId,
        linkId: args.link_id,
      });
      return JSON.stringify({ ok: true, ...res });
    } catch (err) {
      return formatToolError(err);
    }
  },
  {
    name: "putus_hubungan",
    description:
      "Hapus satu link koneksi antar-komponen di workspace.",
    schema: z.object({
      link_id: z.string().uuid(),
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
  jalankanAnalisisTool,
  verifikasiHasilTool,
  usulkanTindakanTool,
  terapkanPerubahanTool,
  daftarKomponenTool,
  buatKanvasTool,
  daftarKanvasTool,
  tambahKomponenTool,
  ubahKomponenTool,
  hapusKomponenTool,
  pindahKomponenTool,
  hubungkanKanvasTool,
  putusHubunganTool,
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
  canvasIds?: Set<string>;
  componentIds?: Set<string>;
  linkIds?: Set<string>;
  decisionFor?: (actionId: string) => { status: string } | null;
}

function readStringArg(args: unknown, key: string): string {
  if (
    typeof args === "object" &&
    args !== null &&
    key in args &&
    typeof (args as Record<string, unknown>)[key] === "string"
  ) {
    return (args as Record<string, string>)[key];
  }
  return "";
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
    const fileId = readStringArg(args, "file_id");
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
  if (namaTool === "jalankan_analisis") {
    const jenis = readStringArg(args, "jenis");
    if (jenis === "estimasi_laba" && ctx.hppKosong.length > 0) {
      return `Ditolak: HPP belum lengkap untuk produk ${ctx.hppKosong.join(", ")}`;
    }
    if (jenis === "rekonsiliasi_income" && !ctx.adaEstimasi) {
      return "Ditolak: belum ada hasil estimasi";
    }
  }
  if (namaTool === "terapkan_perubahan") {
    const actionId = readStringArg(args, "action_id");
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
  if (namaTool === "tambah_komponen") {
    const canvasId = readStringArg(args, "canvas_id");
    if (ctx.canvasIds && !ctx.canvasIds.has(canvasId)) {
      return `Ditolak: canvas_id ${canvasId} tidak ditemukan di workspace`;
    }
  }
  if (
    namaTool === "ubah_komponen" ||
    namaTool === "hapus_komponen" ||
    namaTool === "pindah_komponen"
  ) {
    const komponenId = readStringArg(args, "komponen_id");
    if (ctx.componentIds && !ctx.componentIds.has(komponenId)) {
      return `Ditolak: komponen_id ${komponenId} tidak ditemukan di workspace`;
    }
  }
  if (namaTool === "hubungkan_kanvas") {
    const srcId = readStringArg(args, "sumber_komponen_id");
    const tgtId = readStringArg(args, "target_komponen_id");
    if (ctx.componentIds && (!ctx.componentIds.has(srcId) || !ctx.componentIds.has(tgtId))) {
      return "Ditolak: komponen sumber atau target tidak ditemukan di workspace";
    }
  }
  if (namaTool === "putus_hubungan") {
    const linkId = readStringArg(args, "link_id");
    if (ctx.linkIds && !ctx.linkIds.has(linkId)) {
      return `Ditolak: link_id ${linkId} tidak ditemukan di workspace`;
    }
  }
  return null;
}
