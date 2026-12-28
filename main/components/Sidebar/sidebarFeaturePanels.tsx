"use client";
import { publicText, toolLabel } from "@/lib/tool-presentation";

import { useRef, useState } from "react";
import type { AnalysisTemplateId, FileJenis } from "@/lib/analysis";
import {
  Activity,
  Check,
  FileSpreadsheet,
  Plus,
  RefreshCw,
  X,
  Zap,
} from "lucide-react";
import type {
  ContextScope,
  PlanTask,
  QuickPromptTemplate,
  SidebarFeaturePanel,
  ToolTraceEntry,
  WorkspaceMeta,
} from "./sidebar-types";

export const QUICK_PROMPTS: QuickPromptTemplate[] = [
  {
    id: "exec-summary",
    label: "Ringkasan eksekutif",
    description: "Buat ringkasan KPI omzet, laba pasti, dan prioritas aksi.",
    prompt:
      "Buatkan ringkasan eksekutif performa bisnis saat ini dan tunjukkan prioritas tindakan yang paling berdampak.",
    tag: "KPI",
  },
  {
    id: "profit-estimate",
    label: "Hitung estimasi laba",
    description: "Analisis margin per produk dan deteksi produk yang rugi.",
    prompt:
      "Hitung estimasi laba per produk dari data penjualan, lalu tandai produk dengan margin tipis atau rugi.",
    tag: "Laba",
  },
  {
    id: "reconcile-income",
    label: "Rekonsiliasi dana cair",
    description: "Cocokkan estimasi penjualan vs pencairan income aktual.",
    prompt:
      "Cocokkan data penjualan dengan laporan pencairan income dan temukan selisih potongan atau dana yang belum cair.",
    tag: "Rekonsiliasi",
  },
  {
    id: "price-strategy",
    label: "Strategi harga jual",
    description: "Cari rekomendasi harga baru agar target margin tercapai.",
    prompt:
      "Evaluasi strategi harga produk saat ini dan rekomendasikan penyesuaian harga untuk mencapai target margin 15%.",
    tag: "Harga",
  },
];

type SidebarFeaturePanelsProps = {
  activePanel: SidebarFeaturePanel;
  onClose: () => void;
  workspaceId: string;
  workspaceMeta: WorkspaceMeta;
  contextScope: ContextScope;
  onChangeContextScope: (next: ContextScope) => void;
  onSelectTemplate: (templateId: AnalysisTemplateId) => void;
  onSeedDemo: () => Promise<void>;
  onUploadFile: (file: File, jenis: FileJenis) => Promise<void>;
  onSelectQuickPrompt: (prompt: string, sendNow: boolean) => void;
  plan: PlanTask[];
  traces: ToolTraceEntry[];
  isStreaming: boolean;
  isMutatingWorkspace: boolean;
};

const iconProps = {
  className: "h-4 w-4",
  strokeWidth: 1.5,
  "aria-hidden": true,
} as const;

