# 02 — Backend Fallback, Pengaturan Admin, dan Verifikasi

Status: **rencana kerja** · 30 Des 2026  
Acuan: [README](./README.md) · [01 — Setup Groq & VPS](./01-SETUP-GROQ-DAN-VPS.md) · [03 — UI Mic & Waveform](./03-UI-MIC-WAVEFORM.md)

Semua path relatif terhadap root repo `Everything-can-be-done/` (aplikasi ada di `main/`).

## 1. Ringkasan perubahan file

| File | Aksi | Isi |
|---|---|---|
| `main/lib/voice/stt.ts` | **baru** | Adapter Groq + VPS, `transcribeWithFallback`, pemetaan error, logging metadata |
| `main/lib/voice/crypto.ts` | **baru** | Enkripsi/dekripsi AES-256-GCM untuk key di DB |
| `main/lib/db/schema/stt.ts` | **baru** | Tabel `stt_settings` (satu baris singleton) |
| `main/lib/db/schema/index.ts` | ubah | Ekspor tabel `sttSettings` |
| `main/drizzle/00XX_*.sql` | **baru** | Migrasi tabel `stt_settings` |
| `main/lib/db/services/stt-settings.ts` | **baru** | Baca/tulis setting (DB → env fallback), versi masked untuk UI, resolusi config server |
| `main/app/api/voice/transcribe/route.ts` | **baru** | Route POST transkripsi |
| `main/app/admin/stt/page.tsx` | **baru** | Halaman admin pengaturan STT |
| `main/app/admin/stt/actions.ts` | **baru** | Server action `saveSttSettingsAction`, `testSttConnectionAction` |
| `main/app/admin/stt/SttSettingsForm.tsx` | **baru** | Form paste key + tombol Simpan/Tes + status |
| `main/app/admin/layout.tsx` | ubah | Tambah link nav "Suara (STT)" |
| `main/.env.example` | ubah | Tambah `API_STT_GROQ`, `API_STT_VPS`, `API_STT_VPS_URL`, `STT_SETTINGS_SECRET`, model opsional |
| `main/lib/__tests__/stt.test.ts` | **baru** | Unit test fallback, validasi, pemetaan error, crypto |
| `main/lib/db/services/stt-settings.test.ts` | **baru** | Test resolusi DB → env dan masking |

**Tidak diubah:** alur agent (`lib/agent/*`), skema chat/thread, `components/system/ChatComposer.tsx` (kecuali pemasangan tombol mic — lihat [03](./03-UI-MIC-WAVEFORM.md)), `components/Welcome/WelcomeComposer.tsx`.

## 2. Resolusi konfigurasi (DB → env)

Satu fungsi server-only `resolveSttConfig()` mengembalikan konfigurasi efektif:

```ts
type SttProvider = "groq" | "vps";

type SttConfig = {
  order: SttProvider[];          // default ["groq", "vps"], dari STT_PROVIDER_ORDER
  groq: { apiKey: string | null; model: string };
  vps: { apiKey: string | null; url: string | null; model: string };
};
```

Aturan per field:

1. Baca baris `stt_settings` (id = 1). Bila ada dan field terisi → nilai DB (setelah dekripsi) **menang**.
2. Bila field DB kosong / baris tidak ada / `STT_SETTINGS_SECRET` tidak diset sehingga DB tidak bisa dibaca → pakai env (`API_STT_GROQ`, `API_STT_VPS`, `API_STT_VPS_URL`).
3. Provider dianggap **terkonfigurasi** hanya bila semua field wajib terisi:
   - Groq: `apiKey`.
   - VPS: `apiKey` dan `url` valid (`http:`/`https:`).
4. Model: `STT_GROQ_MODEL` default `whisper-large-v3-turbo`; `STT_VPS_MODEL` default `large-v3-turbo`.
5. `order` difilter: provider yang tidak terkonfigurasi dilewati. Bila hasilnya kosong → setiap request transkripsi langsung `503 STT_UNAVAILABLE`.

