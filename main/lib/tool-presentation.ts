// Safe to import from client components. Protocol names stay unchanged.
export const labels: Record<string, string> = {
  list_datasets: "Daftar data",
  profile_dataset: "Memeriksa kualitas data",
  sample_rows: "Pratinjau baris",
  distinct_values: "Daftar nilai unik",
  create_dataset: "Menyiapkan data",
  run_query: "Mengolah data",
  list_recipes: "Daftar rumus analisis",
  save_recipe: "Menyimpan rumus analisis",
  use_recipe: "Menjalankan rumus analisis",
  update_data_dictionary: "Memperbarui definisi kolom",
  copy_dataset_snapshot: "Menyalin data",
  list_canvases: "Daftar kanvas",
  create_canvas: "Membuat kanvas",
  delete_canvas: "Menghapus kanvas",
  create_widget: "Menambahkan komponen",
  update_widget: "Memperbarui komponen",
  move_widget: "Memindahkan komponen",
  delete_widget: "Menghapus komponen",
  link_canvases: "Menghubungkan komponen",
  unlink_canvases: "Melepas hubungan komponen",
  update_plan: "Memperbarui rencana",
  request_decision: "Meminta keputusan",
  build_scorecard: "Mengukur pencapaian target",
  analyze_variance: "Analisis varians",
  forecast_trend: "Proyeksi tren",
  inspect_canvas: "Memeriksa kanvas",
  configure_record_flow: "Mengatur formulir dan tabel",
  import_tabular_file: "Mengimpor tabel",
  analysis_data: "Analisis data",
  analisis_bisnis: "Analisis bisnis",
  baca_file: "Membaca berkas",
  petakan_kolom: "Memetakan kolom",
  buat_kanvas: "Membuat kanvas",
  muat_data_demo: "Memuat data contoh",
  simpan_hpp: "Menyimpan biaya pokok",
  hitung_estimasi_laba: "Menghitung estimasi laba",
  cocokkan_income: "Mencocokkan pendapatan",
  hitung_strategi_harga: "Menghitung strategi harga",
  ubah_widget: "Mengubah komponen",
  tanya_pengguna: "Meminta informasi",
  perbarui_rencana: "Memperbarui rencana",
  verifikasi_hasil: "Memeriksa hasil",
  usulkan_tindakan: "Mengusulkan tindakan",
  terapkan_perubahan: "Menerapkan perubahan",
};
export const safeFailure =
  "Proses belum berhasil. Silakan coba lagi atau hubungi administrator.";
const internal =
  /failed query|\bselect\b[\s\S]*?\bfrom\b|insert into|delete from|update \S+ set |postgres(?:ql)?[:/]|sqlstate|relation .*does not exist|\bat .+\.(?:ts|js):\d+|\b(?:ECONNRESET|ENOTFOUND|DATABASE_URL|DEEPSEEK_API_KEY)\b/i;
export function publicText(text: string) {
  return internal.test(text)
    ? safeFailure
    : text.replace(
        /\b[a-z]+(?:_[a-z0-9]+)+\b/gi,
        (key) => labels[key.toLowerCase()] ?? key,
      );
}
export function toolLabel(name: string) {
  return Object.hasOwn(labels, name) ? labels[name] : "Memproses permintaan";
}
