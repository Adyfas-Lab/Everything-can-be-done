import { COMPONENT_CATALOG } from "@/lib/ai-ui/catalog";
import { labels } from "@/lib/tool-presentation";
import { AGENT_TOOLS, READ_ONLY_TOOLS } from "./tools";

const examples: Record<string, string> = {
  list_datasets: "Cari sumber penjualan → ID tabel",
  profile_dataset: "Cek kualitas sebelum analisis → profil kolom",
  sample_rows: "Periksa format tanggal → contoh, bukan total",
  distinct_values: "Pilih kategori filter → nilai unik",
  create_dataset:
    "Tarif dari pengguna atau skema baru tanpa tabel cocok → ID data",
  run_query: "Jumlah margin per produk → hasil turunan",
  list_recipes: "Cari definisi tersimpan → ID rumus",
  save_recipe: "Simpan perhitungan berulang → definisi",
  use_recipe: "Jalankan rumus tersimpan → hasil turunan",
  update_data_dictionary: "Betulkan unit rupiah → metadata",
  copy_dataset_snapshot: "Salin data lintas percakapan → salinan statis",
  list_canvases: "Cari halaman tujuan → ID kanvas",
  create_canvas: "Halaman khusus kas → ID kanvas",
  delete_canvas: "Hapus halaman disetujui → status",
  create_widget: "Grafik baru bila belum ada → ID komponen",
  update_widget: "Ganti judul atau binding → komponen yang sama",
  move_widget:
    "Urutkan atau pindahkan grup formulir ke kanvas lain → posisi baru",
  delete_widget: "Buang komponen yang diminta → status",
  link_canvases: "Tautkan nilai antarport → ID tautan",
  unlink_canvases: "Lepas tautan nilai → status",
  update_plan: "Pantau progres → daftar langkah",
  request_decision: "Minta biaya yang kurang → jawaban",
  build_scorecard: "Bandingkan KPI dengan target → status",
  analyze_variance: "Uraikan perubahan laba → kontribusi",
  forecast_trend: "Proyeksi periode berikut → estimasi dan rentang",
  inspect_canvas: "Cek tabel dan binding sebelum mengubah → struktur",
  configure_record_flow:
    "Hubungkan input ke tabel lama → form dan dampak analisis",
  import_tabular_file: "Pratinjau CSV atau XLSX → skema atau ID dataset",
};
const approval: Record<string, string> = {
  configure_record_flow: "decision if nonempty",
  delete_canvas: "approval",
  save_recipe: "approval on overwrite",
  request_decision: "pause",
  delete_widget: "confirm deletion",
};
export const toolKnowledge = AGENT_TOOLS.map(
  ({ name, description, schema }) => ({
    name,
    label: labels[name],
    description,
    example: examples[name],
    category: READ_ONLY_TOOLS.has(name) ? "read" : (approval[name] ?? "write"),
    args: Object.keys((schema as { shape?: object }).shape ?? {}),
  }),
);
export const widgetKnowledge = Object.values(COMPONENT_CATALOG).map((m) => ({
  ...m,
  example: m.goodFor[0],
  binding: m.expectedShape,
  props: Object.entries(m.configProps ?? {}).map(
    ([k, v]) =>
      k +
      (v.required ? "!" : "?") +
      v.type +
      (v.allowedValues?.length ? "(" + v.allowedValues.join("/") + ")" : ""),
  ),
}));
export function capabilityPrompt() {
  return [
    "Registry internal. Jangan sebut kode, ID atau nama fungsi kepada pengguna. Gunakan istilah Indonesia. Detail argumen dan batas mengikuti skema.",
    ...toolKnowledge.map((t) =>
      [t.name, t.label, t.category, t.args.join(","), t.example].join(" | "),
    ),
    "Komponen: bentuk data, contoh, hindari, props (! wajib), ukuran desktop. Gunakan mapping kolom yang benar.",
    "KPI mapping: label, value, target, variance, achievement_pct, status. Variance bridge: label, kind, delta, start, end. Map keys to actual dataset column names. Aggregate before binding a single metric. Action proposals require pending actions. Do not expose internal formulas or identifiers.",
    ...widgetKnowledge.map((w) =>
      [
        w.type,
        w.binding,
        w.resolvedDataShape,
        w.sourceRequired ? "source required" : "",
        w.goodFor.join(","),
        "hindari " + w.avoidWhen.join(","),
        w.props.join(","),
        JSON.stringify(w.defaultLayout.desktop),
        w.requiresApproval ? "approval" : "",
      ].join(" | "),
    ),
  ].join("\n");
}