`STT_SETTINGS_SECRET` wajib dalam bentuk base64 32 byte (atau string ≥ 32 byte yang di-hash SHA-256 menjadi 32 byte). Bila tidak valid, service menolak menyimpan dari UI (`SETTINGS_SECRET_MISSING`) tetapi env tetap berfungsi.

## 3. Tabel `stt_settings` dan enkripsi

Skema minimal (satu baris, `id` selalu `1`):

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | integer PK, default 1, check `id = 1` | Singleton |
| `groq_api_key_enc` | text null | AES-256-GCM payload (lihat format di bawah) |
| `vps_api_key_enc` | text null | idem |
| `vps_url` | text null | URL publik VPS (bukan rahasia, boleh plaintext) |
| `updated_at` | timestamptz default now | |
| `updated_by` | uuid null → `profiles.id` | Audit siapa terakhir mengubah |

Aturan keamanan:

- **Format ciphertext** `v1:<iv-base64>:<authTag-base64>:<ciphertext-base64>` dengan AES-256-GCM, IV acak 12 byte per enkripsi. `v1` memudahkan migrasi format nanti.
- Enkripsi/dekripsi hanya di `lib/voice/crypto.ts` (server). Key turunan dari `STT_SETTINGS_SECRET`.
- Nilai `*_enc` dan hasil dekripsi **tidak pernah** dikirim ke client, tidak muncul di HTML, tidak ditulis ke log, dan tidak dikembalikan di pesan error.
- Tabel hanya diakses lewat service server (service role / SQL server). Tidak perlu RLS publik; tidak ada akses dari browser.
- Tidak ada key dalam audit log/teks bebas; bila perlu audit, cukup catat "groq key diperbarui" tanpa nilai.

## 4. Service `lib/db/services/stt-settings.ts`

| Fungsi | Kontrak |
|---|---|
| `getSttSettingsMasked()` | Untuk UI admin. Mengembalikan `{ groq: { configured: boolean; source: "db" \| "env" \| "none"; preview: string \| null }, vps: { configured, source, preview, url: string }, updatedAt, updatedBy }`. `preview` hanya 4 karakter terakhir (mis. `••••abcd`) atau `null`. Tidak pernah mengembalikan secret penuh. |
| `resolveSttConfig()` | Untuk runtime transkripsi. Mengembalikan `SttConfig` dengan secret penuh (hanya dipakai di server). |
| `saveSttSettings(input, adminId)` | Validasi: key tidak boleh string kosong saat dimaksudkan mengganti; maks panjang wajar (mis. 512); `vpsUrl` harus `http(s)` dan tanpa slash akhir. Field yang tidak dikirim (undefined) **tidak mengubah** nilai tersimpan; field yang dikirim string kosong eksplisit dengan flag `clear*` menghapus. Mengenkripsi lalu upsert singleton. |
| `recordSttTest(adminId, provider, ok)` | Opsional; cukup log terstruktur, tidak perlu tabel baru. |

## 5. Adapter fallback `lib/voice/stt.ts`

### 5.1 Bentuk API

```ts
export type TranscribeInput = {
  audio: Blob | File;
  filename: string;        // mis. "voice.webm" / "voice.mp4"
  mimeType: string;
  language?: string;       // opsional: "id" | "en"; default auto
  prompt?: string;         // glossary bisnis
};

export type TranscribeResult = {
  text: string;
  provider: "groq" | "vps";
  latencyMs: number;
};

export type SttFailureReason =
  | "not_configured"
  | "timeout"
  | "network"
  | "auth"
  | "rate_limited"
  | "server_error"
  | "invalid_response"
  | "invalid_audio";

export type TranscribeOutcome =
  | { ok: true; result: TranscribeResult }
  | { ok: false; reason: SttFailureReason }; // semua provider gagal

export async function transcribeWithFallback(input: TranscribeInput): Promise<TranscribeOutcome>;
```

