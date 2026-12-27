"use client";

import { useState, type ReactNode } from "react";
import { Sparkles } from "lucide-react";
import { APP_NAME } from "@/lib/brand";
import { TEMPLATE_CATALOG } from "@/lib/ai-ui/resolver";
import { CANVAS_GRID_CLASS } from "@/lib/ai-ui/layout";
import { TEMPLATE_REGISTRY } from "@/lib/ai-ui/registry";
import type {
  CanvasNode,
  CanvasWidgetNode,
  InputFieldData,
  TemplateKey,
} from "@/lib/ai-ui/schemas";
import type { FileJenis } from "@/lib/analysis/types";
import type { RecentWorkspaceSession } from "@/lib/workspace-sessions";

const SHOWCASE_SESSIONS: RecentWorkspaceSession[] = [
  {
    id: "chat-demo-profit",
    title: "Analisis profit & rekonsiliasi",
    project: "analisis-profit",
    updatedAt: "09:00",
  },
  {
    id: "chat-demo-harga",
    title: "Strategi harga produk",
    project: "strategi-harga",
    updatedAt: "Kemarin",
  },
];
import { ActionProposalWidget } from "@/components/ai/widgets/ActionProposalWidget";
import { BarChartWidget } from "@/components/ai/widgets/BarChartWidget";
import { ComparisonWidget } from "@/components/ai/widgets/ComparisonWidget";
import { DataTable } from "@/components/ai/widgets/DataTable";
import { FindingListWidget } from "@/components/ai/widgets/FindingListWidget";
import { InsightCard } from "@/components/ai/widgets/InsightCard";
import { InputFieldWidget } from "@/components/ai/widgets/InputFieldWidget";
import { KpiScorecardWidget } from "@/components/ai/widgets/KpiScorecardWidget";
import { LineChartWidget } from "@/components/ai/widgets/LineChartWidget";
import { MetricCard } from "@/components/ai/widgets/MetricCard";
import { PivotTableWidget } from "@/components/ai/widgets/PivotTableWidget";
import { RecordFormWidget } from "@/components/ai/widgets/RecordFormWidget";
import { SourceDetailWidget } from "@/components/ai/widgets/SourceDetailWidget";
import { VarianceBridgeWidget } from "@/components/ai/widgets/VarianceBridgeWidget";
import {
  UnknownWidgetFallback,
  WidgetAppearanceProvider,
  WidgetCardShell,
} from "@/components/ai/widgets/WidgetState";
import { ApprovalCard } from "@/components/system/ApprovalCard";
import { AuditPanel } from "@/components/system/AuditPanel";
import { CanvasChatSidebar } from "@/components/system/CanvasChatSidebar";
import { CanvasFrame } from "@/components/system/CanvasFrame";
import { CanvasNodeRenderer } from "@/components/system/CanvasNodeRenderer";
import { CanvasRenderer } from "@/components/system/CanvasRenderer";
import { CanvasTabs } from "@/components/system/CanvasTabs";
import { CanvasToolbar } from "@/components/system/CanvasToolbar";
import { CanvasViewport } from "@/components/system/CanvasViewport";
import { ChatComposer } from "@/components/system/ChatComposer";
import { ChatSidebar } from "@/components/system/ChatSidebar";
import { MessageList } from "@/components/system/MessageList";
import { MultiFrameBoard } from "@/components/system/MultiFrameBoard";
import { PlanPanel } from "@/components/system/PlanPanel";
import { QuestionCard } from "@/components/system/QuestionCard";
import { ResponsiveLayout } from "@/components/system/ResponsiveLayout";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/system/StateViews";
import { ThreadList } from "@/components/system/ThreadList";
import { ToolTracePanel } from "@/components/system/ToolTracePanel";
import { UploadDropzone } from "@/components/system/UploadDropzone";
import { WidgetRenderer } from "@/components/system/WidgetRenderer";
import { WorkspaceHeader } from "@/components/system/WorkspaceHeader";
import { SidebarComposer } from "@/components/Sidebar/SidebarComposer";
import { SidebarHeader } from "@/components/Sidebar/SidebarHeader";
import { SidebarMessageList } from "@/components/Sidebar/SidebarMessageList";
import { WorkspaceSidebar } from "@/components/Sidebar/WorkspaceSidebar";
import { AthenaAsciiBackdrop } from "@/components/Welcome/AthenaAsciiBackdrop";
import { WelcomeComposer } from "@/components/Welcome/WelcomeComposer";
import { WelcomeSidebar } from "@/components/Welcome/WelcomeSidebar";
import { WorkspaceWelcome } from "@/components/Welcome/WorkspaceWelcome";
import { LoginForm } from "@/components/auth/LoginForm";
import { RegisterForm } from "@/components/auth/RegisterForm";
import { InteractionMockDemo } from "./InteractionMockDemo";
import { ShowcaseWorkspaceProvider } from "./ShowcaseWorkspaceProvider";
import {
  sampleActionVariants,
  sampleApproval,
  sampleCanvasTreeWidgetNodes,
  sampleFiles,
  sampleFormFields,
  sampleFormFieldsReadOnly,
  sampleInputLinked,
  sampleInputNumber,
  sampleInputSelect,
  sampleInputText,
  samplePlanSteps,
  sampleQuestion,
  sampleSelfCheckFailed,
  sampleTemplateSnapshot,
  sampleThreads,
  sampleTraces,
  widgetBarMulti,
  widgetBarSingle,
  widgetComparison,
  widgetFindings,
  widgetInsight,
  widgetLine,
  widgetLineMulti,
  widgetMetric,
  widgetSource,
  widgetTable,
} from "./fixtures";
import { useWorkspace } from "@/components/system/WorkspaceContext";

const NAV_ITEMS = [
  { id: "widget", label: "Widget AI" },
  { id: "templates", label: "Template" },
  { id: "chat", label: "Chat & agen" },
  { id: "workspace", label: "Workspace" },
  { id: "sidebar", label: "Sidebar & welcome" },
  { id: "auth", label: "Auth" },
  { id: "legacy", label: "Legacy & catatan" },
];

const noop = () => undefined;

async function mockFormSubmit() {
  return {
    ok: true,
    successMessage: "Data berhasil disimpan (mock lokal, tanpa menulis record).",
  };
}

async function mockFormFail() {
  return {
    ok: false,
    error: "Server sedang sibuk. Data belum tersimpan, silakan coba lagi.",
  };
}

async function mockFormUpload(file: File) {
  return {
    ok: true as const,
    ref: {
      file_id: "11111111-1111-4111-8111-111111111111",
      filename: file.name,
      mime_type: file.type,
      size_bytes: file.size,
    },
  };
}

async function mockUpload(file: File, jenis: FileJenis) {
  void file;
  void jenis;
  return { ok: true };
}

function Frame({
  children,
  className = "",
  ariaLabel,
  inert = false,
  padded = false,
}: {
  children: ReactNode;
  className?: string;
  ariaLabel?: string;
  inert?: boolean;
  padded?: boolean;
}) {
  return (
    <div
      role={ariaLabel ? "group" : undefined}
      aria-label={ariaLabel}
      inert={inert}
      className={`showcase-frame ${
        padded ? "showcase-frame--padded" : ""
      } ${className}`}
    >
      {children}
    </div>
  );
}

function Section({
  id,
  index,
  title,
  description,
  children,
}: {
  id: string;
  index: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      className="showcase-section"
      aria-labelledby={`${id}-title`}
    >
      <header className="showcase-section-head">
        <span className="showcase-section-index" aria-hidden="true">
          {index}
        </span>
        <div>
          <h2 id={`${id}-title`}>{title}</h2>
          <p>{description}</p>
        </div>
      </header>
      {children}
    </section>
  );
}

function Group({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <div className="showcase-group">
      <div className="showcase-group-head">
        <h3>{title}</h3>
        {description && <p>{description}</p>}
      </div>
      {children}
    </div>
  );
}

