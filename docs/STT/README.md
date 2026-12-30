# Voice-to-Text (STT) Athena — Rencana Penerapan

Status: **rencana kerja** · 30 Des 2026  
Folder: `docs/STT/` (kanonik di `Everything-can-be-done/docs/STT/`, cermin di `docs/STT/`)  
Acuan kode: `main/` (Next.js 16 App Router, React 19, Drizzle/Postgres, Tailwind v4, `cacheComponents: true`)

## Maksud dokumen

Dokumen ini menjadi panduan setup dan implementasi fitur **suara jadi teks** di chat workspace Athena:

- User tetap bisa **mengetik biasa**.
- User juga bisa **menekan tombol mic → bicara → stop → teks transkrip masuk ke kolom input** (bisa diedit dulu, tidak auto-send).
- Mesin STT punya **dua jalur dengan fallback otomatis**:
  1. **Groq API** (`API_STT_GROQ`) — `whisper-large-v3-turbo`, gratis dengan kuota harian.
  2. **VPS boxd self-hosted Whisper** (`API_STT_VPS` + `API_STT_VPS_URL`) — model sama (`large-v3-turbo`), OpenAI-compatible.
- Jika **Groq gagal** (error jaringan, 5xx, 429, timeout, auth gagal) → langsung coba **VPS**.
- Jika **keduanya gagal** → mekanisme suara **dimatikan sementara** dan tampil pesan gangguan: *"Layanan suara sedang gangguan. Silakan coba lagi nanti atau ketik pesan Anda."*
- Admin bisa **menempel API key di UI pengaturan** (tanpa edit env / deploy ulang). Key disimpan terenkripsi di DB; env tetap dipakai sebagai fallback.

Dokumen ini **rencana**. Centang checklist di [03-UI-MIC-WAVEFORM.md](./03-UI-MIC-WAVEFORM.md) dan [02-BACKEND-FALLBACK-DAN-PENGATURAN.md](./02-BACKEND-FALLBACK-DAN-PENGATURAN.md) hanya setelah pekerjaan selesai dan lolos verifikasi.

## Peta dokumen

| File | Isi | Pembaca utama |
|---|---|---|
| [README.md](./README.md) | Tujuan, keputusan yang dikunci, env, arsitektur & alur fallback, kondisi kode saat ini, fase, DoD | Semua |
| [01-SETUP-GROQ-DAN-VPS.md](./01-SETUP-GROQ-DAN-VPS.md) | Ambil API key Groq + setup VM boxd, Docker Whisper, named proxy, token, auto-hibernate, biaya, benchmark, troubleshooting | Yang pegang akun Groq & boxd |
| [02-BACKEND-FALLBACK-DAN-PENGATURAN.md](./02-BACKEND-FALLBACK-DAN-PENGATURAN.md) | Adapter fallback `lib/voice/stt.ts`, route `/api/voice/transcribe`, skema & enkripsi setting, halaman admin `/admin/stt`, test | Developer, QA |
| [03-UI-MIC-WAVEFORM.md](./03-UI-MIC-WAVEFORM.md) | Tombol mic di kiri tombol kirim, waveform real-time, state stop/loading, insert transkrip ke input, showcase, QA | Developer UI, QA |

## Keputusan yang dikunci

1. **Urutan fallback: Groq dulu, lalu VPS.** Groq cepat (~1–2 dtk) dan tidak butuh cold start; VPS jadi cadangan saat kuota Groq habis atau Groq gangguan. Urutan ini bisa dibalik lewat konfigurasi tanpa ubah UI, tetapi default-nya Groq → VPS.
2. **Nama env sesuai permintaan:**
   - `API_STT_GROQ` — API key Groq.
   - `API_STT_VPS` — token/API key VPS Whisper.
   - `API_STT_VPS_URL` — base URL VPS (wajib agar `API_STT_VPS` bisa dipakai; mis. `https://stt.athena-stt.boxd.sh`).
   - `STT_SETTINGS_SECRET` — kunci enkripsi setting STT di DB (32 byte acak, server-only). Hanya dibutuhkan bila admin menyimpan key lewat UI.
   - Semua **server-only**, tanpa prefix `NEXT_PUBLIC_`.