Fungsi menerima `fetchImpl` opsional (dependency injection) agar unit test tidak memanggil jaringan nyata.

### 5.2 Daftar provider

- `groq`:
  - URL `${STT_GROQ_BASE_URL ?? "https://api.groq.com/openai/v1"}/audio/transcriptions`
  - Header `Authorization: Bearer <key>`
  - FormData: `file`, `model`, opsional `language`, `prompt`, `response_format=json`
  - Timeout default **25.000 ms**.
- `vps`:
  - URL `${url}/v1/audio/transcriptions` (normalisasi: buang slash akhir, jangan duplikasi `/v1` bila URL sudah berakhiran `/v1`).
  - Header `Authorization: Bearer <key>`
  - FormData sama.
  - Timeout default **60.000 ms** (cold start hibernate + load model).

### 5.3 Alur fallback

```text
config = resolveSttConfig()
candidates = config.order.filter(provider terkonfigurasi)
if candidates.length === 0 → return { ok:false, reason:"not_configured" }

lastReason = "not_configured"
for provider of candidates:
  try:
    res = await callProvider(provider, input, timeoutMs)
    if res.ok → log metadata {provider, latencyMs, ok:true} → return { ok:true, result }
    lastReason = res.reason
    log warn {provider, reason: res.reason}   // tanpa audio & tanpa secret
    if res.reason == "invalid_audio" → return { ok:false, reason:"invalid_audio" }  // jangan fallback
  catch:
    lastReason = "network" (atau "timeout" jika AbortError)

return { ok:false, reason:lastReason }
```

Klasifikasi respons provider:

| Respons | `reason` | Lanjut provider berikutnya? |
|---|---|---|
| 2xx + JSON `{ text: string }` | — | Sukses, berhenti. |
| 2xx + body tidak valid / tanpa `text` | `invalid_response` | Ya. |
| 400 / 413 | `invalid_audio` | **Tidak** — audio bermasalah, provider lain akan menolak hal sama. |
| 401 / 403 | `auth` | Ya. |
| 429 | `rate_limited` | Ya. |
| 5xx | `server_error` | Ya. |
| `AbortError` | `timeout` | Ya. |
| `TypeError` / gagal konek | `network` | Ya. |

Catatan: bila VPS mengembalikan 400 karena nama model tidak dikenal (message menyebut model), perlakukan sebagai `server_error` agar fallback tetap jalan; bila pesan menyebut audio, `invalid_audio`.

### 5.4 Prompt glossary & bahasa

- Default `language` tidak dikirim → auto-detect (ID/EN/campur).
- `prompt` default glossary singkat: `"omzet, laba kotor, laba bersih, margin, persediaan, pelanggan, invoice, revenue, spreadsheet, ROI, arus kas"`. Bisa di-override di input.

## 6. Route `app/api/voice/transcribe/route.ts`

Pola mengikuti `app/api/files/route.ts`. **Jangan** mengekspor `runtime`/`dynamic` (aturan `cacheComponents: true`).

Urutan handler `POST`:

1. `checkSameOrigin(request)` → tolak 403 bila lintas origin.
2. `requireUser()` → 401 bila belum login.
3. `resolveAccountContext(user)` → pastikan akun aktif; tolak 403 bila tidak aktif (pola yang sama dengan `/api/files`).
4. Cek diperbolehkan mengakses API (user aktif/limit); error pakai `apiErrorToResponse`.
5. Baca `formData()`:
   - `file` wajib ada, `Blob`/`File`, `size > 0`.
   - `size > 10 * 1024 * 1024` → 413 `AUDIO_TOO_LARGE`.
   - `type`/ekstensi harus salah satu: `audio/webm`, `audio/mp4`, `audio/ogg`, `audio/mpeg`, `audio/wav`, `audio/x-m4a` → selain itu 400 `INVALID_AUDIO`.
   - Opsional `language` (`id`/`en`, lainnya abaikan/400).
