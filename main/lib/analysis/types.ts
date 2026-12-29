export type CanvasSection = "estimasi" | "sudah_pasti" | "perlu_ditindak";

export type WidgetType = "kartu" | "tabel" | "grafik_batang" | "usulan";

export type AnalysisTemplateId =
  | "estimasi_laba"
  | "rekonsiliasi_income"
  | "strategi_harga"
  | "ringkasan_eksekutif";

export type FeeRule = {
  kanal: string;
  persenPotongan: number;
  biayaTetap: number;
  updatedAt: string;
};

export type ProductMaster = {
  nama: string;
  hpp: number | null;
  hargaJual: number;
  hargaSebelumnya?: number | null;
};

export type SalesRow = {
  id: string;
  orderId: string;
  produk: string;
  qty: number;
  hargaSatuan: number;
  tanggal: string;
  status: "selesai" | "diproses" | "batal" | "retur";
  rowHash: string;
  isDuplicate: boolean;
  excluded: boolean;
};

export type IncomeRow = {
  id: string;
  orderId: string;
  jumlahBersih: number;
  potonganTotal: number | null;
  tanggalCair: string;
  isRefund?: boolean;
  rowHash?: string;
};

export type EstimasiPerBaris = {
  rowId: string;
  orderId: string;
  produk: string;
  qty: number;
  hargaSatuan: number;
  hppSatuan: number;
  omzet: number;
  hppTotal: number;
  potonganEstimasi: number;
  estimasiNet: number;
  labaEstimasi: number;
};

export type EstimasiPerProduk = {
  produk: string;
  qtyTerjual: number;
  omzet: number;
  hppTotal: number;
  potonganEstimasi: number;
  labaEstimasi: number;
  marginPersen: number;
  statusMargin: "rugi" | "tipis" | "sehat";
};

export type EstimasiPerPesanan = {
  orderId: string;
  produkRingkas: string;
  omzet: number;
  hppTotal: number;
  potonganEstimasi: number;
  estimasiNet: number;
  labaEstimasi: number;
  statusPesanan: SalesRow["status"];
};

export type EstimasiDataset = {
  versi: number;
  createdAt: string;
  params: {
    persenPotongan: number;
    biayaTetap: number;
  };
  jumlahBarisSumber: number;
  barisDiAnalisis: number;
  barisDuplikat: number;
  total: {
    omzet: number;
    hppTotal: number;
    potonganEstimasi: number;
    estimasiNet: number;
    labaEstimasi: number;
    marginPersen: number;
  };
  perBaris: EstimasiPerBaris[];
  perProduk: EstimasiPerProduk[];
  perPesanan: EstimasiPerPesanan[];
  produkRugi: EstimasiPerProduk[];
};

export type KlasifikasiTemuan =
  | "cocok"
  | "potongan_lebih_besar"
  | "dana_belum_cair"
  | "retur_batal"
  | "tidak_ditemukan_di_penjualan"
  | "perlu_ditinjau";

export type RekonsiliasiTemuan = {
  orderId: string;
  produk: string;
  klasifikasi: KlasifikasiTemuan;
  omzet: number;
  estimasiPotongan: number;
  estimasiNet: number;
  aktualNet: number | null;
  potonganAktual: number | null;
  selisih: number;
  labaAktual: number | null;
  dugaanPenyebab: string;
};

export type RekonsiliasiDataset = {
  versi: number;
  createdAt: string;
  estimasiVersi: number;
  toleransiRupiah: number;
  total: {
    estimasiNetTotal: number;
    aktualNetDiterima: number;
    danaBelumCair: number;
    selisihTotal: number;
    labaEstimasi: number;
    labaPasti: number;
  };
  ringkasanKlasifikasi: Record<KlasifikasiTemuan, number>;
  tarifEfektifPersen: number;
  perPesanan: RekonsiliasiTemuan[];
  temuan: RekonsiliasiTemuan[];
};

