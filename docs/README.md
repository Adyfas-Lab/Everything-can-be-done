# Dokumen Produk & Teknis — Athena

**Athena** — AI yang membantu memahami data bisnis, menemukan masalah, dan menyiapkan keputusan yang tetap dikendalikan manusia.

Folder ini berisi dokumen hasil olahan diskusi ide (17 Des 2026) dan guidebook Tech League 2026:

| Dokumen | Isi | Untuk siapa |
|---|---|---|
| [PRD.md](./PRD.md) | Masalah, target pengguna, ruang lingkup MVP, kebutuhan fungsional, aturan HITL, metrik, timeline, risiko, deliverable, **identitas produk: Athena (§10.3)** | Semua anggota tim, bahan proposal bagian B–C & F |
| [MEKANISME-SISTEM.md](./MEKANISME-SISTEM.md) | **Cara kerja lengkap dari unggah sampai selesai**: 18 tahap, mekanisme tiap tahap, cara kerja agen AI & interrupt/resume, contoh angka utuh (estimasi → rekonsiliasi → usulan → approval → undo), self-check, kasus khusus | Semua anggota tim, bahan presentasi & tanya jawab teknis, acuan implementasi |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | Diagram sistem & alur, tech stack (**TypeScript end-to-end + LangGraph versi TS**; alternatif library TS di §4), desain agen LangGraph, daftar tool, protokol kanvas, data model, API/SSE, keamanan, deployment, testing | Tim teknis, bahan proposal bagian D–E & lampiran |
| [AGENT-TOOL-UI-CONTRACT.md](./AGENT-TOOL-UI-CONTRACT.md) | Kontrak lengkap agent → tool → dataset → canvas → renderer frontend, event SSE, widget registry, resolver, desain persistence Supabase, keamanan, dan urutan implementasi | Tim frontend, backend, AI agent, dan data processing |
| [MEKANISME-CONTEXT-TO-UI.md](./MEKANISME-CONTEXT-TO-UI.md) | Mekanisme task → context → agent planner → analysis tools → dataset → UI composition → frontend renderer → canvas, termasuk guard, SSE, approval, dan kondisi error | Semua anggota tim, bahan diskusi alur agent dan implementasi frontend |
| [MVP-COMPONENT-INVENTORY.md](./MVP-COMPONENT-INVENTORY.md) | Daftar komponen sistem, komponen AI/widget, template analisis, registry, hierarki canvas, responsive layout, prioritas P0/P1, dan Definition of Done | Tim frontend, AI agent, dan backend |
| [data_Athena/README.md](./data_Athena/README.md) | **Rencana & kontrak data layer 4B**: Postgres ternormalisasi 22 tabel di Supabase, Auth, Storage privat, `PostgresSaver`, kuota per akun, dashboard admin `/admin/users`, operasional Vercel/Supabase, pengujian & acceptance | Tim backend, data, dan operasional |
| [SETUP-AWAL.md](./SETUP-AWAL.md) | **Catatan faktual setup saat ini di `main/`**: daftar paket & versi terpasang, 14 tool LangGraph, 4 template analisis + widget UI, streaming SSE, upload CSV/XLSX, serta data layer 4B (Postgres 22 tabel, RLS, Storage privat, `PostgresSaver`, kuota WIB, `/admin/users`) | Semua anggota tim, referensi kondisi repo saat ini |
| [QA-TEST-PLAN.md](./QA-TEST-PLAN.md) | **Checklist resmi QA Testing**: exit criteria, automated gates (Gelombang 1), 36 test case (`QA-01` s/d `QA-36`) untuk Auth/RLS/`AccountDialog`, Upload, Agent/SSE/HITL, Canvas/Showcase, Connections/Forms, Voice STT, Admin/Quota/Undo, Infra/Concurrency, acuan angka §6, template bug report, dan sign-off | Tim QA, developer, dan reviewer sebelum rilis |
| [QA-TEST-RESULTS.md](./QA-TEST-RESULTS.md) | **Laporan hasil eksekusi QA (`testing-app` @ `c9407e3`)**: hasil Gelombang 1 (`tsc`, `lint`, `test`, `db:check`, `build`, RLS Supabase), 19 live HTTP smoke/security probes, matriks status `QA-01` s/d `QA-36`, daftar temuan `[BUG-01]`–`[BUG-03]`, dan sisa uji manual | Tim QA, developer, dan reviewer rilis |
| [QC-REPORT.md](./QC-REPORT.md) | **Laporan Quality Control (QC) (`testing-app` @ `c9407e3`)**: inspeksi keamanan/otorisasi (13 API route, admin server actions, secret/XSS scan, RLS `37/37`), integritas migrasi DB (`0` warning), review diff `c9407e3`, perbaikan `[QC-01]`–`[QC-06]`, verdict rilis **GO (automated)** | Tim QC, security reviewer, dan developer |
| [AUDIT-MENYELURUH.md](./AUDIT-MENYELURUH.md) | **Audit menyeluruh & remediasi (`testing-app`)**: konsolidasi 4 domain **55 temuan unik** (`0` P0 · `12` P1 · `18` P2 · `25` P3) + **status remediasi `50` Fixed · `5` Partial/Mitigated**, gate otomatis penuh (`tsc`/`lint`/`test` `196` pass/`db:check`/`build`), migrasi live `0014_audit_hardening.sql` (RLS `37/37`), live HTTP smoke/security headers, dan re-check `legacy-scan` (`0` IME) | Developer, security reviewer, tim UI/UX, dan tech lead |