6. Panggil `transcribeWithFallback({ audio, filename, mimeType, language })`.
7. Petakan hasil:
   - `ok: true` → `200 { text, provider }` (jangan sertakan latency/internal error).
   - `reason: "not_configured"` → `503 { error: { code: "STT_UNAVAILABLE", message: STT_UNAVAILABLE_MESSAGE } }`.
   - `reason: "invalid_audio"` → `400 { error: { code: "INVALID_AUDIO", message: "Audio tidak dapat diproses..." } }`.
   - alasan lain → `503` dengan kode & pesan yang sama (`STT_UNAVAILABLE`).
8. Log terstruktur hanya metadata: provider dicoba, hasil, latensi, ukuran file. Tanpa isi audio/transkrip dan tanpa secret.

Konstanta pesan di satu tempat (dipakai route & test):

```ts
export const STT_UNAVAILABLE_MESSAGE =
  "Layanan suara sedang gangguan. Silakan coba lagi nanti atau ketik pesan Anda.";
```

## 7. Halaman admin `/admin/stt` (setup UI — admin tinggal paste key)

Tujuan: admin tidak perlu edit `.env` / redeploy untuk mengganti key. Tetap admin-only.

### 7.1 Guard & akses

- `app/admin/layout.tsx` sudah menjaga seluruh `/admin/*` dengan `getAdminContext()`; user biasa mendapat 404.
- `page.tsx` memanggil `getAdminContext()` untuk menampilkan email admin; server action (`saveSttSettingsAction`, `testSttConnectionAction`) **memeriksa ulang** `getAdminContext()` — jangan andalkan layout.
- Tambah link nav di `app/admin/layout.tsx`: **"Suara (STT)"** ke `/admin/stt`.

### 7.2 Isi halaman

Kartu status + form:

| Field | Tipe input | Perilaku |
|---|---|---|
| API key Groq (`API_STT_GROQ`) | `password` (masked), `autocomplete="off"` | Placeholder `••••••••` bila sudah tersimpan; mengetik nilai baru = ganti; kosong = tidak berubah. |
| API key VPS (`API_STT_VPS`) | `password` | idem. |
| URL VPS (`API_STT_VPS_URL`) | `url` | Tampil apa adanya bila ada; validasi `http(s)://`. |
| Status per provider | badge | "Tersimpan (DB)" / "Dari env" / "Belum diset". |

Tombol:

- **Simpan** — submit server action; sukses menampilkan "Pengaturan tersimpan."; error validasi tampil di dekat field.
- **Tes koneksi** — untuk Groq dan VPS (masing-masing tombol atau satu tombol yang mengetes keduanya). Server action memanggil provider dengan audio uji kecil (mis. hasilkan hening/WAV 0,5 dtk di server) atau endpoint health VPS untuk VPS, lalu mengembalikan status ok/gagal + pesan singkat. **Tidak** mengembalikan key; tidak memanggil dari browser langsung.
- **Hapus key** (opsional, dengan konfirmasi) — menghapus nilai DB sehingga jatuh kembali ke env.

Catatan:

- Nilai key yang sudah ada **tidak pernah** dirender ke HTML; field selalu kosong dengan placeholder bertopeng.
- `getAdminContext` gagal → 404 seperti halaman admin lain.
- Semua UI copy Bahasa Indonesia; error teknis internal tidak ditampilkan mentah.

### 7.3 Server action

`saveSttSettingsAction(prevState, formData)`:

1. Cek `getAdminContext()` → gagal: `{ ok:false, error:"Tidak diizinkan." }` (atau `notFound` bila tidak login).
2. Ambil field; abaikan field kosong (artinya tidak berubah). Validasi `vpsUrl` bila diisi.
3. Cek `STT_SETTINGS_SECRET` ada & valid → bila tidak: `{ ok:false, error:"STT_SETTINGS_SECRET belum diset di server. Hubungi developer." }`.
4. Panggil `saveSttSettings(...)`.
5. `revalidatePath("/admin/stt")` → return `{ ok:true, message:"Pengaturan tersimpan." }`.

