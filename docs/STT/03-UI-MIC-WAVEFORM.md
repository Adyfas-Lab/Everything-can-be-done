# 03 — UI Tombol Mic, Waveform, dan Insert Transkrip

Status: **rencana kerja** · 30 Des 2026  
Acuan: [README](./README.md) · [02 — Backend & Pengaturan](./02-BACKEND-FALLBACK-DAN-PENGATURAN.md)  
Kode terkait: `main/components/system/ChatComposer.tsx`, `main/components/Welcome/WelcomeComposer.tsx`, `main/app/workspace/welcome.css`, `main/app/showcase/*`

## 1. Tujuan UX

1. **Tombol mic tepat di kiri tombol kirim**, ukuran dan bentuk sama persis dengan tombol kirim.
2. **Klik mic → mulai merekam**: ikon mic berubah jadi **ikon stop**, muncul **waveform** yang bergerak mengikuti nada/keras-pelan suara user.
3. **Klik stop → loading**: tombol menampilkan spinner/loading, sistem mengirim rekaman ke `/api/voice/transcribe`, menunggu transkrip.
4. **Transkrip selesai → teks masuk ke kolom input** (posisi kursor / ditambahkan di akhir dengan spasi), fokus kembali ke textarea. **Tidak auto-send** — user bisa edit lalu kirim seperti biasa.
5. **Gangguan**: bila Groq dan VPS dua-duanya gagal → tombol mic dinonaktifkan dan tampil pesan: *"Layanan suara sedang gangguan. Silakan coba lagi nanti atau ketik pesan Anda."* User tetap bisa mengetik biasa.

## 2. Penempatan & ukuran

### 2.1 `ChatComposer` (`components/system/ChatComposer.tsx`)

- Sekarang: footer kiri berisi tombol unggah (opsional), kanan hanya tombol kirim `h-8 w-8 rounded-lg` (`aria-label="Kirim pesan"`).
- Baru: sisi kanan menjadi grup `flex items-center gap-1.5`: **`[mic] [kirim]`**.
- Tombol mic memakai kelas yang sama dengan tombol kirim: **`grid h-8 w-8 place-items-center rounded-lg`** (32×32); varian warna:
  - Idle: `border border-line bg-surface text-ink-secondary hover:bg-surface-hover hover:text-ink` (netral, tidak menyaingi tombol kirim).
  - Recording: `bg-danger text-white` (atau `border-danger bg-danger-soft text-danger`) agar jelas sedang merekam.
  - Transcribing: `border-line bg-surface text-ink-muted` + spinner, `disabled`.
  - Unavailable/disabled: `opacity-40 cursor-not-allowed`.
- Tombol kirim tidak berubah ukuran/posisi relatifnya; mic selalu di kirinya. Saat `disabled` (agent memproses), mic juga disabled.

### 2.2 `WelcomeComposer` (`components/Welcome/WelcomeComposer.tsx`)

- Sekarang: `.athena-composer-footer` berisi kiri (lampiran + hint) dan kanan `.athena-composer-send` (32×32, `app/workspace/welcome.css:58`).
- Baru: bungkus sisi kanan dalam `div className="flex flex-none items-center gap-2"`: **`[mic] [kirim]`**.
- Tombol mic memakai `h-8 w-8` (32×32, sama dengan `.athena-composer-send`), `rounded-md`, border/ikon sama dengan tombol lampiran di kirinya (`h-8 w-8 ... border-[#e5e8ed]`) supaya konsisten dengan baris footer welcome.
- Hint teks tetap; saat recording, hint diganti status "Merekam… 0:07 · klik stop untuk selesai" (atau waveform mengambil ruang hint di layar sempit).

## 3. Struktur komponen & hook

```text
components/voice/
  useVoiceRecorder.ts     # hook: izin, MediaRecorder, waveform data, upload, state
  VoiceMicButton.tsx      # tombol presentasional (idle/recording/transcribing/unavailable)
  VoiceWaveform.tsx       # bar waveform real-time (AnalyserNode → DOM style)
  voice-messages.ts       # pesan error Bahasa Indonesia + konstanta durasi/ukuran
```