function Demo({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="showcase-demo">
      <div className="showcase-demo-label">
        <span className="showcase-demo-dot" aria-hidden="true" />
        <span>{label}</span>
      </div>
      {hint && <p className="showcase-demo-hint">{hint}</p>}
      <div className="showcase-demo-body">{children}</div>
    </div>
  );
}

function DemoResult({ text }: { text: string | null }) {
  if (!text) return null;
  return <p className="showcase-demo-result">{text}</p>;
}

function ConnectedTemplate({ templateKey }: { templateKey: TemplateKey }) {
  const { decideAction, busyActionId } = useWorkspace();
  const Template = TEMPLATE_REGISTRY[templateKey];
  return (
    <Template
      snapshot={sampleTemplateSnapshot}
      onDecide={decideAction}
      busyActionId={busyActionId}
    />
  );
}

function ConnectedActionProposal() {
  const { snapshot, decideAction, busyActionId } = useWorkspace();
  return (
    <ActionProposalWidget
      title="Usulan Tindakan"
      subtitle="Setujui, ubah, atau tolak usulan — status disimpan di provider demo lokal"
      items={snapshot?.pendingActions ?? []}
      onDecide={decideAction}
      busyActionId={busyActionId}
    />
  );
}

function ConnectedThreadList() {
  const { threads, activeThreadId, selectThread, deleteThread } =
    useWorkspace();
  return (
    <ThreadList
      threads={threads}
      activeThreadId={activeThreadId}
      onSelectThread={selectThread}
      onDeleteThread={deleteThread}
    />
  );
}

function ConnectedSidebarMessageList() {
  const { threads, activeThread, selectThread, deleteThread } =
    useWorkspace();
  return (
    <SidebarMessageList
      threads={threads}
      activeThread={activeThread}
      onSelectThread={selectThread}
      onDeleteThread={deleteThread}
      autoScroll={false}
    />
  );
}

function InputFieldDemo({
  id,
  title,
  data,
  disabled = false,
  loading = false,
  error = null,
}: {
  id: string;
  title: string;
  data: InputFieldData;
  disabled?: boolean;
  loading?: boolean;
  error?: string | null;
}) {
  const [saved, setSaved] = useState<string | null>(null);
  return (
    <div className="space-y-2">
      <InputFieldWidget
        componentId={`showcase-${id}`}
        title={title}
        data={data}
        disabled={disabled}
        loading={loading}
        error={error}
        onSaveValue={async (_componentId, value) => {
          const text =
            value === null
              ? "(kosong)"
              : typeof value === "object"
                ? value.filename ?? value.file_id
                : String(value);
          setSaved(text);
          return { ok: true };
        }}
      />
      {saved !== null && (
        <p className="showcase-demo-result">
          Tersimpan di demo lokal:{" "}
          <span className="font-medium text-ink-secondary">{saved}</span>
        </p>
      )}
    </div>
  );
}

function ApprovalDemo({ disabled = false }: { disabled?: boolean }) {
  const [result, setResult] = useState<string | null>(null);
  return (
    <div className="space-y-2">
      <ApprovalCard
        approval={sampleApproval}
        disabled={disabled}
        onDecide={(payload) => setResult(JSON.stringify(payload))}
      />
      <DemoResult text={result ? `Callback onDecide (demo): ${result}` : null} />
    </div>
  );
}

function QuestionDemo({ disabled = false }: { disabled?: boolean }) {
  const [result, setResult] = useState<string | null>(null);
  return (
    <div className="space-y-2">
      <QuestionCard
        question={sampleQuestion}
        disabled={disabled}
        onAnswer={(answer) => setResult(answer)}
      />
      <DemoResult text={result ? `Callback onAnswer (demo): ${result}` : null} />
    </div>
  );
}

function EmptyStateDemo() {
  const [clicked, setClicked] = useState(false);
  return (
    <div className="space-y-2">
      <EmptyState
        actionLabel="Muat Data Demo"
        onAction={() => setClicked(true)}
      />
      <DemoResult text={clicked ? "Aksi demo dipicu." : null} />
    </div>
  );
}

function ErrorStateDemo() {
  const [tries, setTries] = useState(0);
  return (
    <div className="space-y-2">
      <ErrorState
        message="Snapshot workspace gagal dimuat karena layanan analisis tidak merespons."
        onRetry={() => setTries((count) => count + 1)}
      />
      <DemoResult
        text={tries > 0 ? `Percobaan muat ulang (demo): ${tries}` : null}
      />
    </div>
  );
}

function ChatComposerDemo({
  disabled = false,
  error = null,
}: {
  disabled?: boolean;
  error?: string | null;
}) {
  const [last, setLast] = useState<string | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  return (
    <div className="w-full max-w-[560px] space-y-2">
      <div className="overflow-hidden rounded-xl border border-line bg-surface">
        <ChatComposer
          disabled={disabled}
          error={error}
          uploadOpen={uploadOpen}
          onToggleUpload={() => setUploadOpen((open) => !open)}
          onSend={(message) => setLast(message)}
        />
      </div>
      {uploadOpen && (
        <UploadDropzone files={sampleFiles} onUpload={mockUpload} />
      )}
      <DemoResult text={last ? `Pesan terkirim (demo): ${last}` : null} />
    </div>
  );
}

function SidebarComposerDemo() {
  const [sent, setSent] = useState<string | null>(null);
  return (
    <div className="w-full max-w-[392px] space-y-2">
      <div className="overflow-hidden rounded-2xl border border-line bg-white">
        <SidebarComposer
          onSend={(prompt) => {
            setSent(prompt);
          }}
        />
      </div>
      <DemoResult text={sent ? `Pesan terkirim (demo): ${sent}` : null} />
    </div>
  );
}

function WelcomeComposerDemo({ disabled = false }: { disabled?: boolean }) {
  const [last, setLast] = useState<string | null>(null);
  return (
    <div className="w-full max-w-[700px]">
      <WelcomeComposer
        disabled={disabled}
        onSubmit={(prompt) => {
          setLast(prompt);
        }}
      />
      {last && (
        <p className="mt-2 text-center text-xs leading-relaxed text-ink-secondary">
          Contoh prompt terkirim (demo):{" "}
          <span className="font-medium text-ink">{last}</span>
        </p>
      )}
    </div>
  );
}

function WorkspaceComposition() {
  return (
    <ShowcaseWorkspaceProvider scenario="default" auditOpen={false}>
      <div className="athena-workspace">
        <div inert>
          <WorkspaceHeader />
        </div>
        <CanvasChatSidebar autoScroll={false} onNewChat={noop} />
        <CanvasViewport>
          <CanvasRenderer />
        </CanvasViewport>
        <CanvasToolbar />
        <AuditPanel />
      </div>
    </ShowcaseWorkspaceProvider>
  );
}

const rendererSection: CanvasNode = {
  id: "showcase-node-section",
  kind: "section",
  title: "Seksi lewat CanvasNodeRenderer",
  description: "Node section → group → widget",
  children: [
    {
      id: "showcase-node-group",
      kind: "group",
      title: "Grup komponen",
      description: "Grup bersarang dengan widget dari fixture",
      children: sampleCanvasTreeWidgetNodes,
    },
  ],
};

const widgetRendererNodes: CanvasWidgetNode[] = [
  ...sampleCanvasTreeWidgetNodes,
  {
    id: "tree-metric-loading",
    kind: "widget",
    component_type: "metric_card",
    title: "Kartu loading",
    props: { ...widgetMetric, title: "Kartu loading" },
    loading: true,
  },
  {
    id: "tree-metric-error",
    kind: "widget",
    component_type: "metric_card",
    title: "Kartu error",
    props: { ...widgetMetric, title: "Kartu error" },
    error: "Sumber data tidak tersedia.",
  },
];

const toneWaspadaMetric = {
  ...widgetMetric,
  title: "Kesehatan Laba & Omzet",
  value: 2650000,
  status: "waspada" as const,
  statusLabel: "Kondisi waspada",
  subtitle: "Estimasi laba bersih setelah HPP & potongan kanal",
};

