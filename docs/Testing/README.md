# Testing Athena — Paket Pengujian 4 Tim

Paket ini dipakai untuk menguji **Athena** (AI Business Analysis Workspace) dari berbagai jenis bisnis dan seluruh kemampuan utamanya. Semua file data dummy ada di folder [`data/`](./data/README.md) dan sudah dicerminkan ke `docs/Testing/` di root repo.

> **Status fitur:** dokumen mengikuti kode di `main/` per 31 Desember 2026. Bila sebuah fitur belum/tidak berjalan saat pengujian, tandai **BLOCKED** dan catat alasannya di laporan — jangan mengarang hasil.

---

## 1. Pembagian 4 Tim

Setiap tim mendapat **3 file bisnis + 1 file lintas fitur**. Satu tim sebaiknya terdiri dari 1–3 orang (satu operator, satu pencatat bukti).

| Tim | File bisnis | File lintas fitur |
|---|---|---|
| **Tim 1** | [Testing-01 Penjualan Online / Marketplace](./Testing-01-Penjualan-Online-Marketplace.md) · [Testing-02 Traffic & Digital Marketing](./Testing-02-Traffic-dan-Digital-Marketing.md) · [Testing-09 Properti & Sewa](./Testing-09-Properti-Sewa.md) | [Testing-13 Import & Kualitas Data](./Testing-13-Import-dan-Kualitas-Data.md) |
| **Tim 2** | [Testing-03 F&B / Kafe / Restoran](./Testing-03-FnB-Kafe-Restoran.md) · [Testing-04 Retail / Toko / Minimarket](./Testing-04-Retail-Toko-Minimarket.md) · [Testing-10 Pertanian & Agribisnis](./Testing-10-Pertanian-Agribisnis.md) | [Testing-14 Kanvas, Widget & Binding](./Testing-14-Kanvas-Widget-dan-Binding.md) |
| **Tim 3** | [Testing-05 Jasa / Agensi / Konsultan](./Testing-05-Jasa-Agensi-Konsultan.md) · [Testing-06 Logistik & Pengiriman](./Testing-06-Logistik-Pengiriman.md) · [Testing-11 Manufaktur & Kerajinan](./Testing-11-Manufaktur-Kerajinan.md) | [Testing-15 Form, Record Flow, HITL & Audit](./Testing-15-Form-Record-Flow-HITL-Audit.md) |
| **Tim 4** | [Testing-07 Pendidikan & Kursus](./Testing-07-Pendidikan-Kursus.md) · [Testing-08 Kesehatan, Klinik & Apotek](./Testing-08-Kesehatan-Klinik-Apotek.md) · [Testing-12 Event & Tiket](./Testing-12-Event-Tiket.md) | [Testing-16 Auth, Role, Admin, Kuota, Keamanan, Mobile & STT](./Testing-16-Auth-Role-Admin-Kuota-Keamanan-Mobile-STT.md) |

Wajib dibaca semua tim sebelum mulai: **[00-Panduan Pengujian & Laporan](./00-PANDUAN-PENGUJIAN-DAN-LAPORAN.md)**.

---

## 2. Isi Folder

```text
docs/Testing/
├─ README.md                                  ← file ini
├─ 00-PANDUAN-PENGUJIAN-DAN-LAPORAN.md        ← cara uji, status, severity, format bukti
├─ Testing-01 ... Testing-12                  ← 12 skenario bisnis
├─ Testing-13 ... Testing-16                  ← 4 skenario lintas fitur
└─ data/
   ├─ README.md                               ← indeks data, kolom, angka kunci
   ├─ T01-penjualan-online/ ... T12-event-tiket/
   └─ edge-cases/                             ← file negatif & batas (duplikat, PII, >5MB, dll.)
```

---

## 3. Alur Singkat Pengujian