Dipakai bersama oleh `ChatComposer` dan `WelcomeComposer` (jangan duplikasi logika perekaman).

### 3.1 Tipe & state hook

```ts
type VoiceStatus = "idle" | "recording" | "transcribing";

type UseVoiceRecorderOptions = {
  disabled?: boolean;                       // true saat agent memproses / input dikunci
  onTranscript: (text: string) => void;     // composer menyisipkan teks ke state prompt
};

type UseVoiceRecorderResult = {
  status: VoiceStatus;
  unavailable: boolean;       // true setelah kedua provider gagal (voice dimatikan sementara)
  message: string | null;     // pesan error/gangguan untuk banner inline (Bahasa Indonesia)
  elapsedMs: number;          // timer rekaman (untuk teks "Merekam… 0:12")
  analyser: AnalyserNode | null; // untuk VoiceWaveform (hanya saat recording)
  start: () => Promise<void>;
  stop: () => void;           // stop rekam → transkripsi
  cancel: () => void;         // opsional: Escape/klik kanan membatalkan tanpa kirim
  clearMessage: () => void;
};
```

### 3.2 State machine

```text
        start() sukses                    stop() / auto 60 dtk
idle ───────────────────▶ recording ──────────────────────────▶ transcribing
  ▲                          │                                     │
  │ cancel()/unmount/error   │ izin ditolak / mic tidak ada        │ 200 { text }
  └──────────────────────────┴─────────────────────────────────────┤
                                                                   ▼
                                                                 idle (onTranscript)

transcribing ── 400/413 ──▶ idle + message error (mic tetap aktif)
transcribing ── 503 STT_UNAVAILABLE / network ──▶ idle + unavailable=true + message gangguan
unavailable ── cooldown 60 dtk berlalu / page reload / tes berikutnya sukses ──▶ unavailable=false
```

- `stop()` dipanggil sekali (guard double-click).
- Auto-stop saat `elapsedMs >= 60_000`.
- Saat `transcribing`, tombol mic menampilkan spinner dan tidak bisa diklik; textarea tetap bisa diketik (jangan kunci composer) kecuali bila `disabled` dari agent.
- Cancel (opsional, nice to have): `Escape` saat recording atau tombol batal kecil di samping waveform membuang rekaman tanpa memanggil API.
- Saat komponen unmount / halaman pindah: stop semua track `MediaStream`, `mediaRecorder.stop()`, tutup `AudioContext`, `cancelAnimationFrame`.

## 4. Perekaman (MediaRecorder + Web Audio)

### 4.1 Memulai

1. Cek dukungan: `navigator.mediaDevices?.getUserMedia` dan `typeof MediaRecorder !== "undefined"`. Tidak didukung → `message = "Browser ini belum mendukung perekaman suara. Silakan ketik pesan Anda."`, tombol mic disabled.
2. `const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })`.
3. Pilih MIME:
   ```ts
   const CANDIDATES = [
     "audio/webm;codecs=opus",
     "audio/webm",
     "audio/mp4",   // Safari
     "audio/ogg;codecs=opus",
   ];
   const mimeType = CANDIDATES.find((t) => MediaRecorder.isTypeSupported(t));
   ```
   Ekstensi nama file mengikuti MIME: `webm` → `voice.webm`, `mp4` → `voice.m4a`, `ogg` → `voice.ogg`.
4. `new MediaRecorder(stream, { mimeType })`, kumpulkan `ondataavailable` chunks, `onstop` menggabungkan `new Blob(chunks, { type: mimeType })`.
5. Set timer mulai; `mediaRecorder.start(250)` (timeslice 250 ms agar chunk rutin).
6. Setup audio untuk waveform: `const ctx = new AudioContext(); const source = ctx.createMediaStreamSource(stream); const analyser = ctx.createAnalyser(); analyser.fftSize = 256; analyser.smoothingTimeConstant = 0.75; source.connect(analyser);`
   - `AudioContext` bisa `suspended` di sebagian browser; panggil `ctx.resume()` dalam handler klik user.