3. **Setting dari UI admin menimpa env.** Bila admin menyimpan key Groq/VPS lewat `/admin/stt`, nilai di DB (terenkripsi) yang dipakai. Bila kolom kosong/tidak ada, pakai env. Tidak ada dua sumber yang digabung per-provider: DB → env.
4. **Admin cukup paste API key lalu klik Simpan.** URL VPS ikut diisi di form yang sama. Ada tombol **"Tes koneksi"** yang memanggil provider dari server tanpa membocorkan key ke browser.
5. **Secret tidak pernah dikirim ke client.** Field ditampilkan kosong/bertopeng dengan placeholder `••••••••` dan status "Tersimpan"; mengosongkan field tidak menghapus key kecuali admin menekan tombol hapus eksplisit.
6. **Kalau dua provider gagal → voice dimatikan + pesan gangguan.** Endpoint mengembalikan `503` dengan kode `STT_UNAVAILABLE`; UI menonaktifkan tombol mic dan menampilkan pesan. Mekanisme aktif kembali otomatis setelah jeda cooldown (60 dtk) atau reload halaman, dan langsung aktif lagi bila request berikutnya sukses.
7. **Perekaman push-to-talk, bukan streaming.** Klik mic = mulai rekam; klik lagi = stop → loading → transkripsi → teks masuk input. Maks 60 detik / ~10 MB per rekaman.
8. **Transkrip tidak auto-send.** Teks dimasukkan ke posisi kursor (atau ditambahkan di akhir dengan spasi pemisah), user tetap bisa mengoreksi sebelum kirim.
9. **Audio tidak disimpan.** Hanya diteruskan ke provider lalu dibuang. Log hanya metadata (provider, durasi, status, latensi) tanpa isi audio/transkrip.
10. **Tanpa dependency berat baru.** Cukup `fetch` multipart dari route handler; waveform memakai Web Audio API bawaan browser (`AudioContext` + `AnalyserNode`).

## Environment variable

| Variabel | Wajib | Contoh | Keterangan |
|---|---|---|---|
| `API_STT_GROQ` | Ya untuk jalur Groq | `gsk_xxxxxxxx` | API key Groq Console. Bila kosong, Groq dilewati. |
| `API_STT_VPS` | Ya untuk jalur VPS | token acak 32 byte | Bearer token yang sama dengan yang dipasang di server Whisper VPS. Bila kosong, VPS dilewati. |
| `API_STT_VPS_URL` | Ya untuk jalur VPS | `https://stt.athena-stt.boxd.sh` | Base URL tanpa slash akhir. Route memanggil `${URL}/v1/audio/transcriptions`. |
| `STT_SETTINGS_SECRET` | Ya bila memakai UI admin | hasil `openssl rand -base64 32` | Kunci AES-256-GCM untuk enkripsi key di DB. Bila tidak diset, UI admin menolak menyimpan dan hanya env yang dipakai. |
| `STT_GROQ_MODEL` | Opsional | `whisper-large-v3-turbo` | Default `whisper-large-v3-turbo`. |
| `STT_VPS_MODEL` | Opsional | `large-v3-turbo` | Default `large-v3-turbo` (harus cocok dengan model yang di-serve VPS). |
| `STT_PROVIDER_ORDER` | Opsional | `groq,vps` | Default `groq,vps`. Bisa dibalik untuk eksperimen tanpa ubah kode. |

Contoh `.env.local`:

```dotenv
# STT — server-only, jangan pakai NEXT_PUBLIC_
API_STT_GROQ=gsk_xxxxxxxxxxxxxxxx
API_STT_VPS=token-acak-panjang-dari-vps
API_STT_VPS_URL=https://stt.athena-stt.boxd.sh
STT_SETTINGS_SECRET=hasil-openssl-rand-base64-32
```

> Jangan commit nilai asli ke repo. `.env*` sudah di-gitignore; `.env.example` hanya berisi nama kosong.

## Arsitektur & alur