## Ringkasan satu menit

**Athena** membantu penjual online tahu keuntungan sebenarnya dari file penjualan dan file income yang diunggah. Agen AI (LangGraph + DeepSeek) memecah tugas, memetakan kolom, bertanya bila HPP/kolom ambigu, menghitung laba lewat tool, mencocokkan dengan uang yang benar-benar cair, menyelidiki selisih dengan bukti, lalu mengusulkan tindakan yang baru dijalankan setelah penjual menekan **Setuju**. Semua angka dihitung tool (bukan AI), ada jejak audit dan undo.

- **Stack:** TypeScript di seluruh repo — Next.js/React · Node.js + Fastify · LangGraph versi TS (`@langchain/langgraph`) · DeepSeek API (`@langchain/openai`) · Zod · Drizzle + Postgres/Supabase + Storage + Auth · `decimal.js` · Recharts · Vercel + Railway/Render. Detail & alternatif library ada di `ARCHITECTURE.md` §4.
- **Layout:** chat agen di kiri, kanvas 3 bagian (Estimasi / Sudah Pasti / Perlu Ditindak) di kanan.
- **Kalimat kunci:** "AI yang bekerja, Anda yang memutuskan."

## Yang perlu dikonfirmasi sebelum coding (lihat PRD §10.2)

1. **Nama produk:** **Athena** (diputuskan 18 Des 2026) — cek ketersediaan merek (DJKI) dan daftarkan domain produk.
2. Nama kolom asli file penjualan & income kakak + marketplace (tanya kakak, jangan pakai data asli).
3. Bagian kode aplikasi lama yang dipakai ulang & deklarasinya di proposal.
4. Tanya narahubung soal batas penggunaan AI untuk menulis kode inti.
5. Pembagian peran final 4 anggota.
6. Tarif admin/komisi default untuk seed demo.
7. Pilihan library pendukung TS (Fastify vs Hono/NestJS, Drizzle vs Prisma, dll.) — stack inti sudah diputuskan: TypeScript end-to-end + LangGraph versi TS.
8. Akun deploy (Vercel, Railway/Render, Supabase) + API key DeepSeek.

## Langkah berikutnya

- Putuskan pertanyaan di atas → perbarui versi dokumen (0.3 → 1.0 saat final).
- Buat repo publik + `.env.example` + seed data sintetis.
- Mulai tulang punggung alur: upload → parse → mapping → HPP → `hitung_estimasi_laba` → 1 kartu & 1 tabel di kanvas (target 22 Des).