1. **Siapkan akun uji** — user biasa (untuk tim) + satu akun admin (untuk Tim 4 dan pengaturan STT). Jangan pakai data pelanggan asli.
2. **Login** di `/auth/login` (atau daftar di `/auth/register`).
3. Di `/workspace`, buka composer, lalu:
   - **Unggah file** lewat tombol **Unggah CSV/XLSX** di composer atau panel **Unggah & data file**.
   - Ketik prompt yang meminta analisis/profil/kanvas.
4. **Periksa hasil** di chat, jejak tool, dan kanvas. Cocokkan angka dengan bagian **Angka Kunci** di file testing.
5. **Uji aksi interaktif**: form input, ubah widget, keputusan **Setujui/Tolak**, undo, refresh halaman.
6. **Catat bukti** (screenshot/video, thread URL, email akun, waktu WIB, output Athena vs angka acuan) lalu isi status.

---

## 4. Aturan Angka Acuan

- Semua file dummy adalah **data sintetis deterministik** — bukan data asli, tidak ada PII nyata.
- Angka acuan dihitung dari file di `data/` dengan aturan yang ditulis di tiap file testing (mis. hanya transaksi `selesai`, diskon sebagai pecahan 0–1, pendapatan = `qty × harga × (1 − diskon)`).
- Pembulatan: rupiah ke satuan penuh; persen 2 desimal; rasio 2 desimal. Selisih pembulatan kecil (≤ 1 rupiah / 0,01%) masih **LULUS**.
- Jika Athena memberi angka berbeda, **jangan langsung anggap Athena salah** — cek dulu apakah prompt mengubah filter/definisi. Kalau definisi sudah sama dan angka tetap beda, itu **BUG (Kritis/Tinggi)**.
- Tanggal acuan "hari ini" untuk data kedaluwarsa/stok: **31 Desember 2026**.

---

## 5. Ringkasan Cakupan yang Diuji

| Kemampuan Athena | Dibahas di |
|---|---|
| Import CSV/XLSX, batas 5 MB & 5.000 baris, dedup SHA-256, masking PII, format angka Indonesia, deteksi harga ambigu | Testing-13 + semua file bisnis |
| Query/filter/agregasi, rumus turunan, target vs aktual, variance, forecast tren | Testing-01 s/d 12 |
| 13 tipe widget: `metric_card`, `table`, `bar_chart`, `line_chart`, `comparison`, `finding_list`, `insight`, `action_proposal`, `source_detail`, `input_field`, `kpi_scorecard`, `pivot_table`, `variance_bridge` | Testing-14 + bisnis |
| Kanvas multi-frame, tambah/ubah/pindah/hapus widget, binding kolom, link antar komponen, undo | Testing-14 |
| Form input, record flow, approval HITL (Setujui/Tolak), simpan resep, audit & undo | Testing-15 |
| Auth, isolasi workspace, admin user & limit, kuota WIB, Keamanan, mobile, STT (Groq → VPS → pesan gangguan) | Testing-16 |
| Kualitas jawaban: bahasa Indonesia, angka dari data, tidak mengarang, guard topik non-bisnis | Semua file (skenario terakhir tiap file) |

---

## 6. Sumber Acuan Kode & Dokumen

- Kemampuan agen & tool: `main/lib/agent/tools.ts`, `main/lib/agent/tools/*.ts`, `main/lib/agent/knowledge.ts`
- Katalog widget: `main/lib/ai-ui/catalog.ts`, `main/lib/agent/tools/shared.ts`
- Import/validasi file: `main/lib/analysis/files.ts`, `main/lib/db/services/files.ts`
- STT: `main/lib/voice/stt.ts`, `main/app/api/voice/transcribe/route.ts`, `/admin/stt`
- Panduan QA teknis (unit/contract): [../use-tool/TESTING-QA.md](../use-tool/TESTING-QA.md), [../use-tool/SECURITY.md](../use-tool/SECURITY.md), [../use-tool/QUOTA-LIMITS.md](../use-tool/QUOTA-LIMITS.md)