```text
Browser (ChatComposer / WelcomeComposer)
  Tombol mic (kiri tombol kirim, 32×32, sama persis ukurannya)
        │ klik saat idle → mulai rekam (MediaRecorder + waveform AnalyserNode)
        │ klik saat rekam → stop → state "memproses"
        ▼
POST /api/voice/transcribe  (multipart: audio)
  - checkSameOrigin + requireUser + resolveAccountContext (pola /api/files)
  - validasi tipe audio & ukuran (≤ 10 MB)
  - panggil lib/voice/stt.ts → transcribeWithFallback()
        │
        ├─ 1. Groq: POST https://api.groq.com/openai/v1/audio/transcriptions
        │       model=whisper-large-v3-turbo, Authorization: Bearer API_STT_GROQ
        │       timeout ~25 dtk
        │
        ├─ gagal (network/timeout/401/429/5xx/body invalid)?
        │       │
        │       └─ 2. VPS: POST ${API_STT_VPS_URL}/v1/audio/transcriptions
        │               model=large-v3-turbo, Authorization: Bearer API_STT_VPS
        │               timeout ~60 dtk (antisipasi cold start hibernate)
        │
        ├─ salah satu sukses → 200 { text, provider: "groq" | "vps" }
        │
        └─ keduanya gagal → 503 { error: { code: "STT_UNAVAILABLE", ... } }
        ▼
Browser
  sukses  → sisipkan teks ke textarea (posisi kursor / akhir + spasi), fokus ke textarea
  gagal   → matikan tombol mic + pesan "Layanan suara sedang gangguan..."
```

### Yang dihitung sukses/gagal per provider

| Kondisi | Perlakuan |
|---|---|
| HTTP 2xx dengan `text` berupa string | Sukses. |
| HTTP 2xx tapi body bukan JSON valid / tidak ada `text` | Gagal → lanjut provider berikutnya. |
| HTTP 400/413 (audio tidak valid/terlalu besar) | **Jangan fallback** ke provider lain kalau penyebabnya dari audio kita sendiri; kembalikan 400 ke UI. Pengecualian: 400 karena ketidakcocokan nama model di VPS → catat gagal, fallback. Tentukan lewat kode error/message. |
| HTTP 401/403 (key salah) | Gagal provider tersebut → lanjut provider berikutnya. |
| HTTP 429 (kuota/rate limit) | Gagal provider tersebut → lanjut provider berikutnya. |
| HTTP 5xx | Gagal → lanjut provider berikutnya. |
| Timeout / koneksi gagal | Gagal → lanjut provider berikutnya. |

### Kontrak respons route

| Status | Body | Kapan |
|---|---|---|
| 200 | `{ text: string, provider: "groq" \| "vps" }` | Salah satu provider sukses. |
| 400 | `{ error: { code: "INVALID_AUDIO", message } }` | File kosong, tipe tidak didukung, > 10 MB. |
| 401/403 | `{ error: { code: "UNAUTHORIZED" \| "FORBIDDEN" ... } }` | Pola error yang sudah ada (`lib/api-error.ts`). |
| 413 | `{ error: { code: "AUDIO_TOO_LARGE", message } }` | Melebihi batas ukuran. |
| 503 | `{ error: { code: "STT_UNAVAILABLE", message: "Layanan suara sedang gangguan..." } }` | Tidak ada provider yang terkonfigurasi, atau keduanya gagal. |

`message` di respons 503 memakai kalimat yang sama dengan yang ditampilkan UI, sehingga client tinggal menampilkan `error.message`.

## Kondisi kode saat ini (baseline 30 Des 2026)

### Sudah ada

- `main/components/system/ChatComposer.tsx`: textarea + footer; tombol kirim `h-8 w-8 rounded-lg` (`aria-label="Kirim pesan"`, baris ±100), tombol unggah di kiri.
- `main/components/Welcome/WelcomeComposer.tsx`: textarea + `.athena-composer-footer`; tombol kirim `.athena-composer-send` (32×32 di `app/workspace/welcome.css:58`), tombol lampiran 32×32 di kiri.
- Pola route handler terproteksi: `main/app/api/files/route.ts` (`checkSameOrigin`, `requireUser`, `resolveAccountContext`) dan `main/lib/api-error.ts` (`AppApiError`, `apiErrorToResponse`).
- Halaman admin `/admin` dengan guard `getAdminContext()` (`main/lib/auth/admin.ts`), nav di `main/app/admin/layout.tsx`, contoh server action di `main/app/admin/users/[userId]/actions.ts`.
- Skema DB Drizzle + migrasi di `main/lib/db/schema/*` dan `main/drizzle/migrations/*`; belum ada tabel setting aplikasi.
- Showcase `/showcase` (`main/app/showcase/page.tsx`, `main/components/showcase/*`) sebagai galeri komponen wajib.

