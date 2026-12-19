"use client";

import { useRef, useState } from "react";
import type { AnalysisTemplateId, FileJenis } from "@/lib/analysis";
import {
    ActivityIcon,
    BoltIcon,
    CheckIcon,
    CloseIcon,
    FileSpreadsheetIcon,
    PlusIcon,
    SparkleIcon,
} from "./sidebar-icons";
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

    return (
        <div
            className="mx-3 mb-2 rounded-[14px] border border-[#e5e8ed] bg-white/95 p-3 shadow-[0_8px_24px_rgba(24,35,52,0.08)]"
            role="region"
            aria-label="Fitur sidebar AI"
        >
            {activePanel === "context" && (
                <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                            <span className="inline-block h-2 w-2 rounded-full bg-[#18865b]" />
                            <span className="text-[11px] font-bold text-[#17191c]">
                                Workspace context
                            </span>
                            <span className="rounded-full bg-[#eaf2ff] px-1.5 py-0.5 text-[9px] font-bold text-[#2868d7]">
                                {workspaceMeta.agentMode === "llm"
                                    ? "LLM"
                                    : workspaceMeta.agentMode === "mock"
                                        ? "Demo AI"
                                        : "..."}
                            </span>
                        </div>
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label="Tutup panel konteks"
                            className="rounded-md p-1 text-[#68717d] transition hover:bg-[#f5f7fa] hover:text-[#17191c]"
                        >
                            <CloseIcon className="h-3.5 w-3.5" />
                        </button>
                    </div>

                    <div className="rounded-[10px] bg-[#f5f8fc] px-2.5 py-2 text-[10px] text-[#4d5865]">
                        <div className="flex items-center justify-between">
                            <span>Workspace ID</span>
                            <span className="font-semibold text-[#17191c]">{workspaceId}</span>
                        </div>
                        <div className="mt-1 flex items-center justify-between">
                            <span>File terhubung</span>
                            <span className="font-semibold text-[#18865b]">
                                {workspaceMeta.files.length} file
                            </span>
                        </div>
                    </div>

                    <div>
                        <p className="mb-1.5 text-[9px] font-extrabold tracking-[0.08em] text-[#929aa5] uppercase">
                            Sumber konteks AI
                        </p>
                        <div className="space-y-1">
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
                                        onClick={() =>
                                            onChangeContextScope({
                                                ...contextScope,
                                                [key]: !checked,
                                            })
                                        }
                                        className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-[11px] text-[#4d5865] transition hover:bg-[#f5f7fa]"
                                    >
                                        <span>{label}</span>
                                        <span
                                            className={`flex h-4 w-4 items-center justify-center rounded border ${checked
                                                    ? "border-[#4285f4] bg-[#4285f4] text-white"
                                                    : "border-[#d1d7e0] bg-white text-transparent"
                                                }`}
                                        >
                                            <CheckIcon className="h-2.5 w-2.5" />
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {workspaceMeta.templates.length > 0 && (
                        <div>
                            <p className="mb-1.5 text-[9px] font-extrabold tracking-[0.08em] text-[#929aa5] uppercase">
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
                                            className={`rounded-lg border px-2 py-1.5 text-left text-[10px] transition ${active
                                                    ? "border-[#4285f4]/40 bg-[#edf4ff] font-semibold text-[#2868d7]"
                                                    : "border-[#e5e8ed] bg-white text-[#596371] hover:bg-[#f5f7fa]"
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
                        className="flex w-full items-center justify-center gap-1.5 rounded-[9px] border border-[#e5e8ed] bg-[#f5f7fa] px-2.5 py-1.5 text-[10px] font-semibold text-[#303944] transition hover:bg-[#eaf2ff] hover:text-[#2868d7] disabled:opacity-60"
                    >
                        <SparkleIcon className="h-3 w-3 text-[#4285f4]" />
                        {isMutatingWorkspace ? "Memuat data demo..." : "Muat data demo bisnis"}
                    </button>
                </div>
            )}

            {activePanel === "files" && (
                <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                            <FileSpreadsheetIcon className="h-3.5 w-3.5 text-[#4285f4]" />
                            <span className="text-[11px] font-bold text-[#17191c]">
                                Upload & Data File
                            </span>
                        </div>
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label="Tutup panel file"
                            className="rounded-md p-1 text-[#68717d] transition hover:bg-[#f5f7fa] hover:text-[#17191c]"
                        >
                            <CloseIcon className="h-3.5 w-3.5" />
                        </button>
                    </div>

                    <div className="flex gap-1.5 rounded-lg bg-[#f5f7fa] p-1">
                        {(
                            [
                                ["penjualan", "Data Penjualan"],
                                ["income", "Data Income"],
                            ] as const
                        ).map(([jenis, label]) => (
                            <button
                                key={jenis}
                                type="button"
                                onClick={() => setUploadJenis(jenis)}
                                className={`flex-1 rounded-md px-2 py-1 text-[10px] font-semibold transition ${uploadJenis === jenis
                                        ? "bg-white text-[#2868d7] shadow-xs"
                                        : "text-[#68717d] hover:text-[#17191c]"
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
                        className="flex w-full items-center justify-center gap-1.5 rounded-[10px] border border-dashed border-[#cbdcf8] bg-[#f5f8fc] px-3 py-2.5 text-[11px] font-semibold text-[#2868d7] transition hover:bg-[#eaf2ff] disabled:opacity-60"
                    >
                        <PlusIcon className="h-3.5 w-3.5" />
                        {isUploading
                            ? "Mengunggah file..."
                            : `Pilih CSV / XLSX (${uploadJenis})`}
                    </button>

                    <div className="max-h-32 space-y-1.5 overflow-y-auto pr-0.5">
                        {workspaceMeta.files.length === 0 ? (
                            <p className="text-center text-[10px] text-[#8a929d]">
                                Belum ada file terunggah di workspace ini.
                            </p>
                        ) : (
                            workspaceMeta.files.map((file) => (
                                <div
                                    key={file.id}
                                    className="flex items-center justify-between rounded-lg border border-[#edf0f4] bg-white px-2.5 py-1.5 text-[10px]"
                                >
                                    <div className="min-w-0">
                                        <p className="truncate font-semibold text-[#17191c]">
                                            {file.nama}
                                        </p>
                                        <p className="text-[9px] text-[#68717d]">
                                            {file.jenis} · {file.rowCount} baris
                                        </p>
                                    </div>
                                    <span className="ml-2 shrink-0 rounded-full bg-[#eaf2ff] px-2 py-0.5 text-[9px] font-semibold text-[#2868d7]">
                                        {file.status}
                                    </span>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            )}

            {activePanel === "prompts" && (
                <div className="space-y-2">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                            <BoltIcon className="h-3.5 w-3.5 text-[#4285f4]" />
                            <span className="text-[11px] font-bold text-[#17191c]">
                                Perintah Cepat AI
                            </span>
                        </div>
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label="Tutup perintah cepat"
                            className="rounded-md p-1 text-[#68717d] transition hover:bg-[#f5f7fa] hover:text-[#17191c]"
                        >
                            <CloseIcon className="h-3.5 w-3.5" />
                        </button>
                    </div>

                    <div className="max-h-48 space-y-1.5 overflow-y-auto pr-0.5">
                        {QUICK_PROMPTS.map((item) => (
                            <div
                                key={item.id}
                                className="rounded-[10px] border border-[#edf0f4] bg-[#fcfdfe] p-2 transition hover:border-[#cbdcf8] hover:bg-[#f5f8fc]"
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-[11px] font-semibold text-[#17191c]">
                                        {item.label}
                                    </span>
                                    <span className="rounded-full bg-[#eaf2ff] px-1.5 py-0.5 text-[9px] font-bold text-[#2868d7]">
                                        {item.tag}
                                    </span>
                                </div>
                                <p className="mt-0.5 text-[10px] leading-snug text-[#68717d]">
                                    {item.description}
                                </p>
                                <div className="mt-1.5 flex gap-1.5">
                                    <button
                                        type="button"
                                        disabled={isStreaming}
                                        onClick={() => onSelectQuickPrompt(item.prompt, true)}
                                        className="rounded-md bg-[#4285f4] px-2 py-1 text-[9px] font-semibold text-white transition hover:bg-[#2868d7] disabled:opacity-50"
                                    >
                                        Jalankan
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => onSelectQuickPrompt(item.prompt, false)}
                                        className="rounded-md border border-[#e5e8ed] bg-white px-2 py-1 text-[9px] font-semibold text-[#4d5865] transition hover:bg-[#f5f7fa]"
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
                <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                            <ActivityIcon className="h-3.5 w-3.5 text-[#4285f4]" />
                            <span className="text-[11px] font-bold text-[#17191c]">
                                Rencana & Jejak AI
                            </span>
                            {isStreaming && (
                                <span className="rounded-full bg-[#eaf2ff] px-1.5 py-0.5 text-[9px] font-bold text-[#2868d7]">
                                    Aktif
                                </span>
                            )}
                        </div>
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label="Tutup aktivitas AI"
                            className="rounded-md p-1 text-[#68717d] transition hover:bg-[#f5f7fa] hover:text-[#17191c]"
                        >
                            <CloseIcon className="h-3.5 w-3.5" />
                        </button>
                    </div>

                    <div className="max-h-48 space-y-2 overflow-y-auto pr-0.5">
                        {plan.length > 0 && (
                            <div>
                                <p className="mb-1 text-[9px] font-extrabold tracking-[0.08em] text-[#929aa5] uppercase">
                                    Rencana Tugas ({plan.length})
                                </p>
                                <div className="space-y-1">
                                    {plan.map((step) => (
                                        <div
                                            key={step.id}
                                            className="flex items-center gap-2 rounded-lg bg-[#f5f7fa] px-2 py-1.5 text-[10px] text-[#303944]"
                                        >
                                            <span
                                                className={`h-2 w-2 shrink-0 rounded-full ${step.status === "done"
                                                        ? "bg-[#18865b]"
                                                        : step.status === "in_progress"
                                                            ? "animate-pulse bg-[#4285f4]"
                                                            : step.status === "blocked"
                                                                ? "bg-amber-500"
                                                                : "bg-[#cbd5e1]"
                                                    }`}
                                            />
                                            <span className="truncate">{step.judul}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        <div>
                            <p className="mb-1 text-[9px] font-extrabold tracking-[0.08em] text-[#929aa5] uppercase">
                                Eksekusi Tool ({traces.length})
                            </p>
                            {traces.length === 0 ? (
                                <p className="text-[10px] text-[#8a929d]">
                                    Belum ada tool yang dijalankan pada sesi ini.
                                </p>
                            ) : (
                                <div className="space-y-1">
                                    {traces.map((trace) => (
                                        <div
                                            key={trace.traceId}
                                            className="rounded-lg border border-[#edf0f4] bg-white px-2.5 py-1.5 text-[10px]"
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="truncate font-semibold text-[#17191c]">
                                                    {trace.tool}
                                                </span>
                                                <span
                                                    className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold ${trace.status === "ok"
                                                            ? "bg-emerald-50 text-[#18865b]"
                                                            : trace.status === "running"
                                                                ? "bg-[#eaf2ff] text-[#2868d7]"
                                                                : "bg-rose-50 text-rose-600"
                                                        }`}
                                                >
                                                    {trace.status === "running"
                                                        ? "running"
                                                        : trace.durasiMs !== undefined
                                                            ? `${trace.durasiMs}ms`
                                                            : trace.status}
                                                </span>
                                            </div>
                                            {trace.ringkasan && (
                                                <p className="mt-0.5 truncate text-[9px] text-[#68717d]">
                                                    {trace.ringkasan}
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