## 8. Error map & perilaku "keduanya gagal"

| Kondisi | Route | UI |
|---|---|---|
| Groq sukses | 200 `{ text, provider:"groq" }` | Sisip teks ke input. |
| Groq gagal, VPS sukses | 200 `{ text, provider:"vps" }` | Sisip teks ke input (tanpa mengganggu user). |
| Dua-duanya gagal / belum dikonfigurasi | 503 `STT_UNAVAILABLE` + `STT_UNAVAILABLE_MESSAGE` | Matikan tombol mic + banner pesan gangguan (lihat [03](./03-UI-MIC-WAVEFORM.md)). |
| Audio tidak valid | 400 `INVALID_AUDIO` | Pesan "Audio tidak dapat diproses. Coba rekam ulang." — mic tetap aktif. |
| Audio > 10 MB | 413 `AUDIO_TOO_LARGE` | Pesan "Rekaman terlalu besar. Coba lebih singkat." |
| Belum login / sesi habis | 401 | Pesan "Sesi berakhir. Silakan masuk kembali." |
| Origin salah | 403 | Pesan umum "Permintaan tidak diizinkan." |

## 9. Unit test (`main/lib/__tests__/stt.test.ts`)

Pakai Vitest seperti test yang sudah ada; `fetchImpl` di-mock.

1. Groq sukses → `ok:true`, `provider:"groq"`, VPS tidak dipanggil.
2. Groq 429 → VPS dipanggil → sukses → `provider:"vps"`.
3. Groq 500 + VPS 500 → `ok:false`, `reason:"server_error"`.
4. Groq timeout (AbortError) → fallback VPS.
5. Groq 400 invalid audio → tidak fallback, `reason:"invalid_audio"`.
6. Groq 401 → fallback VPS; VPS 401 → `ok:false`, `reason:"auth"`.
7. Hanya satu provider terkonfigurasi → hanya provider itu yang dipanggil.
8. Tidak ada provider terkonfigurasi → `reason:"not_configured"` tanpa `fetch`.
9. Urutan `STT_PROVIDER_ORDER=vps,groq` dihormati.
10. Body 2xx bukan JSON / tanpa `text` → `invalid_response` → fallback.
11. Crypto: enkripsi→dekripsi kembali sama; ciphertext beda tiap kali (IV acak); secret salah → gagal dekripsi (tidak melempar data rusak).
12. Validasi route: > 10 MB → 413, tipe salah → 400, field `file` hilang → 400.
13. `resolveSttConfig`: DB menang atas env; field DB kosong jatuh ke env; `STT_SETTINGS_SECRET` tidak ada → env tetap dipakai.
14. `getSttSettingsMasked` tidak memuat substring key penuh.

## 10. Verifikasi manual

- [ ] `curl` ke `/api/voice/transcribe` dengan cookie sesi valid + file `sample.webm` → 200 `{ text, provider }`.
- [ ] Kosongkan `API_STT_GROQ` (atau isi key salah) → response tetap 200 dengan `provider:"vps"` bila VPS hidup.
- [ ] Matikan VPS / kosongkan `API_STT_VPS_URL` + key Groq salah → 503 `STT_UNAVAILABLE` dengan pesan gangguan.
- [ ] Klik **Tes koneksi** di `/admin/stt` untuk Groq dan VPS → status benar, key tidak bocor di Network tab (response hanya status/pesan).
- [ ] Simpan key lewat UI → cek DB `groq_api_key_enc` tidak berisi plaintext; reload halaman → field kosong bertopeng + badge "Tersimpan (DB)".
- [ ] Buka `/admin/stt` sebagai user biasa → 404.
- [ ] `npm run lint`, `npx tsc --noEmit`, `npx vitest run`, `npm run build` bersih.