7. Jangan menyambungkan `source` ke `ctx.destination` (jangan memutar suara user ke speaker — menghindari feedback).

### 4.2 Menghentikan

1. Timer berhenti, `mediaRecorder.stop()`. `onstop` mengisi `Blob`.
2. Hentikan track: `stream.getTracks().forEach(t => t.stop())`; `ctx.close()`; batalkan rAF waveform.
3. Validasi ukuran: `blob.size === 0` → error "Rekaman kosong. Coba lagi."; `blob.size > 10 MB` → "Rekaman terlalu besar. Coba lebih singkat." (jarang terjadi di ≤ 60 dtk, tetap dicek).
4. `FormData` berisi `file` (nama + MIME benar) → `fetch("/api/voice/transcribe", { method: "POST", body: formData })`. Jangan set header `Content-Type` manual (biar browser menambah boundary).
5. Sebelum/selama fetch: `status = "transcribing"`. Timeout fetch sisi client `AbortSignal.timeout(75_000)` (lebih panjang dari timeout VPS 60 dtk).

### 4.3 Respons & sisip teks

- `res.ok` → `const { text } = await res.json()`; bila `text.trim()` kosong → `message = "Suara tidak terdengar. Coba bicara lebih dekat ke mikrofon."`, status idle.
- Sisip via `onTranscript(text.trim())` lalu fokus kembali ke textarea.
- `res.status === 503` (kode `STT_UNAVAILABLE`) → `unavailable = true`, simpan waktu cooldown di `sessionStorage` (mis. `athena_stt_cooldown_until`) agar tetap nonaktif saat pindah halaman dalam sesi; `message = "Layanan suara sedang gangguan. Silakan coba lagi nanti atau ketik pesan Anda."`; status idle.
- `400 INVALID_AUDIO` → `message = "Audio tidak dapat diproses. Coba rekam ulang."`; mic tetap aktif.
- `413 AUDIO_TOO_LARGE` → `message = "Rekaman terlalu besar. Coba lebih singkat."`
- `401` → `message = "Sesi berakhir. Silakan masuk kembali."`
- `fetch` gagal jaringan / timeout → perlakukan seperti gangguan: `unavailable = true` + pesan gangguan (server tidak terjangkau).
- Cooldown habis (60 dtk): `unavailable = false`, tombol mic aktif lagi; bila request berikutnya 503 lagi, cooldown diulang.

### 4.4 Pesan izin & error (Bahasa Indonesia, tetap)

| Penyebab | Pesan |
|---|---|
| `NotAllowedError` / `SecurityError` | "Izin mikrofon ditolak. Aktifkan izin mikrofon di browser lalu coba lagi." |
| `NotFoundError` / `DevicesNotFoundError` | "Mikrofon tidak ditemukan. Pastikan mikrofon terpasang lalu coba lagi." |
| `NotReadableError` | "Mikrofon sedang dipakai aplikasi lain." |
| Browser tidak mendukung | "Browser ini belum mendukung perekaman suara. Silakan ketik pesan Anda." |
| Konteks tidak aman (bukan HTTPS/localhost) | "Suara hanya bisa dipakai melalui HTTPS atau localhost." |
| Suara tidak terdengar / teks kosong | "Suara tidak terdengar. Coba bicara lebih dekat ke mikrofon." |
| Dua provider gagal / jaringan | "Layanan suara sedang gangguan. Silakan coba lagi nanti atau ketik pesan Anda." |

Pesan error ditampilkan sebagai banner inline di dalam composer (pakai `role="alert"`), tidak memakai `alert()`.

## 5. Waveform real-time

### 5.1 Perilaku