### Belum ada

- `main/lib/voice/stt.ts` (adapter Groq + VPS + fallback).
- `main/app/api/voice/transcribe/route.ts`.
- Tabel `stt_settings` + service enkripsi + server action.
- Halaman admin `/admin/stt`.
- Komponen `VoiceInputButton` + hook `useVoiceRecorder` (MediaRecorder, waveform, state).
- Env STT di `.env.example`.
- Demo showcase state tombol suara dan unit test fallback.

## Fase pengerjaan

| Fase | Isi | Keluaran |
|---|---|---|
| **1. Setup akun** | Ambil key Groq; (opsional) siapkan VM boxd Whisper + named proxy + token | `API_STT_GROQ`, `API_STT_VPS`, `API_STT_VPS_URL`, `STT_SETTINGS_SECRET` terisi |
| **2. Backend** | `lib/voice/stt.ts`, route `/api/voice/transcribe`, tabel + enkripsi setting, halaman `/admin/stt` | Uji lewat `curl` dengan file audio pendek; fallback terbukti di unit test |
| **3. UI** | `VoiceInputButton` + `useVoiceRecorder`, pasang di `ChatComposer` dan `WelcomeComposer` | Mic di kiri tombol kirim, waveform, stop, loading, sisip teks |
| **4. Showcase & QA** | Demo semua state di `/showcase`, unit test, `npm run lint`, `npx tsc --noEmit`, `npm run build`, QA manual ID/EN/campur | Checklist tercentang |

## Definisi selesai (DoD)

- [ ] Admin bisa membuka `/admin/stt`, menempel `API_STT_GROQ`, `API_STT_VPS`, `API_STT_VPS_URL`, klik **Simpan**, lalu **Tes koneksi** menampilkan sukses untuk Groq dan/atau VPS.
- [ ] Key tersimpan terenkripsi (tidak pernah tampil di HTML/JSON client, tidak ada di log).
- [ ] Tanpa setting DB, variabel env `API_STT_GROQ`, `API_STT_VPS`, `API_STT_VPS_URL` tetap dipakai.
- [ ] Saat Groq gagal (disimulasikan: key salah / 429 / timeout), transkripsi tetap berhasil lewat VPS.
- [ ] Saat keduanya gagal, route mengembalikan 503 `STT_UNAVAILABLE`, tombol mic nonaktif, dan muncul pesan gangguan yang jelas.
- [ ] Tombol mic tampil tepat di kiri tombol kirim dengan ukuran sama (32×32) di `ChatComposer` dan `WelcomeComposer`.
- [ ] Saat merekam: ikon mic berubah jadi stop, waveform bergerak mengikuti suara user.
- [ ] Saat stop: tombol menampilkan loading, lalu teks transkrip masuk ke input di posisi kursor/akhir tanpa auto-send.
- [ ] Durasi maks 60 detik auto-stop; error izin mikrofon / browser tidak didukung / jaringan tampil dalam Bahasa Indonesia.
- [ ] Demo semua state ada di `/showcase` (idle, recording, transcribing, error, voice-disabled, reduced-motion) tanpa mikrofon/API nyata.
- [ ] Unit test fallback, validasi input, dan pemetaan error lulus; `lint`, `tsc --noEmit`, `build` bersih.
- [ ] Dokumen di `Everything-can-be-done/docs/STT/` dan `docs/STT/` identik.

## Catatan penting

- **HTTPS/localhost wajib** untuk `getUserMedia` (mikrofon). Di Vercel production sudah HTTPS; di lokal pakai `http://localhost:3000`.
- **Bahasa**: default auto-detect (Whisper mengenali ID/EN/campur kode). Glossary bisnis dikirim lewat field `prompt` (mis. `omzet, laba kotor, margin, persediaan, pelanggan, invoice, revenue, spreadsheet, ROI`) agar ejaan istilah konsisten.
- **Angka** tetap bisa salah dengar ("lima belas" vs "lima puluh"); user bisa edit sebelum kirim — alasan transkrip tidak auto-send.
- **Audio tidak disimpan** di DB/storage.
- **Kuota Groq bisa berubah**; cek dashboard Groq. Bila kuota habis, fallback VPS yang menangani. Bila dua-duanya tumbang, user tetap bisa mengetik biasa.
