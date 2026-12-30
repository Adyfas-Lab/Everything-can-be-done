Ini peta lengkap komponen yang sudah dibuat dan \*\*di mana komponen-komponen itu dipasang\*\* di aplikasi saat ini.

\## 1. Struktur tampilan `/workspace`

Pintu masuknya: `app/workspace/page.tsx` → `<AppShell workspaceId="default" />`

\`\`\`

/workspace

└── AppShell (components/system/AppShell.tsx)

    └── WorkspaceProvider (components/system/WorkspaceContext.tsx)

        └── .athena-workspace

            ├── CanvasViewport  ← layar penuh, area kanvas

            │   ├── LoadingState / EmptyState / ErrorState (components/system/StateViews.tsx)

            │   └── .athena-world

            │       └── CanvasRenderer

            │           ├── Mode "tree" (default)

            │           │   ├── kartu AI widget (absolute, posisi dihitung layout.ts)

            │           │   │   └── CanvasNodeRenderer → WidgetRenderer → WIDGET\_REGISTRY → widget AI

            │           │   └── kartu catatan (.note-obj)

            │           └── Mode "template"

            │               └── satu papan 1120px → TEMPLATE\_REGISTRY → template AI

            ├── WorkspaceSidebar   ← panel kiri floating (344px)

            │   ├── SidebarHeader

            │   ├── SidebarMessageList

            │   └── SidebarComposer

            ├── WorkspaceHeader    ← topbar

            │   └── CanvasTabs

            ├── CanvasToolbar      ← toolbar bawah + zoom kanan bawah

            └── AuditPanel         ← panel kanan (muncul saat auditOpen)

\`\`\`

\*\*Posisi di layar (dari `app/workspace/workspace.css`):\*\*

\- Sidebar: kiri, floating `top:16px left:16px`, lebar 344px.

\- Topbar (`WorkspaceHeader`): atas, mulai dari kanan sidebar; isinya judul template, status sinkron, `CanvasTabs`, tombol Audit, Reset Demo, avatar.

\- Kanvas (`CanvasViewport`): memenuhi layar; kartu AI mengambang di dalam `.athena-world` yang bisa di-pan/zoom/drag.

\- Toolbar (`CanvasToolbar`): bawah tengah; zoom di kanan bawah; toast di atas.

\- `AuditPanel`: slide-over kanan (`top:68px right:16px bottom:20px`, lebar 380px), hanya dirender saat `auditOpen`.

\## 2. Komponen AI terpasang di mana

Semua komponen AI hanya dipasang \*\*di dalam kanvas\*\*, lewat dua jalur:

\### a. Mode `tree` (default) — kartu-kartu AI di kanvas

`CanvasRenderer` mengambil `canvasTree`, mem-flatten section/group menjadi daftar widget (`flattenCanvasWidgets`), menghitung posisi awal (`computeDefaultWorldPlacements`), lalu merender tiap widget sebagai kartu absolut `<article class="athena-obj">`.

Di dalamnya:

`CanvasNodeRenderer` → `WidgetRenderer` → cek allowlist `isCatalogComponent` → ambil komponen dari `WIDGET_REGISTRY` (`lib/ai-ui/registry.ts`).

| `component_type` | Komponen | File | Tampil di kanvas sebagai |

|---|---|---|---|

| `metric_card` | `MetricCard` | `components/ai/widgets/MetricCard.tsx` | Kartu KPI besar + sub-metrik |

| `table` | `DataTable` | `components/ai/widgets/DataTable.tsx` | Tabel dengan filter/sort tampilan, max 8 baris |

| `bar_chart` | `BarChartWidget` | `components/ai/widgets/BarChartWidget.tsx` | Grafik batang |

| `line_chart` | `LineChartWidget` | `components/ai/widgets/LineChartWidget.tsx` | Grafik garis |

| `comparison` | `ComparisonWidget` | `components/ai/widgets/ComparisonWidget.tsx` | Dua nilai berdampingan |

| `finding_list` | `FindingListWidget` | `components/ai/widgets/FindingListWidget.tsx` | Daftar temuan/prioritas |

| `insight` | `InsightCard` | `components/ai/widgets/InsightCard.tsx` | Kartu narasi insight |

| `action_proposal` | `ActionProposalWidget` | `components/ai/widgets/ActionProposalWidget.tsx` | Usulan dengan tombol Setuju/Ubah/Tolak |

| `source_detail` | `SourceDetailWidget` | `components/ai/widgets/SourceDetailWidget.tsx` | Provenance file, rumus, self-check |

Tambahan yang otomatis dibuat `lib/ai-ui/resolver.ts` saat memetakan widget backend:

\- `finding_list` menggantikan tabel untuk sumber `produk.rugi`, `rekonsiliasi.temuan`, `eksekutif.prioritas`.

\- `comparison` ditambahkan di sebelah kartu `rekonsiliasi.selisih_total`.

\- `source_detail` selalu ditambahkan di section `sec_provenance`.

\- Widget `usulan` backend → `action_proposal` dengan `onDecide` → `POST /api/workspace` (`decide_action`).

Catatan: di mode ini `CanvasFrame` tidak dipakai — section/group tidak dirender sebagai bingkai, hanya widget daunnya yang jadi kartu.

\### b. Mode `template` — template AI di kanvas

Tombol `◉` di `CanvasToolbar` mengganti `viewMode` dari `tree` ke `template`. `CanvasRenderer` lalu merender \*\*satu papan template\*\* di posisi kanvas `(620, 260)` lebar 1120px:

`TEMPLATE_REGISTRY[activeTemplateKey]` → komponen dari `components/ai/templates/`:

| Template | Komponen AI yang disusun di dalamnya |

|---|---|

| `ExecutiveSummaryTemplate` | MetricCard, BarChartWidget, FindingListWidget, ActionProposalWidget |

| `ProfitAnalysisTemplate` | MetricCard, BarChartWidget, DataTable, FindingListWidget, SourceDetailWidget |

| `ReconciliationTemplate` | ComparisonWidget, MetricCard, DataTable, FindingListWidget, ActionProposalWidget |

| `PricingStrategyTemplate` | MetricCard, BarChartWidget, DataTable, InsightCard, ActionProposalWidget |

| `SalesPerformanceTemplate` | MetricCard, LineChartWidget, BarChartWidget, DataTable, InsightCard |

Template tidak lewat `WidgetRenderer`; masing-masing mengimpor widget AI langsung dan menyusunnya di dalam `TemplateShell` (grid 12 kolom).

`CanvasTabs` di `WorkspaceHeader` yang mengganti template. Empat template pertama memanggil backend (`apply_template`); `sales_performance` menampilkan pohon sintetis (`getSalesPerformanceSyntheticTree`).

\### c. Alur data ke komponen AI

\`\`\`

GET /api/workspace → snapshot (canvas: 4 tipe backend: kartu/tabel/grafik_batang/usulan)

  → WorkspaceContext.snapshot

  → resolveSnapshotToCanvasTree()       [lib/ai-ui/resolver.ts]

  → CanvasTree berisi 9 component_type

  → CanvasRenderer → CanvasNodeRenderer → WidgetRenderer → widget React

\`\`\`

\## 3. Status pemasangan semua komponen system

\*\*Sudah terpasang dan aktif dipakai:\*\*

| Komponen | Dipasang di |

|---|---|

| `AppShell` | `app/workspace/page.tsx` |

| `WorkspaceProvider` / `useWorkspace` | membungkus `AppShell` |

| `CanvasViewport` | `AppShell` |

| `LoadingState`, `EmptyState`, `ErrorState` (implementasi di `StateViews.tsx`) | `CanvasViewport` |

| `CanvasRenderer` | di dalam `CanvasViewport` |

| `CanvasNodeRenderer`, `WidgetRenderer` | di dalam alur `CanvasRenderer` |

| `WorkspaceSidebar` + `SidebarHeader` + `SidebarMessageList` + `SidebarComposer` | `AppShell` (panel kiri) |

| `WorkspaceHeader` | `AppShell` (topbar) |

| `CanvasTabs` | di dalam `WorkspaceHeader` |

| `CanvasToolbar` | `AppShell` (toolbar bawah) |

| `AuditPanel` | `AppShell` (panel kanan) |

\*\*Sudah dibuat tapi BELUM dipasang di mana pun:\*\*

| Komponen | Keterangan |

|---|---|

| `ChatSidebar` | Tidak di-import. Isinya `ThreadList`, `UploadDropzone`, `PlanPanel`, `ToolTracePanel`, `QuestionCard`, `ApprovalCard`, `MessageList`, `ChatComposer` — semuanya ikut belum muncul di UI. |

| `ThreadList`, `MessageList`, `ChatComposer`, `UploadDropzone`, `PlanPanel`, `ToolTracePanel`, `QuestionCard`, `ApprovalCard` | Hanya dipakai di dalam `ChatSidebar` yang belum dipasang. |

| `ResponsiveLayout` | Tidak dipakai `AppShell` |

| `CanvasFrame` | Tidak dipanggil di jalur render aktif (mode tree merender widget daun langsung; mode template memakai `TemplateShell`) |

| `EmptyState.tsx`, `ErrorState.tsx`, `LoadingState.tsx` | File terpisah hanya berisi komentar; implementasinya ada di `StateViews.tsx` |

\*\*Halaman lain di luar `/workspace`:\*\*

\- `/admin`, `/admin/users`, `/admin/users/[userId]`: server component aktif (bukan bagian inventory komponen UI).

\- `/` (landing), `/auth/login`, `/auth/register`: masih placeholder.

\## 4. Ringkasan penting

\- \*\*Widget AI\*\* terpasang di \*\*kanvas\*\* lewat mode `tree` (kartu-kartu mengambang) dan lewat mode `template`.

\- \*\*Panel kiri\*\* saat ini baru `WorkspaceSidebar` presentational (lokal), belum terkoneksi ke AI; komponen sidebar AI (`ChatSidebar` dkk.) sudah dibuat tapi belum dipasang.

\- \*\*Audit\*\* di panel kanan, \*\*navigasi template\*\* di topbar, \*\*kontrol kanvas\*\* di toolbar bawah.

\- Karena `AppShell` masih mengirim `workspaceId="default"` ke API, snapshot `/api/workspace` akan ditolak backend (`404 WORKSPACE_NOT_FOUND`) sampai wiring itu diperbaiki — jadi komponen AI di kanvas belum akan terisi data nyata meskipun sudah terpasang.