- Tampil **hanya saat `status === "recording"`** (bisa juga animasi halus saat transcribing, opsional).
- Bentuk: deretan **7–9 bar vertikal** (atau histogram tipis) di dalam area footer/atas composer, warna aksen (`text-accent` / `bg-accent-hover`), tinggi berubah mengikuti amplitudo suara user.
- Update ~60 fps lewat `requestAnimationFrame`; simpan tinggi bar langsung ke style elemen via ref (`bar.style.transform = "scaleY(...)"`) — **jangan** `setState` tiap frame.
- Rumus per bar: ambil `analyser.getByteFrequencyData(data)` (atau `getByteTimeDomainData` untuk RMS), bagi `frequencyBinCount` (128 untuk `fftSize=256`) menjadi N pita logaritmik; normalisasi 0..1; haluskan dengan `prev * 0.6 + next * 0.4`; tinggi minimum agar tetap terlihat saat hening (mis. 8–12%).
- Bar punya tinggi dasar `h-5`/`h-6` dan `will-change: transform`; `aria-hidden="true"` (bukan informasi penting untuk screen reader).
- **Hormati `prefers-reduced-motion: reduce`**: jangan animasi rAF penuh; tampilkan bar statis dengan indikator titik merah + teks "Merekam… 0:12" (timer teks tetap update 1 dtk sekali). Ini tetap memenuhi aturan aksesibilitas.
- Saat stop/error/unmount: `cancelAnimationFrame` dan reset tinggi bar ke baseline.
- Tata letak: di `ChatComposer`, waveform muncul di baris footer di sebelah kiri (menggantikan/menempel pada area tombol unggah) atau strip kecil di atas footer di dalam kotak composer; di `WelcomeComposer`, waveform menggantikan teks hint di kiri footer. Tidak boleh menggeser posisi tombol kirim/mic (tetap 32×32).

### 5.2 Komponen `VoiceWaveform`

```ts
type VoiceWaveformProps = {
  analyser: AnalyserNode | null; // null saat tidak merekam
  active: boolean;
  bars?: number;                 // default 9
  className?: string;
};
```

- Merender `div` berisi `bars` elemen `<span>` dengan ref array.
- `useEffect` memasang loop rAF saat `active && analyser`, membersihkan loop saat dependensi berubah/unmount.
- Saat `prefers-reduced-motion`, loop tidak dijalankan; komponen merender bar statis dengan tinggi seragam.

## 6. Sisip transkrip ke input

- `ChatComposer`: `onTranscript` memakai `setPrompt` + posisi kursor dari `textareaRef.current.selectionStart/selectionEnd`:
  ```ts
  function insertTranscript(text: string) {
    const el = textareaRef.current;
    const start = el?.selectionStart ?? prompt.length;
    const end = el?.selectionEnd ?? prompt.length;
    const before = prompt.slice(0, start);
    const after = prompt.slice(end);
    const prefix = before && !/\s$/.test(before) ? " " : "";
    const suffix = after && !/^\s/.test(after) ? " " : "";
    const next = before + prefix + text + suffix + after;
    setPrompt(next);
    const caret = (before + prefix + text).length;
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(caret, caret);
    });
  }
  ```
- `WelcomeComposer`: logika yang sama dengan state `prompt` dan `textareaRef` miliknya (bisa dijadikan helper murni `insertAtSelection(prev, start, end, text)` di `components/voice/voice-messages.ts` atau `lib/voice/insert-text.ts` + unit test).
- Hindari auto-send: jangan panggil `submit()` / `onSend()`.
- Setelah insert, auto-resize textarea yang sudah ada (`useEffect` pada `prompt`) otomatis menyesuaikan tinggi.
- Bila `prompt` kosong dan kursor di awal: hasil tepat `text` tanpa spasi ekstra.
- IME/komposisi: tidak relevan untuk insert programatik; tetap fokus ke textarea.

## 7. Aksesibilitas