export function SidebarFeaturePanels({
  activePanel,
  onClose,
  workspaceId,
  workspaceMeta,
  contextScope,
  onChangeContextScope,
  onSelectTemplate,
  onSeedDemo,
  onUploadFile,
  onSelectQuickPrompt,
  plan,
  traces,
  isStreaming,
  isMutatingWorkspace,
}: SidebarFeaturePanelsProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadJenis, setUploadJenis] = useState<FileJenis>("penjualan");
  const [isUploading, setIsUploading] = useState(false);

  if (activePanel === "none") {
    return null;
  }

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setIsUploading(true);
    try {
      await onUploadFile(file, uploadJenis);
    } finally {
      setIsUploading(false);
    }
  }

  const modeLabel =
    workspaceMeta.agentMode === "llm"
      ? "LLM"
      : workspaceMeta.agentMode === "mock"
        ? "Demo AI"
        : "...";

  return (
    <div
      className="mx-3 mb-2 rounded-xl border border-line bg-surface p-3"
      role="region"
      aria-label="Fitur sidebar AI"
    >
      {activePanel === "context" && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-positive" />
              <span className="truncate text-[13px] font-medium text-ink">
                Konteks workspace
              </span>
              <span className="shrink-0 text-xs font-normal text-ink-muted">
                · {modeLabel}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup panel konteks"
              className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink"
            >
              <X {...iconProps} />
            </button>
          </div>

          <div className="rounded-lg bg-surface-sunken px-3 py-2 text-xs text-ink-secondary">
            <div className="flex items-center justify-between gap-2">
              <span>ID workspace</span>
              <span className="font-medium text-ink">{workspaceId}</span>
            </div>
            <div className="mt-1 flex items-center justify-between gap-2">
              <span>File terhubung</span>
              <span className="font-medium text-positive">
                {workspaceMeta.files.length} file
              </span>
            </div>
          </div>

          <div>
            <p className="mb-1.5 text-xs font-medium text-ink-secondary">
              Sumber konteks AI
            </p>
            <div className="space-y-0.5">
              {(
                [
                  ["includeSales", "Data penjualan & produk"],
                  ["includeIncome", "Laporan pencairan income"],
                  ["includeFeeRule", "Aturan potongan kanal"],
                ] as const
              ).map(([key, label]) => {
                const checked = contextScope[key];
                return (
                  <button
                    key={key}
                    type="button"
                    role="checkbox"
                    aria-checked={checked}
                    onClick={() =>
                      onChangeContextScope({
                        ...contextScope,
                        [key]: !checked,
                      })
                    }
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink"
                  >
                    <span>{label}</span>
                    <span
                      className={`grid h-4 w-4 shrink-0 place-items-center rounded border ${
                        checked
                          ? "border-accent bg-accent text-white"
                          : "border-line-strong bg-surface text-transparent"
                      }`}
                    >
                      <Check className="h-3 w-3" strokeWidth={2} />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {workspaceMeta.templates.length > 0 && (
            <div>
              <p className="mb-1.5 text-xs font-medium text-ink-secondary">
                Fokus analisis
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {workspaceMeta.templates.map((tpl) => {
                  const active = workspaceMeta.activeTemplateId === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      disabled={isMutatingWorkspace}
                      onClick={() => onSelectTemplate(tpl.id)}
                      className={`rounded-lg border px-2.5 py-1.5 text-left text-xs transition-colors disabled:opacity-60 ${
                        active
                          ? "border-accent/30 bg-accent-soft font-medium text-accent-hover"
                          : "border-line bg-surface text-ink-secondary hover:bg-surface-hover hover:text-ink"
                      }`}
                    >
                      {tpl.nama}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <button
            type="button"
            disabled={isMutatingWorkspace}
            onClick={onSeedDemo}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-2 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink disabled:opacity-60"
          >
            <RefreshCw {...iconProps} />
            {isMutatingWorkspace
              ? "Memuat data demo..."
              : "Muat data demo bisnis"}
          </button>
        </div>
      )}

      {activePanel === "files" && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileSpreadsheet {...iconProps} className="h-4 w-4 text-accent" />
              <span className="text-[13px] font-medium text-ink">
                Unggah & data file
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup panel file"
              className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink"
            >
              <X {...iconProps} />
            </button>
          </div>

          <div className="flex gap-1 rounded-lg bg-surface-sunken p-1">
            {(
              [
                ["penjualan", "Data penjualan"],
                ["income", "Data income"],
              ] as const
            ).map(([jenis, label]) => (
              <button
                key={jenis}
                type="button"
                onClick={() => setUploadJenis(jenis)}
                className={`flex-1 rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                  uploadJenis === jenis
                    ? "bg-surface text-accent-hover"
                    : "text-ink-secondary hover:text-ink"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.xlsx"
            onChange={handleFileChange}
            className="hidden"
          />

          <button
            type="button"
            disabled={isUploading}
            onClick={() => fileInputRef.current?.click()}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-line-strong bg-surface-warm px-3 py-2.5 text-xs font-medium text-accent transition-colors hover:border-accent/40 hover:bg-accent-soft disabled:opacity-60"
          >
            <Plus {...iconProps} />
            {isUploading
              ? "Mengunggah file..."
              : `Pilih CSV / XLSX (${uploadJenis})`}
          </button>

          <div className="max-h-32 space-y-1.5 overflow-y-auto pr-0.5">
            {workspaceMeta.files.length === 0 ? (
              <p className="text-center text-xs text-ink-muted">
                Belum ada file terunggah di workspace ini.
              </p>
            ) : (
              workspaceMeta.files.map((file) => (
                <div
                  key={file.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-line bg-surface-warm px-2.5 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-ink">{file.nama}</p>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      {file.jenis} · {file.rowCount} baris
                    </p>
                  </div>
                  <span className="shrink-0 text-xs text-ink-secondary">
                    {file.status}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {activePanel === "prompts" && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Zap {...iconProps} className="h-4 w-4 text-accent" />
              <span className="text-[13px] font-medium text-ink">
                Perintah cepat AI
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup perintah cepat"
              className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink"
            >
              <X {...iconProps} />
            </button>
          </div>

          <div className="max-h-48 space-y-1.5 overflow-y-auto pr-0.5">
            {QUICK_PROMPTS.map((item) => (
              <div
                key={item.id}
                className="rounded-lg border border-line bg-surface-warm p-2.5 transition-colors hover:border-line-strong"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-medium text-ink">
                    {item.label}
                  </span>
                  <span className="shrink-0 text-xs font-normal text-ink-muted">
                    {item.tag}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-snug text-ink-secondary">
                  {item.description}
                </p>
                <div className="mt-2 flex gap-1.5">
                  <button
                    type="button"
                    disabled={isStreaming}
                    onClick={() => onSelectQuickPrompt(item.prompt, true)}
                    className="rounded-lg bg-accent px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-50"
                  >
                    Jalankan
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectQuickPrompt(item.prompt, false)}
                    className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink"
                  >
                    Tempel ke input
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activePanel === "activity" && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity {...iconProps} className="h-4 w-4 text-accent" />
              <span className="text-[13px] font-medium text-ink">
                Rencana & jejak AI
              </span>
              {isStreaming && (
                <span className="text-xs font-normal text-accent">· Aktif</span>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup aktivitas AI"
              className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink"
            >
              <X {...iconProps} />
            </button>
          </div>

          <div className="max-h-48 space-y-2.5 overflow-y-auto pr-0.5">
            {plan.length > 0 && (
              <div>
                <p className="mb-1.5 text-xs font-medium text-ink-secondary">
                  Rencana tugas ({plan.length})
                </p>
                <div className="space-y-1">
                  {plan.map((step) => (
                    <div
                      key={step.id}
                      className="flex items-center gap-2 rounded-lg bg-surface-sunken px-2.5 py-1.5 text-xs text-ink-secondary"
                    >
                      <span
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                          step.status === "done"
                            ? "bg-positive"
                            : step.status === "in_progress"
                              ? "bg-accent"
                              : step.status === "blocked"
                                ? "bg-warning"
                                : "bg-ink-muted"
                        }`}
                      />
                      <span className="truncate">{step.judul}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <p className="mb-1.5 text-xs font-medium text-ink-secondary">
                Eksekusi tool ({traces.length})
              </p>
              {traces.length === 0 ? (
                <p className="text-xs text-ink-muted">
                  Belum ada tool yang dijalankan pada sesi ini.
                </p>
              ) : (
                <div className="space-y-1">
                  {traces.map((trace) => (
                    <div
                      key={trace.traceId}
                      className="rounded-lg border border-line bg-surface-warm px-2.5 py-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-mono font-medium text-ink">
                          {toolLabel(trace.tool)}
                        </span>
                        <span
                          className={`shrink-0 text-xs font-medium ${
                            trace.status === "ok"
                              ? "text-positive"
                              : trace.status === "running"
                                ? "text-accent"
                                : "text-danger"
                          }`}
                        >
                          {trace.status === "running"
                            ? "berjalan"
                            : trace.durasiMs !== undefined
                              ? `${trace.durasiMs} ms`
                              : trace.status}
                        </span>
                      </div>
                      {trace.ringkasan && (
                        <p className="mt-1 truncate text-xs text-ink-secondary">
                          {publicText(trace.ringkasan)}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