export type StrategiHargaItem = {
  produk: string;
  hpp: number;
  hargaSekarang: number;
  tarifDipakaiPersen: number;
  potonganPerUnit: number;
  labaBersihPerUnit: number;
  marginPersen: number;
  hargaImpas: number;
  hargaRekomendasi: number;
  kenaikanHarga: number;
  statusHarga: "rugi_per_unit" | "margin_tipis" | "sehat";
};

export type StrategiHargaDataset = {
  versi: number;
  createdAt: string;
  targetMarginPersen: number;
  tarifDipakaiPersen: number;
  ringkasan: {
    totalProduk: number;
    produkRugi: number;
    produkTipis: number;
    potensiTambahanLabaPerUnit: number;
  };
  perProduk: StrategiHargaItem[];
};

export type PrioritasEksekutif = {
  prioritas: string;
  kategori: string;
  dampakEstimasi: number;
  rekomendasi: string;
};

export type RingkasanEksekutifDataset = {
  versi: number;
  createdAt: string;
  kpi: {
    omzet: number;
    labaEstimasi: number;
    labaPasti: number;
    danaTertahan: number;
    kebocoranPotongan: number;
    marginBersihPersen: number;
    skorKesehatan: "sehat" | "waspada" | "kritis";
  };
  prioritas: PrioritasEksekutif[];
};

export type SelfCheckItem = {
  kode: string;
  nama: string;
  lulus: boolean;
  detail: string;
};

export type SelfCheckResult = {
  jenis: "estimasi" | "rekonsiliasi";
  lulus: boolean;
  pemeriksaan: SelfCheckItem[];
};

export type ActionJenis =
  | "perbarui_tarif_potongan"
  | "usulkan_harga_baru"
  | "buat_draf_komplain";

export type ActionStatus = "diusulkan" | "diterapkan" | "ditolak" | "dibatalkan";

export type PendingAction = {
  id: string;
  jenis: ActionJenis;
  target: string;
  parameter: Record<string, string | number>;
  parameterFinal?: Record<string, string | number>;
  alasan: string;
  bukti: Record<string, string | number>;
  preview: string;
  status: ActionStatus;
  createdAt: string;
  appliedAt?: string;
  catatan?: string;
};

export type ApprovalDecision = {
  id: string;
  actionId: string;
  decision: "setuju" | "ubah" | "tolak";
  parameterFinal?: Record<string, string | number>;
  catatan?: string;
  decidedAt: string;
};

export type AuditLogEntry = {
  id: string;
  actor: "agen" | "user" | "sistem";
  aksi: string;
  target: string;
  sebelum: Record<string, unknown> | null;
  sesudah: Record<string, unknown> | null;
  refActionId?: string;
  undoSnapshot?: {
    kind: "fee_rule" | "product_price" | "draft" | "records";
    target: string;
    previousValue: Record<string, unknown>;
  };
  undoneAt?: string;
  createdAt: string;
};

export type CanvasWidgetSpec = {
  id: string;
  section: CanvasSection;
  type: WidgetType;
  judul: string;
  sumber: string;
  opsi?: Record<string, string | number | boolean>;
};

export type KartuData = {
  nilai: number;
  label: string;
  satuan: "rupiah" | "persen" | "angka";
  subMetrics?: Array<{
    label: string;
    nilai: number;
    satuan: "rupiah" | "persen" | "angka";
  }>;
  status?: {
    label: string;
    tone: "positif" | "waspada" | "bahaya" | "netral";
  };
};

export type TabelKolom = {
  key: string;
  label: string;
  format: "text" | "rupiah" | "persen" | "angka" | "badge";
};

export type TabelData = {
  kolom: TabelKolom[];
  baris: Array<Record<string, string | number>>;
};

export type GrafikBatangData = {
  kategori: string[];
  seri: Array<{ nama: string; nilai: number[] }>;
  satuan: "rupiah" | "persen";
};

export type UsulanData = {
  items: PendingAction[];
};