- Tombol mic: `aria-label` dinamis:
  - idle: "Rekam pesan suara"
  - recording: "Hentikan rekaman"
  - transcribing: "Mengubah suara menjadi teks"
  - unavailable: "Layanan suara sedang gangguan"
- `aria-pressed={status === "recording"}`; `disabled` saat `transcribing`, `unavailable`, `disabled` dari parent, atau browser tidak mendukung.
- Status penting (merekam mulai, transkripsi selesai, error) diumumkan lewat `role="status"`/`role="alert"` `aria-live="polite"`/`"assertive"` pada banner pesan.
- Fokus keyboard: tombol bisa dijangkau Tab; `Enter`/`Space` mengaktifkan seperti tombol biasa; tombol tetap dalam urutan tab sebelum tombol kirim.
- Kontras ikon memenuhi rasio (jangan hanya andalkan warna; ikon berubah mic → stop → spinner).

## 8. Showcase (`/showcase`) — wajib

Sesuai `docs/UpdateComponets/05-SHOWCASE-KOMPONEN.md`, komponen visual baru harus tampil di `/showcase` pada perubahan yang sama, memakai fixture deterministik tanpa mikrofon/API nyata:

- **Idle**: tombol mic di samping tombol kirim (ukuran sama, sejajar), disabled saat composer disabled.
- **Recording**: ikon stop + waveform dengan tinggi bar bervariasi (data fixture, mis. array level tetap) + teks timer.
- **Transcribing**: spinner di tombol, composer masih bisa diketik.
- **Error izin mikrofon**: banner pesan izin ditolak.
- **Unavailable (dua provider gagal)**: tombol mic nonaktif + banner "Layanan suara sedang gangguan…".
- **Edge case**: durasi 60 dtk (auto-stop), teks transkrip disisipkan di tengah kalimat (menunjukkan spasi benar), `prefers-reduced-motion` (bar statis).
- **Varian tema**: minimal satu preset gelap/terang yang ada di showcase, plus fokus keyboard terlihat.

Komponen yang diimpor showcase adalah komponen produksi (`VoiceMicButton`, `VoiceWaveform`) dengan props state — bukan salinan demo.

## 9. QA manual

Checklist:

- [ ] `ChatComposer`: mic tepat di kiri tombol kirim, keduanya 32×32, sejajar vertikal, tidak menggeser layout.
- [ ] `WelcomeComposer`: hal yang sama; di mobile (≤640 px) hint bisa tersembunyi, waveform tetap tidak merusak layout.
- [ ] Klik mic → browser minta izin (pertama kali) → setelah diizinkan ikon berubah stop, waveform bergerak sesuai suara (bicara keras bar tinggi, diam bar rendah).
- [ ] Klik stop → spinner → teks muncul di input posisi kursor, fokus kembali ke textarea, pesan **tidak** terkirim otomatis.
- [ ] Rekam saat input sudah berisi teks → transkrip disisipkan dengan spasi yang benar.
- [ ] Rekam > 60 dtk → auto-stop dan transkripsi.
- [ ] Tolak izin mikrofon → pesan izin ditolak, tidak crash, mic bisa dicoba lagi.
- [ ] Simulasikan Groq gagal (key salah) → transkripsi tetap sukses lewat VPS.
- [ ] Simulasikan keduanya gagal → pesan gangguan tampil, tombol mic nonaktif; setelah cooldown 60 dtk/reload aktif lagi; mengetik biasa tetap bisa.
- [ ] `prefers-reduced-motion` aktif → waveform statis + timer teks.
- [ ] Safari (macOS/iOS) memakai `audio/mp4` berhasil; Chrome `audio/webm;codecs=opus` berhasil.
- [ ] Pindah halaman saat merekam → tidak ada error console, mikrofon dilepas (indikator tab berhenti).
- [ ] `npm run lint`, `npx tsc --noEmit`, `npm run build` bersih; unit test `insertAtSelection` lulus.
- [ ] Demo semua state muncul di `/showcase` tanpa meminta izin mikrofon.