const negatifMetric = {
  ...widgetMetric,
  title: "Laba Produk",
  value: -145000,
  status: "bahaya" as const,
  statusLabel: "Rugi",
  subtitle: "Topi Polos setelah potongan marketplace",
  subMetrics: [],
};

const netralMetric = {
  ...widgetMetric,
  title: "Total Omzet",
  value: 12400000,
  status: "netral" as const,
  statusLabel: "Stabil",
  subtitle: "Akumulasi omzet seluruh kanal",
  subMetrics: [],
};

const comparisonPositif = {
  ...widgetComparison,
  title: "Estimasi vs Aktual",
  leftValue: 8120000,
  rightValue: 8120000,
  differenceLabel: "Sesuai estimasi",
  status: "positif" as const,
};

export function ShowcaseClient() {
  return (
    <div className="showcase-root">
      <div className="showcase-shell">
        <header className="showcase-topbar">
          <div className="showcase-brand">
            <span className="showcase-brand-mark" aria-hidden="true">
              <Sparkles className="h-3.5 w-3.5" />
            </span>
            <span>{APP_NAME} · Showcase UI</span>
          </div>
          <nav className="showcase-nav" aria-label="Navigasi bagian showcase">
            {NAV_ITEMS.map((item) => (
              <a key={item.id} href={`#${item.id}`}>
                {item.label}
              </a>
            ))}
          </nav>
        </header>

        <div className="showcase-hero">
          <p className="showcase-eyebrow">Galeri komponen · mode demo lokal</p>
          <h1>Showcase komponen UI {APP_NAME}</h1>
          <p className="showcase-lead">
            Semua komponen antarmuka {APP_NAME} dikumpulkan di satu halaman
            tanpa shell workspace: widget AI beserta state kosong/loading/error,
            lima template kanvas, komponen chat dan agen, chrome workspace,
            sidebar, halaman sambutan, formulir autentikasi, serta komponen
            legacy. Setiap pratinjau berjalan di dalam frame sendiri. Formulir
            auth dan aksi navigasi dinonaktifkan (inert); interaksi widget,
            chat, dan sidebar memakai data fixture statis tanpa memanggil agen.
          </p>
          <ul className="showcase-legend">
            <li>Tanpa AppShell workspace</li>
            <li>Data fixture statis</li>
            <li>Interaksi lokal/demo</li>
            <li>Form auth inert</li>
          </ul>
        </div>

        <Section
          id="widget"
          index="01"
          title="Widget AI & state"
          description="Sepuluh widget katalog beserta varian nada, status loading/error/kosong, shell kartu, dan fallback widget tak dikenal."
        >
          <Group
            title="MetricCard"
            description="Angka utama dengan garis ledger, badge status semantik, dan submetrik."
          >
            <div className="showcase-grid">
              <Demo label="Positif + subMetrik">
                <MetricCard {...widgetMetric} />
              </Demo>
              <Demo label="Waspada">
                <MetricCard {...toneWaspadaMetric} />
              </Demo>
              <Demo label="Negatif / bahaya">
                <MetricCard {...negatifMetric} />
              </Demo>
              <Demo label="Netral">
                <MetricCard {...netralMetric} />
              </Demo>
              <Demo label="Loading">
                <MetricCard {...widgetMetric} loading />
              </Demo>
              <Demo label="Error">
                <MetricCard
                  {...widgetMetric}
                  error="Sumber data estimasi tidak ditemukan."
                />
              </Demo>
            </div>
          </Group>

          <Group
            title="DataTable"
            description="Tabel dengan pencarian, urutan kolom, format angka/rupiah/persen, dan badge status."
          >
            <div className="showcase-grid showcase-grid--wide">
              <Demo
                label="10 baris · maxRows 6"
                hint="Cari baris dan klik judul kolom untuk mengurutkan."
              >
                <DataTable {...widgetTable} />
              </Demo>
              <Demo label="Loading">
                <DataTable {...widgetTable} loading />
              </Demo>
              <Demo label="Error">
                <DataTable
                  {...widgetTable}
                  error="Data penjualan gagal diproses."
                />
              </Demo>
              <Demo label="Kosong">
                <DataTable {...widgetTable} rows={[]} />
              </Demo>
            </div>
          </Group>

          <Group
            title="BarChartWidget & LineChartWidget"
            description="Grafik batang satu/multi seri dan grafik garis tren, lengkap dengan state kosong."
          >
            <div className="showcase-grid showcase-grid--wide">
              <Demo label="BarChart · satu seri">
                <BarChartWidget {...widgetBarSingle} />
              </Demo>
              <Demo label="BarChart · multi seri (grouped)">
                <BarChartWidget {...widgetBarMulti} mode="grouped" />
              </Demo>
              <Demo label="BarChart · stacked">
                <BarChartWidget {...widgetBarMulti} mode="stacked" />
              </Demo>
              <Demo label="BarChart · horizontal">
                <BarChartWidget {...widgetBarMulti} mode="horizontal" />
              </Demo>
              <Demo label="BarChart · loading">
                <BarChartWidget {...widgetBarSingle} loading />
              </Demo>
              <Demo label="BarChart · error">
                <BarChartWidget
                  {...widgetBarSingle}
                  error="Gagal memuat grafik laba per produk."
                />
              </Demo>
              <Demo label="BarChart · kosong">
                <BarChartWidget
                  {...widgetBarSingle}
                  categories={[]}
                  series={[]}
                />
              </Demo>
              <Demo label="LineChart · satu seri">
                <LineChartWidget {...widgetLine} />
              </Demo>
              <Demo label="LineChart · multi seri">
                <LineChartWidget {...widgetLineMulti} />
              </Demo>
              <Demo label="LineChart · area + target/forecast">
                <LineChartWidget
                  title="Proyeksi omzet vs target"
                  subtitle="Area diisi pada seri aktual, garis putus-putus untuk target/forecast"
                  labels={["Jan", "Feb", "Mar", "Apr", "Mei", "Jun"]}
                  series={[
                    { name: "Aktual", values: [12000000, 14500000, 13800000, 16200000, 17400000, 18900000] },
                    { name: "Target", values: [13000000, 14000000, 15000000, 16000000, 17000000, 18000000] },
                    { name: "Forecast", values: [12000000, 14200000, 15100000, 16500000, 17900000, 19400000] },
                  ]}
                  unit="rupiah"
                  area
                  targetSeries="Target"
                />
              </Demo>
              <Demo label="LineChart · loading">
                <LineChartWidget {...widgetLine} loading />
              </Demo>
              <Demo label="LineChart · error">
                <LineChartWidget
                  {...widgetLine}
                  error="Gagal memuat tren penjualan harian."
                />
              </Demo>
              <Demo label="LineChart · kosong">
                <LineChartWidget {...widgetLine} labels={[]} series={[]} />
              </Demo>
            </div>
          </Group>

          <Group
            title="ComparisonWidget"
            description="Perbandingan dua nilai dengan selisih dan status semantik."
          >
            <div className="showcase-grid">
              <Demo label="Bahaya (aktual lebih rendah)">
                <ComparisonWidget {...widgetComparison} />
              </Demo>
              <Demo label="Positif (sesuai estimasi)">
                <ComparisonWidget {...comparisonPositif} />
              </Demo>
              <Demo label="Loading">
                <ComparisonWidget {...widgetComparison} loading />
              </Demo>
              <Demo label="Error">
                <ComparisonWidget
                  {...widgetComparison}
                  error="Perbandingan estimasi vs aktual tidak tersedia."
                />
              </Demo>
            </div>
          </Group>

          <Group
            title="FindingListWidget"
            description="Daftar temuan dengan empat tingkat severity, jumlah, dan nominal."
          >
            <div className="showcase-grid">
              <Demo label="Semua severity">
                <FindingListWidget
                  title="Temuan rekonsiliasi"
                  subtitle="Empat tingkat prioritas"
                  items={widgetFindings}
                />
              </Demo>
              <Demo label="Kosong">
                <FindingListWidget
                  title="Temuan rekonsiliasi"
                  subtitle="Tanpa anomali"
                  items={[]}
                />
              </Demo>
              <Demo label="Loading">
                <FindingListWidget
                  title="Temuan rekonsiliasi"
                  items={widgetFindings}
                  loading
                />
              </Demo>
              <Demo label="Error">
                <FindingListWidget
                  title="Temuan rekonsiliasi"
                  items={widgetFindings}
                  error="Gagal menyusun daftar temuan."
                />
              </Demo>
            </div>
          </Group>

          <Group
            title="InsightCard"
            description="Ringkasan naratif dengan bukti, sorotan, dan variasi tone."
          >
            <div className="showcase-grid showcase-grid--wide">
              <Demo label="Positif + highlights + evidence">
                <InsightCard {...widgetInsight} />
              </Demo>
              <Demo label="Waspada tanpa evidence">
                <InsightCard
                  {...widgetInsight}
                  title="Ringkasan Eksekutif"
                  summary="Margin bersih estimasi 21,4% dengan kondisi waspada. Satu produk masih rugi dan dana tertahan Rp620.000."
                  tone="waspada"
                  evidenceRef={undefined}
                  highlights={[
                    "Topi Polos masih rugi setelah potongan marketplace.",
                    "Dana belum cair Rp620.000 menunggu verifikasi.",
                  ]}
                />
              </Demo>
              <Demo label="Loading">
                <InsightCard {...widgetInsight} loading />
              </Demo>
              <Demo label="Error">
                <InsightCard
                  {...widgetInsight}
                  error="Gagal merangkum insight."
                />
              </Demo>
              <Demo label="Kosong">
                <InsightCard {...widgetInsight} summary="" />
              </Demo>
            </div>
          </Group>

          <Group
            title="ActionProposalWidget"
            description="Usulan tindakan HITL: interaktif lewat provider demo, plus tampilan semua status."
          >
            <div className="showcase-grid showcase-grid--wide">
              <Demo
                label="Interaktif · provider demo lokal"
                hint="Setujui, ubah, atau tolak usulan. Perubahan status tersimpan di state lokal halaman ini."
              >
                <ShowcaseWorkspaceProvider scenario="pending" sidebarOpen={false}>
                  <ConnectedActionProposal />
                </ShowcaseWorkspaceProvider>
              </Demo>
              <Demo
                label="Semua status (tanpa aksi)"
                hint="Diusulkan, diterapkan, ditolak, dan dibatalkan."
              >
                <ActionProposalWidget
                  title="Usulan Tindakan"
                  subtitle="Status lengkap dari fixture statis"
                  items={sampleActionVariants}
                />
              </Demo>
              <Demo label="Loading">
                <ActionProposalWidget
                  title="Usulan Tindakan"
                  items={sampleActionVariants}
                  loading
                />
              </Demo>
              <Demo label="Error">
                <ActionProposalWidget
                  title="Usulan Tindakan"
                  items={sampleActionVariants}
                  error="Gagal memuat usulan tindakan."
                />
              </Demo>
              <Demo label="Kosong">
                <ActionProposalWidget title="Usulan Tindakan" items={[]} />
              </Demo>
            </div>
          </Group>

          <Group
            title="SourceDetailWidget"
            description="Provenance data, daftar file sumber, rumus, dan hasil pemeriksaan perhitungan."
          >
            <div className="showcase-grid showcase-grid--wide">
              <Demo label="Lengkap · pemeriksaan lulus">
                <SourceDetailWidget {...widgetSource} />
              </Demo>
              <Demo label="Pemeriksaan gagal">
                <SourceDetailWidget
                  {...widgetSource}
                  title="Sumber & Pemeriksaan (gagal)"
                  selfCheck={sampleSelfCheckFailed}
                />
              </Demo>
              <Demo label="Tanpa file & tanpa pemeriksaan">
                <SourceDetailWidget
                  {...widgetSource}
                  title="Sumber data kosong"
                  files={[]}
                  selfCheck={null}
                />
              </Demo>
              <Demo label="Loading">
                <SourceDetailWidget {...widgetSource} loading />
              </Demo>
              <Demo label="Error">
                <SourceDetailWidget
                  {...widgetSource}
                  error="Gagal memuat sumber data."
                />
              </Demo>
            </div>
          </Group>

          <Group
            title="InputFieldWidget"
            description="Input angka, teks, select, read-only terhubung, nonaktif, loading, dan error."
          >
            <div className="showcase-grid">
              <Demo label="Number" hint="Coba ubah nilai lalu simpan/blur.">
                <InputFieldDemo
                  id="number"
                  title="Target Margin"
                  data={sampleInputNumber}
                />
              </Demo>
              <Demo label="Text">
                <InputFieldDemo
                  id="text"
                  title="Nama Kanal"
                  data={sampleInputText}
                />
              </Demo>
              <Demo label="Select">
                <InputFieldDemo
                  id="select"
                  title="Kategori Kanal"
                  data={sampleInputSelect}
                />
              </Demo>
              <Demo label="Read-only terhubung">
                <InputFieldDemo
                  id="linked"
                  title="Biaya Tetap"
                  data={sampleInputLinked}
                />
              </Demo>
              <Demo label="Disabled">
                <InputFieldDemo
                  id="disabled"
                  title="Input Dinonaktifkan"
                  data={sampleInputNumber}
                  disabled
                />
              </Demo>
              <Demo label="Loading">
                <InputFieldDemo
                  id="loading"
                  title="Memuat Input"
                  data={sampleInputNumber}
                  loading
                />
              </Demo>
              <Demo label="Error">
                <InputFieldDemo
                  id="error"
                  title="Input Gagal"
                  data={sampleInputNumber}
                  error="Nilai input gagal dimuat."
                />
              </Demo>
            </div>
          </Group>

          <Group
            title="RecordFormWidget (produksi)"
            description="Form record produksi dengan field bertipe, validasi wajib/rentang, error per field, pending, sukses, gagal, loading, dan read-only. Submit memakai callback mock lokal."
          >
            <div className="showcase-grid showcase-grid--wide">
              <Demo
                label="Default · submit mock sukses"
                hint="Klik Simpan; field wajib kosong ditolak sebelum submit."
              >
                <RecordFormWidget
                  formId="form-showcase-default"
                  canvasId="frame-showcase"
                  title="Catat Item Baru"
                  description="Isian dikirim sebagai baris baru (append-only)."
                  submitLabel="Simpan record"
                  fields={sampleFormFields}
                  onSubmit={mockFormSubmit}
                  onUploadFile={mockFormUpload}
                />
              </Demo>
              <Demo
                label="Error per field + error form"
                hint="Field wajib kosong dan nominal di bawah minimum."
              >
                <RecordFormWidget
                  formId="form-showcase-field-errors"
                  canvasId="frame-showcase"
                  title="Catat Item Baru (validasi gagal)"
                  description="Pesan error tampil di field terkait dan ringkasan di atas form."
                  initialValues={{
                    "field-tanggal": "2026-12-24",
                    "field-item": null,
                    "field-nominal": -1000,
                    "field-verifikasi": false,
                  }}
                  initialFieldErrors={{
                    "field-item": "Field ini wajib diisi.",
                    "field-nominal": "Nilai tidak boleh kurang dari 0.",
                  }}
                  initialFormError="Periksa kembali isian yang ditandai."
                  fields={sampleFormFields}
                  onSubmit={mockFormSubmit}
                  onUploadFile={mockFormUpload}
                />
              </Demo>
              <Demo label="Pending / menyimpan" hint="Tombol dan input dinonaktifkan.">
                <RecordFormWidget
                  formId="form-showcase-pending"
                  canvasId="frame-showcase"
                  title="Catat Item Baru (pending)"
                  submitLabel="Simpan record"
                  fields={sampleFormFields}
                  onSubmit={mockFormSubmit}
                  onUploadFile={mockFormUpload}
                  pending
                />
              </Demo>
              <Demo label="Sukses" hint="Konfirmasi setelah submit berhasil.">
                <RecordFormWidget
                  formId="form-showcase-success"
                  canvasId="frame-showcase"
                  title="Catat Item Baru (sukses)"
                  fields={sampleFormFields}
                  initialValues={{
                    "field-tanggal": "2026-12-24",
                    "field-item": "Jaket Denim",
                    "field-nominal": 125000,
                    "field-verifikasi": true,
                  }}
                  initialSuccessMessage="Data berhasil disimpan sebagai baris baru."
                  onSubmit={mockFormSubmit}
                  onUploadFile={mockFormUpload}
                />
              </Demo>
              <Demo label="Gagal submit" hint="Error form-level saat server menolak.">
                <RecordFormWidget
                  formId="form-showcase-failed"
                  canvasId="frame-showcase"
                  title="Catat Item Baru (gagal)"
                  fields={sampleFormFields}
                  initialFormError="Server sedang sibuk. Data belum tersimpan, silakan coba lagi."
                  onSubmit={mockFormFail}
                  onUploadFile={mockFormUpload}
                />
              </Demo>
              <Demo label="Loading" hint="Skeleton saat data form dimuat.">
                <RecordFormWidget
                  formId="form-showcase-loading"
                  canvasId="frame-showcase"
                  title="Catat Item Baru (loading)"
                  fields={sampleFormFields}
                  onSubmit={mockFormSubmit}
                  loading
                />
              </Demo>
              <Demo label="Read-only" hint="Form tidak dapat diubah pengguna.">
                <RecordFormWidget
                  formId="form-showcase-readonly"
                  canvasId="frame-showcase"
                  title="Catat Item Baru (read-only)"
                  fields={sampleFormFieldsReadOnly}
                  readOnly
                />
              </Demo>
              <Demo label="Error muat form">
                <RecordFormWidget
                  formId="form-showcase-error"
                  canvasId="frame-showcase"
                  title="Catat Item Baru (error)"
                  fields={sampleFormFields}
                  error="Form gagal dimuat dari server."
                />
              </Demo>
            </div>
          </Group>

          <Group
            title="Interaksi form & tabel record (mock lokal)"
            description="Input bertipe (date, checkbox, file, required) dan form mock lokal yang menambah baris ke tabel record tanpa menulis ke database."
          >
            <InteractionMockDemo />
          </Group>

          <Group
            title="WidgetCardShell & UnknownWidgetFallback"
            description="Shell kartu dasar untuk semua widget dan fallback tipe yang belum terdaftar."
          >
            <div className="showcase-grid">
              <Demo label="Konten normal + badge">
                <WidgetCardShell
                  title="Widget kustom"
                  subtitle="Shell kartu standar"
                  badge={
                    <span className="inline-flex items-center rounded-full border border-line bg-surface-warm px-2 py-0.5 text-[11px] font-medium text-ink-secondary">
                      Badge
                    </span>
                  }
                  className="h-full"
                >
                  <p className="text-xs leading-relaxed text-ink-secondary">
                    Konten bebas di dalam shell kartu dengan header dan badge.
                  </p>
                </WidgetCardShell>
              </Demo>
              <Demo label="Loading">
                <WidgetCardShell title="Memuat data" loading>
                  {null}
                </WidgetCardShell>
              </Demo>
              <Demo label="Error">
                <WidgetCardShell
                  title="Gagal memuat"
                  error="Contoh pesan error yang aman ditampilkan."
                >
                  {null}
                </WidgetCardShell>
              </Demo>
              <Demo label="Empty">
                <WidgetCardShell
                  title="Belum ada data"
                  empty
                  emptyMessage="Data belum tersedia untuk periode ini."
                >
                  {null}
                </WidgetCardShell>
              </Demo>
              <Demo label="UnknownWidgetFallback">
                <UnknownWidgetFallback
                  componentType="heatmap_produk"
                  title="Heatmap produk"
                />
              </Demo>
            </div>
          </Group>

          <Group
            title="Komponen analisis P0"
            description="KPI Scorecard, Pivot Table, dan Variance Bridge (Chart.js floating bar) dengan state lengkap."
          >
            <div className="showcase-grid showcase-grid--wide">
              <Demo label="KpiScorecardWidget · default">
                <KpiScorecardWidget
                  title="Scorecard Q4"
                  subtitle="Aktual vs target per metrik"
                  unit="rupiah"
                  items={[
                    { metric: "Omzet kotor", actual: 185000000, target: 180000000, variance: 5000000, achievementPct: 102.8, status: "on_track" },
                    { metric: "Laba bersih", actual: 26500000, target: 30000000, variance: -3500000, achievementPct: 88.3, status: "watch" },
                    { metric: "Biaya akuisisi", actual: 14000000, target: 20000000, variance: -6000000, achievementPct: 70, status: "off_track" },
                    { metric: "Pesanan aktif", actual: 342, target: null, variance: null, achievementPct: null, status: "no_target", unit: "angka" },
                  ]}
                />
              </Demo>
              <Demo label="KpiScorecardWidget · appearance biru">
                <WidgetAppearanceProvider appearance={{ background: "biru", border: "none" }}>
                  <KpiScorecardWidget
                    title="Target utama"
                    unit="persen"
                    items={[
                      { metric: "Retensi 30 hari", actual: 84, target: 85, variance: -1, achievementPct: 98.8, status: "on_track" },
                    ]}
                  />
                </WidgetAppearanceProvider>
              </Demo>
              <Demo label="PivotTableWidget · cross-tab">
                <PivotTableWidget
                  title="Kontribusi per kanal dan kuartal"
                  subtitle="Intensitas warna mengikuti besaran sel"
                  rowLabel="Kanal"
                  columns={["Q1", "Q2", "Q3", "Q4"]}
                  unit="rupiah"
                  rows={[
                    { rowKey: "Marketplace", values: { Q1: 42000000, Q2: 51000000, Q3: 48500000, Q4: 62000000 } },
                    { rowKey: "Website", values: { Q1: 15000000, Q2: 19000000, Q3: 24000000, Q4: 29500000 } },
                    { rowKey: "Retur", values: { Q1: -2100000, Q2: -1800000, Q3: -3400000, Q4: -1950000 } },
                  ]}
                />
              </Demo>
              <Demo label="PivotTableWidget · kosong">
                <PivotTableWidget
                  title="Pivot kosong"
                  columns={[]}
                  rows={[]}
                  unit="angka"
                />
              </Demo>
              <Demo label="VarianceBridgeWidget · waterfall">
                <VarianceBridgeWidget
                  title="Jembatan varians laba"
                  subtitle="Budget ke aktual Q4"
                  unit="rupiah"
                  steps={[
                    { label: "Budget", kind: "baseline", delta: 30000000, start: 0, end: 30000000 },
                    { label: "Volume", kind: "positive", delta: 8500000, start: 30000000, end: 38500000 },
                    { label: "Diskon", kind: "negative", delta: -6200000, start: 38500000, end: 32300000 },
                    { label: "Ongkir", kind: "negative", delta: -5800000, start: 32300000, end: 26500000 },
                    { label: "Aktual", kind: "total", delta: 26500000, start: 0, end: 26500000 },
                  ]}
                />
              </Demo>
              <Demo label="VarianceBridgeWidget · selisih nol">
                <VarianceBridgeWidget
                  title="Tanpa selisih"
                  unit="rupiah"
                  steps={[
                    { label: "Budget", kind: "baseline", delta: 20000000, start: 0, end: 20000000 },
                    { label: "Aktual", kind: "total", delta: 20000000, start: 0, end: 20000000 },
                  ]}
                />
              </Demo>
            </div>
          </Group>

          <Group
            title="Appearance & LEGO Chrome"
            description="Default transparan tanpa border/background; preset hitam/putih/biru, hex #RRGGBB, border tipis/tebal, serta ring fokus/terpilih di luar chrome AI."
          >
            <div className="showcase-grid">
              <Demo label="Default transparan" hint="background: none, border: none">
                <WidgetCardShell
                  title="Laba bersih"
                  subtitle="Menyatu dengan permukaan frame"
                >
                  <p className="text-2xl font-semibold tabular-nums text-ink">
                    Rp12.400.000
                  </p>
                </WidgetCardShell>
              </Demo>
              <Demo label="Token: biru" hint="background: biru">
                <WidgetCardShell
                  title="Sorotan target"
                  subtitle="Kontras teks dihitung otomatis"
                  appearance={{ background: "biru", border: "none" }}
                >
                  <p className="text-2xl font-semibold tabular-nums text-ink">
                    94,2%
                  </p>
                </WidgetCardShell>
              </Demo>
              <Demo label="Token: hitam + border tipis">
                <WidgetCardShell
                  title="Ringkasan gelap"
                  subtitle="Foreground otomatis terang"
                  appearance={{
                    background: "hitam",
                    border: { color: "biru", width: "tipis" },
                  }}
                >
                  <p className="text-2xl font-semibold tabular-nums text-ink">
                    Rp8.250.000
                  </p>
                </WidgetCardShell>
              </Demo>
              <Demo label="Custom #RRGGBB + border tebal" hint="#0F766E">
                <WidgetCardShell
                  title="Margin aktual"
                  subtitle="Hex 6 digit tervalidasi"
                  appearance={{
                    background: "#0F766E",
                    border: { color: "#115E59", width: "tebal" },
                  }}
                >
                  <p className="text-2xl font-semibold tabular-nums text-ink">
                    21,4%
                  </p>
                </WidgetCardShell>
              </Demo>
              <Demo label="State terpilih" hint="Outline di luar appearance">
                <WidgetCardShell
                  title="Widget aktif"
                  subtitle="Ring fokus tetap terlihat"
                  selected
                  appearance={{
                    background: "putih",
                    border: { color: "hitam", width: "tipis" },
                  }}
                >
                  <p className="text-xs leading-relaxed text-ink-secondary">
                    Ring seleksi dan fokus dirender di luar warna background/border.
                  </p>
                </WidgetCardShell>
              </Demo>
              <Demo label="State error" hint="Pesan error di atas chrome AI">
                <WidgetCardShell
                  title="Validasi gagal"
                  appearance={{ background: "#1E293B", border: "none" }}
                  error="Kolom wajib belum ditemukan di dataset."
                >
                  {null}
                </WidgetCardShell>
              </Demo>
            </div>
          </Group>
        </Section>

        <Section
          id="templates"
          index="02"
          title="Template kanvas AI"
          description="Lima template dari TEMPLATE_REGISTRY yang dirender dengan snapshot fixture berisi widget sumber terkait."
        >
          <ShowcaseWorkspaceProvider scenario="default">
            <div className="showcase-stack">
              {TEMPLATE_CATALOG.map((template) => (
                <Demo
                  key={template.key}
                  label={`${template.label} · ${template.key}`}
                  hint={template.description}
                >
                  <Frame
                    className="showcase-frame--template"
                    ariaLabel={`Pratinjau template ${template.label}`}
                  >
                    <div className="p-4 sm:p-5 md:p-6">
                      <ConnectedTemplate templateKey={template.key} />
                    </div>
                  </Frame>
                </Demo>
              ))}
            </div>
          </ShowcaseWorkspaceProvider>
        </Section>

        <Section
          id="chat"
          index="03"
          title="Chat & sistem agen"
          description="State standar, rencana agen, jejak tool, kartu HITL, daftar percakapan, composer, upload, sidebar chat, dan layout responsif."
        >
          <Group
            title="State & status agen"
            description="Komponen state kosong/loading/error, panel rencana, trace tool, dan interrupt persetujuan/pertanyaan."
          >
            <div className="showcase-grid">
              <Demo label="LoadingState">
                <LoadingState />
              </Demo>
              <Demo label="EmptyState + aksi">
                <EmptyStateDemo />
              </Demo>
              <Demo label="ErrorState + retry">
                <ErrorStateDemo />
              </Demo>
              <Demo label="PlanPanel">
                <PlanPanel steps={samplePlanSteps} />
              </Demo>
              <Demo label="ToolTracePanel · terbuka">
                <ToolTracePanel traces={sampleTraces} defaultOpen />
              </Demo>
              <Demo label="ApprovalCard">
                <ApprovalDemo />
              </Demo>
              <Demo label="ApprovalCard · disabled">
                <ApprovalDemo disabled />
              </Demo>
              <Demo label="QuestionCard">
                <QuestionDemo />
              </Demo>
              <Demo label="QuestionCard · disabled">
                <QuestionDemo disabled />
              </Demo>
            </div>
          </Group>

          <Group
            title="Percakapan"
            description="Daftar thread, daftar pesan, composer, dan dropzone unggah data."
          >
            <div className="showcase-grid showcase-grid--wide">
              <Demo label="ThreadList · interaktif">
                <ShowcaseWorkspaceProvider scenario="default">
                  <Frame padded ariaLabel="ThreadList">
                    <ConnectedThreadList />
                  </Frame>
                </ShowcaseWorkspaceProvider>
              </Demo>
              <Demo label="UploadDropzone · dengan file">
                <UploadDropzone files={sampleFiles} onUpload={mockUpload} />
              </Demo>
              <Demo
                label="UploadDropzone · tanpa file"
                hint="Pilih file CSV/XLSX atau tarik ke area unggah; unggahan hanya meniru progres."
              >
                <UploadDropzone files={[]} onUpload={mockUpload} />
              </Demo>
              <Demo label="MessageList · default">
                <Frame className="showcase-frame--message" ariaLabel="MessageList">
                  <div className="h-full overflow-y-auto p-4">
                    <MessageList
                      thread={sampleThreads[0]}
                      autoScroll={false}
                    />
                  </div>
                </Frame>
              </Demo>
              <Demo label="MessageList · agen berjalan">
                <Frame
                  className="showcase-frame--message"
                  ariaLabel="MessageList agen berjalan"
                >
                  <div className="h-full overflow-y-auto p-4">
                    <MessageList
                      thread={sampleThreads[0]}
                      isAgentRunning
                      autoScroll={false}
                    />
                  </div>
                </Frame>
              </Demo>
              <Demo label="ChatComposer · aktif">
                <ChatComposerDemo />
              </Demo>
              <Demo label="ChatComposer · error">
                <ChatComposerDemo error="Koneksi ke agen terputus. Coba lagi." />
              </Demo>
              <Demo label="ChatComposer · disabled">
                <ChatComposerDemo disabled />
              </Demo>
            </div>
          </Group>

          <Group
            title="Komposisi chat"
            description="ChatSidebar lengkap dan ResponsiveLayout dua panel, terhubung ke provider demo."
          >
            <div className="showcase-stack">
              <Demo
                label="ChatSidebar"
                hint="Semua komponen chat dalam satu panel; kirim pesan untuk melihat balasan demo lokal."
              >
                <ShowcaseWorkspaceProvider scenario="pending">
                  <Frame
                    className="showcase-frame--chat"
                    ariaLabel="ChatSidebar"
                  >
                    <div className="h-full">
                      <ChatSidebar autoScroll={false} />
                    </div>
                  </Frame>
                </ShowcaseWorkspaceProvider>
              </Demo>
              <Demo
                label="ResponsiveLayout"
                hint="Sidebar chat di kiri dan area workspace di kanan; tab mobile mengikuti breakpoint viewport."
              >
                <ShowcaseWorkspaceProvider scenario="pending">
                  <Frame
                    className="showcase-frame--responsive"
                    ariaLabel="ResponsiveLayout"
                  >
                    <div className="flex h-full flex-col">
                      <ResponsiveLayout
                        sidebar={<ChatSidebar autoScroll={false} />}
                        workspace={
                          <div className="min-h-0 flex-1 overflow-y-auto p-4">
                            <div className="mb-4 rounded-xl border border-dashed border-line-strong bg-surface-warm p-4 text-xs leading-relaxed text-ink-secondary">
                              Area workspace (placeholder). Di aplikasi nyata,
                              bagian ini memuat CanvasViewport dan
                              MultiFrameBoard.
                            </div>
                            <MultiFrameBoard />
                          </div>
                        }
                      />
                    </div>
                  </Frame>
                </ShowcaseWorkspaceProvider>
              </Demo>
            </div>
          </Group>
        </Section>

        <Section
          id="workspace"
          index="04"
          title="Workspace & chrome"
          description="Komposisi workspace penuh di dalam frame, header, toolbar, tab template, panel audit, frame kanvas, renderer node/widget, dan state MultiFrameBoard."
        >
          <Demo
            label="Komposisi workspace lengkap"
            hint="CanvasChatSidebar + WorkspaceHeader + CanvasViewport/CanvasRenderer + CanvasToolbar + AuditPanel aktif lewat provider demo. Header dinonaktifkan (inert) agar aksi logout tidak dijalankan."
          >
            <Frame
              className="showcase-frame--workspace"
              ariaLabel="Komposisi workspace"
            >
              <WorkspaceComposition />
            </Frame>
          </Demo>

          <Group
            title="Chrome workspace"
            description="Header admin, toolbar kanvas pada workspace kosong, dan tab navigasi template."
          >
            <div className="showcase-grid showcase-grid--wide">
              <Demo
                label="WorkspaceHeader · admin"
                hint="Tautan Admin muncul untuk peran admin; header inert agar tidak menavigasi."
              >
                <ShowcaseWorkspaceProvider scenario="admin" sidebarOpen={false}>
                  <Frame
                    className="showcase-frame--header"
                    ariaLabel="WorkspaceHeader admin"
                  >
                    <div inert className="h-full">
                      <WorkspaceHeader />
                    </div>
                  </Frame>
                </ShowcaseWorkspaceProvider>
              </Demo>
              <Demo
                label="CanvasToolbar · workspace kosong"
                hint="Urungkan/Ulangi nonaktif; Muat ulang dan Muat Demo aktif."
              >
                <ShowcaseWorkspaceProvider
                  scenario="empty"
                  sidebarOpen={false}
                  auditOpen={false}
                >
                  <Frame
                    className="showcase-frame--toolbar"
                    ariaLabel="CanvasToolbar"
                  >
                    <CanvasToolbar />
                  </Frame>
                </ShowcaseWorkspaceProvider>
              </Demo>
              <Demo
                label="CanvasTabs"
                hint="Klik tab untuk mengganti template aktif pada provider demo."
              >
                <ShowcaseWorkspaceProvider scenario="default">
                  <Frame
                    padded
                    className="showcase-frame--card"
                    ariaLabel="CanvasTabs"
                  >
                    <CanvasTabs />
                  </Frame>
                </ShowcaseWorkspaceProvider>
              </Demo>
            </div>
          </Group>

          <Group
            title="AuditPanel"
            description="Panel log audit mengambang dengan aksi batalkan perubahan dan state kosong."
          >
            <div className="showcase-grid showcase-grid--wide">
              <Demo
                label="Dengan log audit"
                hint="Klik Batalkan untuk melihat status berubah menjadi sudah dibatalkan."
              >
                <ShowcaseWorkspaceProvider scenario="default" auditOpen>
                  <Frame
                    className="showcase-frame--audit"
                    ariaLabel="AuditPanel berisi log"
                  >
                    <AuditPanel />
                  </Frame>
                </ShowcaseWorkspaceProvider>
              </Demo>
              <Demo label="Tanpa log">
                <ShowcaseWorkspaceProvider scenario="empty" auditOpen>
                  <Frame
                    className="showcase-frame--audit"
                    ariaLabel="AuditPanel kosong"
                  >
                    <AuditPanel />
                  </Frame>
                </ShowcaseWorkspaceProvider>
              </Demo>
            </div>
          </Group>

          <Group
            title="CanvasFrame"
            description="Frame section/group dengan kontrol lipat, loading, dan error."
          >
            <div className="showcase-grid">
              <Demo label="Section · terbuka">
                <CanvasFrame
                  title="Ringkasan bisnis"
                  description="Frame section default dengan grid kanvas"
                  variant="section"
                >
                  <WidgetCardShell title="Komponen contoh" className="col-span-12">
                    <p className="text-xs leading-relaxed text-ink-secondary">
                      Konten di dalam grid kanvas.
                    </p>
                  </WidgetCardShell>
                </CanvasFrame>
              </Demo>
              <Demo label="Group · tanpa tombol lipat">
                <CanvasFrame
                  title="Grup komponen"
                  description="Varian group dengan latar surface-warm"
                  variant="group"
                  collapsible={false}
                >
                  <WidgetCardShell title="Komponen grup" className="col-span-12">
                    <p className="text-xs leading-relaxed text-ink-secondary">
                      Konten grup.
                    </p>
                  </WidgetCardShell>
                </CanvasFrame>
              </Demo>
              <Demo label="Section · terlipat default">
                <CanvasFrame
                  title="Frame terlipat"
                  description="defaultCollapsed = true"
                  variant="section"
                  defaultCollapsed
                >
                  <WidgetCardShell title="Tersembunyi">
                    <p>Konten tersembunyi saat terlipat.</p>
                  </WidgetCardShell>
                </CanvasFrame>
              </Demo>
              <Demo label="Loading">
                <CanvasFrame
                  title="Memuat frame"
                  variant="section"
                  loading
                >
                  {null}
                </CanvasFrame>
              </Demo>
              <Demo label="Error">
                <CanvasFrame
                  title="Frame gagal"
                  variant="section"
                  error="Gagal memuat isi frame."
                >
                  {null}
                </CanvasFrame>
              </Demo>
            </div>
          </Group>

          <Group
            title="CanvasNodeRenderer & WidgetRenderer"
            description="Renderer rekursif node section/group/widget dan renderer widget berbasis registry."
          >
            <div className="showcase-stack">
              <Demo
                label="CanvasNodeRenderer · section → group → widget"
                hint="Node section dan group dirender sebagai CanvasFrame; widget memakai WidgetRenderer."
              >
                <ShowcaseWorkspaceProvider scenario="default">
                  <Frame
                    padded
                    ariaLabel="CanvasNodeRenderer"
                  >
                    <CanvasNodeRenderer node={rendererSection} />
                  </Frame>
                </ShowcaseWorkspaceProvider>
              </Demo>
              <Demo
                label="WidgetRenderer"
                hint="Widget katalog, widget tak dikenal, serta varian loading/error."
              >
                <ShowcaseWorkspaceProvider scenario="default">
                  <Frame padded ariaLabel="WidgetRenderer">
                    <div className={CANVAS_GRID_CLASS}>
                      {widgetRendererNodes.map((node) => (
                        <WidgetRenderer key={node.id} widget={node} />
                      ))}
                    </div>
                  </Frame>
                </ShowcaseWorkspaceProvider>
              </Demo>
            </div>
          </Group>

          <Group
            title="MultiFrameBoard · state"
            description="State kosong (bisa memuat data demo), loading, dan error dengan tombol coba muat ulang."
          >
            <div className="showcase-grid showcase-grid--wide">
              <Demo
                label="Workspace kosong"
                hint="Klik Muat Data Demo untuk mengisi kanvas pada provider demo."
              >
                <ShowcaseWorkspaceProvider scenario="empty" sidebarOpen={false}>
                  <Frame
                    className="showcase-frame--board"
                    ariaLabel="MultiFrameBoard kosong"
                  >
                    <MultiFrameBoard />
                  </Frame>
                </ShowcaseWorkspaceProvider>
              </Demo>
              <Demo label="Loading">
                <ShowcaseWorkspaceProvider
                  scenario="loading"
                  sidebarOpen={false}
                >
                  <Frame
                    className="showcase-frame--board"
                    ariaLabel="MultiFrameBoard loading"
                  >
                    <MultiFrameBoard />
                  </Frame>
                </ShowcaseWorkspaceProvider>
              </Demo>
              <Demo
                label="Error"
                hint="Klik Coba muat ulang untuk memulihkan snapshot pada provider demo."
              >
                <ShowcaseWorkspaceProvider
                  scenario="error"
                  sidebarOpen={false}
                >
                  <Frame
                    className="showcase-frame--board"
                    ariaLabel="MultiFrameBoard error"
                  >
                    <MultiFrameBoard />
                  </Frame>
                </ShowcaseWorkspaceProvider>
              </Demo>
            </div>
          </Group>
        </Section>

        <Section
          id="sidebar"
          index="05"
          title="Sidebar & halaman sambutan"
          description="Komponen sidebar terpisah, sidebar sambutan, komposer sambutan, latar ASCII, dan halaman sambutan lengkap."
        >
          <Group
            title="Komponen sidebar"
            description="SidebarHeader, SidebarComposer, SidebarMessageList, dan AthenaAsciiBackdrop."
          >
            <div className="showcase-grid">
              <Demo label="SidebarHeader">
                <Frame
                  className="showcase-frame--sidebar-card"
                  ariaLabel="SidebarHeader"
                >
                  <SidebarHeader onNewChat={noop} onCollapse={noop} />
                </Frame>
              </Demo>
              <Demo
                label="SidebarComposer"
                hint="Tulis pesan lalu Enter/klik kirim untuk melihat callback demo."
              >
                <SidebarComposerDemo />
              </Demo>
              <Demo
                label="SidebarMessageList"
                hint="Pilih atau hapus percakapan; daftar pesan thread aktif tampil di bawah."
              >
                <ShowcaseWorkspaceProvider scenario="default">
                  <Frame
                    className="showcase-frame--sidebar-list"
                    ariaLabel="SidebarMessageList"
                  >
                    <div className="flex h-full flex-col bg-white">
                      <ConnectedSidebarMessageList />
                    </div>
                  </Frame>
                </ShowcaseWorkspaceProvider>
              </Demo>
              <Demo
                label="AthenaAsciiBackdrop"
                hint="Latar ASCII berputar di dalam panggung berukuran tetap."
              >
                <Frame
                  className="showcase-frame--ascii"
                  ariaLabel="AthenaAsciiBackdrop"
                >
                  <div className="athena-welcome sidebar-hidden showcase-ascii-stage">
                    <AthenaAsciiBackdrop />
                  </div>
                </Frame>
              </Demo>
            </div>
          </Group>

          <Group
            title="WelcomeComposer"
            description="Komposer halaman sambutan dengan placeholder berganti otomatis."
          >
            <div className="showcase-grid showcase-grid--wide">
              <Demo label="Aktif">
                <WelcomeComposerDemo />
              </Demo>
              <Demo label="Nonaktif (disabled)">
                <WelcomeComposerDemo disabled />
              </Demo>
            </div>
          </Group>

          <Group
            title="WelcomeSidebar"
            description="Sidebar kaca untuk halaman sambutan dengan sesi demo; konten dinonaktifkan (inert) agar tautan/aksi tidak dijalankan."
          >
            <Demo
              label="WelcomeSidebar"
              hint="Pratinjau memakai DEMO_SESSIONS dengan email dan peran contoh."
            >
              <Frame
                className="showcase-frame--sidebar"
                ariaLabel="WelcomeSidebar"
              >
                <div inert className="h-full">
                  <WelcomeSidebar
                    open
                    sessions={SHOWCASE_SESSIONS}
                    userEmail="pemilik@athena.id"
                    userRole="user"
                    onToggleOpen={noop}
                    onNewChat={noop}
                    onSelectSession={noop}
                  />
                </div>
              </Frame>
            </Demo>
          </Group>

          <Group
            title="WorkspaceWelcome"
            description="Halaman sambutan penuh: sidebar sesi, latar ASCII, hero, dan composer. Kedua pratinjau inert."
          >
            <div className="showcase-stack">
              <Demo
                label="WorkspaceWelcome · akun aktif"
                hint="userEmail pemilik@athena.id, peran user."
              >
                <Frame
                  className="showcase-frame--welcome"
                  ariaLabel="WorkspaceWelcome akun aktif"
                >
                  <div inert className="h-full">
                    <WorkspaceWelcome
                      userEmail="pemilik@athena.id"
                      userRole="user"
                      accountActive
                    />
                  </div>
                </Frame>
              </Demo>
              <Demo
                label="WorkspaceWelcome · akun nonaktif"
                hint="Menampilkan peringatan akun nonaktif dan menonaktifkan komposer."
              >
                <Frame
                  className="showcase-frame--welcome"
                  ariaLabel="WorkspaceWelcome akun nonaktif"
                >
                  <div inert className="h-full">
                    <WorkspaceWelcome
                      userEmail="pemilik@athena.id"
                      userRole="user"
                      accountActive={false}
                    />
                  </div>
                </Frame>
              </Demo>
            </div>
          </Group>
        </Section>

        <Section
          id="auth"
          index="06"
          title="Formulir autentikasi"
          description="LoginForm dan RegisterForm dalam frame terpisah. Keduanya inert sehingga submit server action tidak dapat dipicu dari showcase."
        >
          <div className="showcase-grid showcase-grid--wide">
            <Demo
              label="LoginForm"
              hint="nextPath=/workspace"
            >
              <Frame
                className="showcase-frame--auth"
                ariaLabel="LoginForm"
              >
                <div inert className="h-full">
                  <LoginForm nextPath="/workspace" />
                </div>
              </Frame>
            </Demo>
            <Demo
              label="RegisterForm"
              hint="nextPath=/workspace"
            >
              <Frame
                className="showcase-frame--auth-register"
                ariaLabel="RegisterForm"
              >
                <div inert className="h-full">
                  <RegisterForm nextPath="/workspace" />
                </div>
              </Frame>
            </Demo>
          </div>
        </Section>

        <Section
          id="legacy"
          index="07"
          title="Komponen legacy & catatan cakupan"
          description="WorkspaceSidebar lama tetap ditampilkan sebagai referensi; beberapa berkas sengaja tidak dirender."
        >
          <div className="showcase-grid showcase-grid--wide">
            <Demo
              label="WorkspaceSidebar (legacy)"
              hint="Sidebar lama penyimpan state lokal: buat chat baru, pilih/hapus thread, dan kirim pesan teks."
            >
              <Frame
                className="showcase-frame--legacy"
                ariaLabel="WorkspaceSidebar legacy"
              >
                <WorkspaceSidebar
                  initialThreads={sampleThreads}
                  autoScroll={false}
                />
              </Frame>
            </Demo>
            <div className="showcase-notes">
              <h3>Catatan cakupan</h3>
              <ul>
                <li>
                  <strong>AppShell</strong> sengaja tidak dirender karena route
                  showcase tidak memakai shell workspace.
                </li>
                <li>
                  <strong>components/Canvas/*</strong> (CanvasWorkspace,
                  CanvasChrome, CanvasCardView, hook, dan canvas-math) adalah
                  kode lama yang tidak lagi dipakai serta memiliki listener
                  global, sehingga tidak ditampilkan.
                </li>
                <li>
                  <strong>Sidebar/sidebarFeaturePanels.tsx</strong> dan
                  <strong> sidebar-types.ts</strong> adalah WIP yang belum
                  dilacak git; tidak ditampilkan. Barrel
                  <strong> sidebarMessageListt.tsx</strong> hanya re-export dari
                  SidebarMessageList dan WorkspaceSidebar yang sudah tampil.
                </li>
                <li>
                  <strong>system/EmptyState.tsx</strong>,
                  <strong> ErrorState.tsx</strong>, dan
                  <strong> LoadingState.tsx</strong> hanya berisi komentar;
                  implementasi sebenarnya ada di StateViews.tsx dan sudah
                  ditampilkan.
                </li>
                <li>
                  <strong>ConnectorLayer</strong> tampil otomatis di dalam
                  MultiFrameBoard ketika snapshot memiliki link; tidak dibuat
                  pratinjau terpisah.
                </li>
                <li>
                  Semua interaksi bersifat lokal/demo. Tidak ada panggilan agen
                  atau aksi tulis server. Satu-satunya permintaan jaringan
                  opsional adalah pembacaan <code>/api/me/usage</code> oleh
                  komponen sambutan, dan kegagalannya diabaikan.
                </li>
              </ul>
            </div>
          </div>
        </Section>
      </div>
    </div>
  );
}