export type ResolvedCanvasWidget =
  | (CanvasWidgetSpec & { type: "kartu"; data: KartuData })
  | (CanvasWidgetSpec & { type: "tabel"; data: TabelData })
  | (CanvasWidgetSpec & { type: "grafik_batang"; data: GrafikBatangData })
  | (CanvasWidgetSpec & { type: "usulan"; data: UsulanData });

export type AnalysisTemplateMeta = {
  id: AnalysisTemplateId;
  nama: string;
  deskripsi: string;
  fokus: string;
};

export type AnalysisTemplateDefinition = AnalysisTemplateMeta & {
  widgets: CanvasWidgetSpec[];
};

export type FileJenis = "penjualan" | "income";

export type ColumnProfile = {
  nama: string;
  tipe: "teks" | "angka" | "tanggal" | "kosong";
  kosongPersen: number;
  contohTersamar: string[];
};

export type AmbiguousColumnInfo = {
  field: string;
  kandidat: string[];
  alasan: string;
};

export type UploadedFileRecord = {
  id: string;
  jenis: FileJenis;
  nama: string;
  mime: string;
  ukuran: number;
  sha256: string;
  rowCount: number;
  headers: string[];
  kolomProfil: ColumnProfile[];
  sampleTersamar: Array<Record<string, string>>;
  rawRows: Array<Record<string, string>>;
  status: "terunggah" | "terpetakan";
  mapping?: Record<string, string>;
  duplikatDihapus?: number;
  konflikBaris?: number;
  uploadedAt: string;
  confirmedAt?: string;
};

export type UploadedFileSummary = Omit<UploadedFileRecord, "rawRows">;

export type CanvasSize = "penuh" | "setengah" | "sepertiga";

export type CanvasFrameRecord = {
  x?: number;
  y?: number;
  id: string;
  nama: string;
  deskripsi: string | null;
  urutan: number;
  createdAt: string;
  updatedAt: string;
};

export type CanvasComponentRecord = {
  id: string;
  canvasId: string;
  componentType: string;
  title: string;
  sourceKey: string | null;
  datasetId?: string | null;
  datasetVersion?: number | null;
  mapping?: Record<string, unknown>;
  provenance?: Record<string, unknown>;
  props: Record<string, unknown>;
  appearance?: Record<string, unknown>;
  inputValue: number | string | boolean | Record<string, unknown> | null;
  urutan: number;
  ukuran: CanvasSize;
  createdAt: string;
  updatedAt: string;
};

export type CanvasLinkRecord = {
  id: string;
  sourceComponentId: string;
  sourcePort: string;
  targetComponentId: string;
  targetPort: string;
  relationKind?: "value" | "record_field" | "dataset_feed";
  config?: Record<string, unknown>;
  createdAt: string;
};

export type CanvasFormInputRecord = {
  inputComponentId: string;
  position: number;
};

export type CanvasFormRecord = {
  id: string;
  canvasId: string;
  title: string;
  description: string | null;
  submitLabel: string;
  inputs: CanvasFormInputRecord[];
  createdAt: string;
  updatedAt: string;
};

export type WorkspaceData = {
  workspaceId: string;
  feeRule: FeeRule;
  products: Map<string, ProductMaster>;
  salesRows: SalesRow[];
  incomeRows: IncomeRow[];
  files: UploadedFileSummary[];
  datasets: {
    estimasi?: EstimasiDataset;
    rekonsiliasi?: RekonsiliasiDataset;
    strategiHarga?: StrategiHargaDataset;
    ringkasanEksekutif?: RingkasanEksekutifDataset;
  };
  canvases: CanvasFrameRecord[];
  canvasComponents: CanvasComponentRecord[];
  canvasLinks: CanvasLinkRecord[];
  canvasForms: CanvasFormRecord[];
  pendingActions: PendingAction[];
  approvalDecisions: Map<string, ApprovalDecision>;
  auditLogs: AuditLogEntry[];
  drafts: Array<{ id: string; target: string; isi: string; createdAt: string; archived?: boolean }>;
};
