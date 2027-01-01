# Audit Menyeluruh Read-Only — Athena (`main/`)

Laporan konsolidasi hasil audit menyeluruh bersifat *read-only* terhadap kode sumber aplikasi Athena di `c:\Users\akbar\Documents\Everything-can-be-done\main` (branch `testing-app`). Seluruh temuan telah melalui verifikasi silang, deduplikasi, rekalibrasi *severity*, dan penyaringan *false positive*.

## Metadata Audit

| Field | Nilai |
|---|---|
| Proyek / Scope | `main/` (read-only; tidak ada file di `main/` yang dimodifikasi) |
| Branch / Commit | `testing-app` @ `9758a60` |
| Tanggal Audit | `2027-01-02` (WIB) |
| Kerahasiaan | `main/.env.local` dan seluruh kredensial/secret tidak dibaca maupun diekspos |
| Pengecualian | Temuan `[QC-01]` s/d `[QC-06]` sudah diperbaiki pada working tree (lihat [QC-REPORT.md](./QC-REPORT.md)) dan dikecualikan dari daftar ini |
| Status Dokumen | Remediated & Verified (`50` Fixed · `5` Partial / Mitigated; `0` Open Blocker) |

---

## Ringkasan Eksekutif

Audit ini tidak menemukan celah **P0 (Blocker)** seperti RCE tanpa autentikasi, SQL injection (`sql.raw`/`sql.unsafe`), secret hardcoded, *sink* XSS (`dangerouslySetInnerHTML`/`eval`/`new Function`), maupun bug kehilangan data aktif.

Sebanyak **55 temuan unik terverifikasi** diidentifikasi di empat domain (Keamanan & Reliabilitas API, Arsitektur & Performa DB, UI/Aksesibilitas/Siklus Hidup Klien, dan Modern Web Guidance). Prioritas penanganan tertinggi berada pada isolasi lintas-tenant `canvas_form_submissions`, SSRF URL VPS STT, risiko *self-deadlock* pool koneksi pada `POST /api/agent/stream`, N+1 loop saat pemetaan CSV penjualan, kebocoran stream SSE, *security headers*/CSP, serta hambatan aksesibilitas utama (fokus keyboard, kontras WCAG AA, IME *Enter submit*, label programatik, dialog, dan *touch target*).

| Severity | Jumlah Temuan | Ringkasan Cakupan Utama |
|---|---|---|
| **P0 (Blocker)** | **0** | Tidak ada temuan terkonfirmasi |
| **P1 (Critical)** | **12** | IDOR & *idempotency poisoning* form, SSRF VPS STT, *self-deadlock* pool DB, N+1 CSV mapping, SSE tidak di-abort, missing security headers/CSP, fokus keyboard, kontras WCAG AA, IME Enter, label/ARIA, dialog, touch target & clipping 390px |
| **P2 (Major)** | **18** | Batas body/timeout/rate limit/dekompresi API, bypass approval `save_recipe`, batas *prompt-injection*, TLS checkpointer, drift Drizzle, pool dual-driver, query tanpa batas & missing index, bundle eager, celah test, semantik tabel, menu/accordion/tablist, shortcut global, motion/scrollbar/gambar |
| **P3 (Minor)** | **25** | Hardening keamanan/reliabilitas API (11), kebersihan arsitektur/tipe data/performa minor (4), dan kebersihan UI/CSS/DOM (10) |
| **Total Unik** | **55** | Setelah deduplikasi lintas 4 auditor dan penghapusan 10 *false positive* |

---

## Metodologi

Audit dilaksanakan secara paralel oleh 4 auditor spesialis dengan mode *read-only*, kemudian seluruh klaim diverifikasi silang oleh 1 agen verifier:

1. **Keamanan & Reliabilitas API (`sec-api`)**: inspeksi rute API (`app/api/**`), server actions admin, layanan database (`lib/db/services/**`), pipeline upload/parsing file, konfigurasi TLS/header, dan batas *prompt-injection* agen.
2. **Arsitektur, Performa, Efisiensi DB & Cakupan Tes (`arch-perf`)**: analisis koneksi pool dual-driver (`postgres.js` + `pg.Pool`), query N+1 dan query tanpa batas, indeks FK/array, drift skema Drizzle terhadap migrasi SQL, ukuran bundle klien, serta audit test suite.
3. **UI, Aksesibilitas, Responsivitas, Hidrasi & Siklus Hidup Klien (`ui-a11y`)**: peninjauan `app/**` dan `components/**` untuk kebocoran stream/listener/timer, fokus & semantik dialog, kontras warna, label ARIA, target sentuh mobile, shortcut global, serta keamanan hidrasi Next.js 16 (`cacheComponents`).
4. **Modern Web Guidance (`web-modern`)**: pemindaian otomatis `npx.cmd -y modern-web-guidance@latest legacy-scan main --json` dikombinasikan dengan audit manual terhadap panduan (`ime-safe-enter-submit`, `js`, `light-dismiss-a-dialog`, `sortable-table`, `responsive-table`, `customize-scrollbar-color-and-thickness`, `accordion`, `color`, `motion`, `forms`, `accessibility`, `performance`).
5. **Verifikasi Silang (`verifier`)**: pengecekan ulang path, nomor baris, rasio kontras, hitungan pola kode, penghapusan duplikasi, rekalibrasi *severity* berdasarkan rubrik, dan penyaringan *false positive*.

> [!NOTE]
> **Cakupan `legacy-scan`**: Perintah `legacy-scan` memindai **295 file** pada **38 guide / 52 rule deterministik** (**~20% dari katalog Modern Web Guidance**). Dari 14 hasil pemindaian: **4 terkonfirmasi** (bug IME `Enter` submit) dan **10 ditolak** sebagai *false positive* (`js/copying-array-methods` karena `tsconfig.json` menargetkan `ES2017`). Seluruh temuan UI/modern-web lainnya diperoleh dari audit manual terhadap guide yang relevan.

---

## Temuan Terverifikasi

### P0 — Blocker (0 temuan)

Tidak ada temuan P0 yang terkonfirmasi. Pemeriksaan kode produksi tidak menemukan kerentanan RCE tanpa autentikasi, SQL injection via `sql.raw`/`sql.unsafe`, secret hardcoded, *sink* XSS (`dangerouslySetInnerHTML`/`eval`/`new Function`), maupun bug kehilangan data/crash aktif.

---

### P1 — Critical (12 temuan)

#### `AUD-01` — Cross-tenant IDOR, *idempotency poisoning*, & `payloadHash` tidak terverifikasi pada `canvas_form_submissions`
- **Domain / Sumber**: Keamanan & DB (`sec-api`)
- **Lokasi**: `lib/db/services/forms.ts:639-672`, `lib/db/services/forms.ts:997-1013,1063-1070`, `lib/db/schema/datasets.ts:392-423`
- **Bukti**: Baik `submitFormService` maupun `importRecordsService` mencari baris `canvasFormSubmissions` berdasarkan `(formId, idempotencyKey)` tanpa filter `workspaceId`. `submitFormService` baru memeriksa `canvasForms.workspaceId` *setelah* mengembalikan `existingSub.result`; `importRecordsService` sama sekali tidak memverifikasi kepemilikan `formId` sebelum membaca atau menyisipkan data. Nilai `payloadHash` disimpan tetapi tidak pernah dibandingkan saat *replay*. Foreign key di skema hanya satu kolom (`form_id -> canvas_forms.id`) dan constraint unik tidak menyertakan `workspace_id`.
- **Dampak**: Pihak yang mengetahui `formId` dan `idempotencyKey` milik tenant lain dapat membaca JSON `result` korban; commit `import_records` juga berpotensi meracuni kunci `(formId, idempotencyKey)` lintas tenant.
- **Rekomendasi**: Verifikasi kepemilikan `canvasForms` *sebelum* lookup idempotensi pada kedua service, tambahkan filter `eq(canvasFormSubmissions.workspaceId, params.workspaceId)`, kembalikan `409` jika `payloadHash` berbeda saat *replay*, dan tambahkan composite FK `(workspace_id, form_id)` serta constraint unik yang menyertakan `workspace_id`.

#### `AUD-02` — SSRF, transmisi Bearer token plaintext, & *redirect following* pada STT VPS URL
- **Domain / Sumber**: Keamanan API & Voice (`sec-api`)
- **Lokasi**: `lib/db/services/stt-settings.ts:71-83`, `lib/voice/stt.ts:119-128`, `app/admin/stt/actions.ts:111-147`
- **Bukti**: `normalizeVpsUrl` hanya memeriksa skema `http:`/`https:` tanpa memblokir loopback, rentang privat RFC1918, link-local/cloud metadata (`169.254.169.254`), atau perlindungan DNS rebinding. `callProvider` menggunakan perilaku *fetch* default yang mengikuti redirect dan mengirim header `Authorization: Bearer ${apiKey}` meski URL memakai `http://` tanpa enkripsi. Dapat dipicu oleh admin lewat `testSttConnectionAction` (tanpa rate limit) maupun pengguna melalui `POST /api/voice/transcribe`.
- **Dampak**: Risiko SSRF ke layanan internal/metadata cloud, kebocoran API key STT via plaintext HTTP atau redirect ke host pihak ketiga, dan penyalahgunaan endpoint uji koneksi.
- **Rekomendasi**: Wajibkan `https:` di environment produksi, lakukan resolusi DNS dan blokir IP privat/loopback/link-local/metadata (dengan allowlist eksplisit via env bila diperlukan), setel `redirect: "error"` pada `fetch`, dan terapkan rate limit pada `testSttConnectionAction`.

#### `AUD-03` — Risiko *self-deadlock* pool koneksi dalam transaksi setup `POST /api/agent/stream`
- **Domain / Sumber**: Performa & DB (`arch-perf`)
- **Lokasi**: `app/api/agent/stream/route.ts:365-383`, `lib/quota/index.ts:109,127`, `lib/db/repositories/limits.ts:71`, `lib/db/repositories/usage.ts:144`, `lib/db/client.ts:21`
- **Bukti**: `db.transaction(async (tx) => ...)` menahan 1 dari `max: 4` slot pool koneksi (`lib/db/client.ts:21`), lalu memanggil `preFlightCheckAndIncrementRun` dengan hanya meng-override `incrementRun` menggunakan `tx`. Di dalamnya, `manager.getLimits` dan `manager.getUsageSummary` tetap memanggil `getDb()`, sehingga mencoba mengambil koneksi pool kedua saat `tx` masih ditahan.
- **Dampak**: Empat permintaan startup stream konkuren dapat menghabiskan seluruh 4 slot pool sekaligus dan macet hingga `queue_timeout: 20` / `SETUP_TIMEOUT_MS`.
- **Rekomendasi**: Tambahkan parameter opsional `db: DbOrTx = getDb()` pada `getLimits` dan `getUsageSummary` lalu teruskan `tx` dari `stream/route.ts` (atau jalankan query baca sebelum membuka transaksi `tx`).

#### `AUD-04` — Loop N+1 database di dalam transaksi tulis saat pemetaan CSV penjualan
- **Domain / Sumber**: Performa & DB (`arch-perf`)
- **Lokasi**: `lib/db/repositories/products.ts:30-56`, `lib/db/services/files.ts:332`, `lib/db/schema/files.ts:71`
- **Bukti**: `upsertProductsFromSalesRows` melakukan iterasi per baris penjualan dengan `findProductByName` (`SELECT`) dilanjutkan `INSERT`/`UPDATE` satu per satu. Batas `files_row_count_check` mengizinkan hingga 5.000 baris; dengan `max_pipeline: 1` dan `statement_timeout: 20000` / `query_timeout: 30` (`lib/db/client.ts:22,27-28`), pemetaan file besar dapat memicu hingga 10.000 *round-trip* serial.
- **Dampak**: Upload CSV berukuran besar rentan timeout serta menahan slot pool koneksi dalam waktu lama.
- **Rekomendasi**: Lakukan deduplikasi berdasarkan `produk` di memori, lalu jalankan satu perintah batch `insert(...).values(...).onConflictDoUpdate(...)` dengan tetap mempertahankan logika pembaruan harga untuk baris `isDuplicate`.

#### `AUD-05` — Stream SSE agen tidak di-abort saat pindah thread atau unmount
- **Domain / Sumber**: Siklus Hidup Klien (`ui-a11y`)
- **Lokasi**: `components/system/WorkspaceContext.tsx:644,1522`, `lib/sse.ts:47-61`
- **Bukti**: `streamAgentSse` tidak menerima `AbortSignal`, tidak meneruskan signal ke `fetch("/api/agent/stream")`, dan tidak pernah memanggil `reader.cancel()`. `runStream` hanya menaikkan `streamSeqRef.current` untuk mengabaikan event usang di sisi state UI.
- **Dampak**: Pindah thread (`selectThread`) atau unmount komponen membiarkan koneksi HTTP SSE tetap terbuka dan berjalan sampai server selesai.
- **Rekomendasi**: Tambahkan opsi `signal?: AbortSignal` pada `streamAgentSse` yang diteruskan ke `fetch` dan memicu `reader.cancel()` saat dibatalkan; simpan `AbortController` di `useRef` dalam `WorkspaceProvider` lalu abort pada `selectThread`, `createThread`, dan cleanup unmount.

#### `AUD-06` — Tidak adanya security headers & Content Security Policy (CSP)
- **Domain / Sumber**: Keamanan Infrastruktur (`sec-api`)
- **Lokasi**: `next.config.ts:1-35`, `lib/supabase/proxy.ts:1-58`
- **Bukti**: `next.config.ts` tidak mendefinisikan `headers()`, dan `lib/supabase/proxy.ts` tidak menyetel header keamanan (CSP, `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options` / `frame-ancestors`, `Referrer-Policy`, `Permissions-Policy`).
- **Dampak**: Aplikasi lebih rentan terhadap *clickjacking*, *MIME sniffing*, pembocoran referrer, dan eksekusi skrip tidak tepercaya tanpa pertahanan berlapis CSP.
- **Rekomendasi**: Konfigurasikan `async headers()` di `next.config.ts` dan/atau nonce-based CSP di proxy dengan `frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, HSTS, dan `Permissions-Policy: microphone=(self)`.

#### `AUD-07` — Indikator fokus keyboard tidak terlihat & kontrol tersembunyi masih bisa difokus
- **Domain / Sumber**: Aksesibilitas (`ui-a11y`, `web-modern` — direkalibrasi dari P0 `#8`)
- **Lokasi**:
  - `components/Welcome/WorkspaceWelcome.tsx:329` (`focus:outline-none focus:ring-0`)
  - `components/auth/LoginForm.tsx:84`, `components/auth/RegisterForm.tsx:95`, `components/auth/PasswordInput.tsx:44` (`outline-none` + `focus:ring-[#4285F4]/10` = **1.12:1** pada `#f9fafb`)
  - `components/ai/widgets/DataTable.tsx:149`, `components/ai/widgets/ActionProposalWidget.tsx:137`, `components/system/ApprovalCard.tsx:72`, `components/system/QuestionCard.tsx:106` (`outline-none` + `focus:ring-accent/15` = **1.18:1** pada putih)
  - `components/system/FrameActions.tsx:66` (`focus-visible:outline-blue-300` = **1.80:1** pada putih)
  - `components/landing/ScrollChrome.tsx:45-55` (tombol kembali ke atas tersembunyi hanya dengan `opacity-0 pointer-events-none`)
- **Bukti**: Rasio fokus input auth dan widget berada jauh di bawah ambang WCAG 1.4.11 (3:1), input pencarian welcome menghapus outline sepenuhnya, dan tombol *back-to-top* tetap masuk urutan tab saat `showTop === false`.
- **Dampak**: Pengguna keyboard kehilangan orientasi fokus di halaman login/register, workspace, dan landing page.
- **Rekomendasi**: Ganti ring transparan dengan outline solid `focus-visible:outline-2 focus-visible:outline-accent-hover`, serta tambahkan `tabIndex={showTop ? 0 : -1}` dan `aria-hidden={!showTop}` (atau `inert`/render kondisional) pada tombol *back-to-top*.

#### `AUD-08` — Kegagalan kontras warna WCAG 1.4.3 / 1.4.11
- **Domain / Sumber**: Aksesibilitas Visual (`ui-a11y`, `web-modern` — direkalibrasi dari P0 `#8`)
- **Lokasi & Rasio Terverifikasi**:
  - `components/auth/LoginForm.tsx:138`, `components/auth/RegisterForm.tsx:180`: putih pada `#4285F4` = **3.56:1** (gagal AA 4.5:1)
  - `components/landing/Navbar.tsx:53`: putih pada `#4688F4` = **3.45:1**
  - `components/landing/HeroSection.tsx:13`, `components/landing/BottomCtaSection.tsx:16`: `text-white/85` pada `#4285F4` = **3.02:1**
  - `components/auth/LoginForm.tsx:94,126`, `components/auth/RegisterForm.tsx:106,138,169`: `text-red-500` (`#ef4444`) pada putih = **3.76:1**
  - `components/auth/LoginForm.tsx:84`, `components/auth/RegisterForm.tsx:95`, `components/auth/PasswordInput.tsx:44,56`, `components/Welcome/WorkspaceWelcome.tsx:329`: `#9CA3AF` pada `#fff` = **2.54:1** / pada `#F9FAFB` = **2.43:1**
  - `components/Sidebar/SidebarComposer.tsx:121`, `components/Sidebar/ChatAttachments.tsx:152` (`SidebarMessageList.tsx:147`): `#8c95a0` pada putih = **3.03:1**
  - `components/system/WorkspaceHeader.tsx:44`: `#10B981` pada putih = **2.54:1**
  - `app/globals.css:13`: `--line-strong` (`#d2dbe8`) pada putih = **1.40:1**; border auth `#E5E7EB` pada putih = **1.24:1** (gagal batas komponen UI 3:1)
  - Nilai batas (*borderline*): `--ink-muted` (`#6b7480`) pada `#f5f7fa` = **4.41:1**, pada `#eef3fa` = **4.25:1** (lolos pada putih: **4.74:1**); `--positive` (`#18865b`) pada `#ecfdf5` = **4.33:1**.
- **Dampak**: Teks utama CTA, pesan error, placeholder, ikon, dan batas input sulit dibaca pada kondisi layar normal maupun bagi pengguna *low vision*.
- **Rekomendasi**: Gunakan `#2868D7` (**5.18:1**) atau `#0066FF` (**4.83:1**) untuk CTA/aksen, `text-red-700` / `--danger` (**5.72:1**) untuk error, `#5b6571` / `#5f6874` untuk teks muted/placeholder, dan gelapkan border kontrol interaktif hingga minimal 3:1.

#### `AUD-09` — Submit `Enter` tidak aman terhadap komposisi IME
- **Domain / Sumber**: Interaksi & i18n (`ui-a11y`, `web-modern`, 4/4 temuan `legacy-scan` terkonfirmasi)
- **Lokasi**:
  - `components/ai/widgets/InputFieldWidget.tsx:293`
  - `components/Sidebar/SidebarComposer.tsx:114`
  - `components/system/ChatComposer.tsx:96`
  - `components/system/QuestionCard.tsx:99`
  - `components/Welcome/WelcomeComposer.tsx:158` (sudah memeriksa `!event.nativeEvent.isComposing`, tetapi belum ada fallback Safari `event.keyCode === 229`)
- **Bukti**: Empat komponen pertama langsung memicu submit/`commitValue`/`onAnswer` saat tombol `Enter` ditekan di tengah komposisi karakter IME (Jepang/Mandarin/Korea/input prediktif), sedangkan `WelcomeComposer` belum menangani bug Safari WebKit (`keyCode === 229`).
- **Dampak**: Pesan atau nilai form terkirim prematur sebelum pengguna menyelesaikan komposisi karakter.
- **Rekomendasi**: Terapkan guard `if (e.nativeEvent.isComposing || e.keyCode === 229) return;` pada kelima handler tersebut.

#### `AUD-10` — Label programatik hilang & asosiasi ARIA rusak pada kontrol form
- **Domain / Sumber**: Aksesibilitas Form (`ui-a11y`, `web-modern`)
- **Lokasi**:
  - `components/system/ChatComposer.tsx:89`: `<textarea id="athena-chat-composer">` tanpa `<label>` atau `aria-label` (tombol kirim juga `type="button"` di luar `<form>`)
  - `components/Sidebar/SidebarComposer.tsx:174`: tombol kirim `type="button"` di luar `<form>`
  - `components/system/QuestionCard.tsx:93` & `components/system/ApprovalCard.tsx:68`: `<input type="text">` tanpa `<label>` atau `aria-label`
  - `components/ai/widgets/ActionProposalWidget.tsx:130-137`: `<label>` tanpa `htmlFor` yang terhubung ke `<input>`
  - `components/ai/widgets/RecordFormWidget.tsx:194,213` & `components/ai/widgets/InputFieldWidget.tsx:161,181`: mode *read-only* mengarahkan `htmlFor` ke `<div>` non-labelable, dan mode *checkbox* melabeli `<input>` ganda (sibling `<label htmlFor>` + wrapping `<label>`)
- **Dampak**: Pembaca layar tidak dapat mengumumkan nama fungsi input secara akurat atau membacakan label ganda.
- **Rekomendasi**: Tambahkan `aria-label` atau pasangan `htmlFor`/`id` yang valid, gunakan `<span>` + `aria-labelledby` untuk `<div>` *read-only*, gunakan satu `<label>` untuk setiap checkbox, dan bungkus composer dalam `<form>` bila memungkinkan.

#### `AUD-11` — Hilangnya fokus dialog, *light-dismiss*, & celah semantik modal
- **Domain / Sumber**: Aksesibilitas Dialog (`ui-a11y`, `web-modern`)
- **Lokasi**:
  - `components/system/AuditPanel.tsx:26-30`: `<aside role="dialog">` tanpa `aria-modal`, tanpa `aria-labelledby`, tanpa *focus trap*/pemindahan fokus saat dibuka, tanpa pengembalian fokus saat ditutup, dan tanpa *light-dismiss*
  - `components/system/AthenaBrandMenu.tsx:121-125` + `components/system/AccountDialog.tsx:41-48,83`: menutup menu meng-unmount pemicu sebelum `showModal()`, sehingga dialog kehilangan target pengembalian fokus; dialog juga belum memiliki `closedby="any"` + fallback klik backdrop Safari
  - `components/system/ConnectionDialog.tsx:58-63`: belum memiliki `closedby="any"` + fallback backdrop, serta memakai `aria-label` alih-alih `aria-labelledby`
  - `components/Welcome/WorkspaceWelcome.tsx:294-305,320`: `aria-modal="true"` dan handler `Escape` redundan pada `<dialog>` native `showModal()`; belum memiliki `closedby="any"`
- **Dampak**: Fokus keyboard jatuh ke `<body>` saat dialog ditutup, pengguna drawer tidak terjaga dalam alur fokus yang jelas, dan penutupan klik di luar dialog tidak konsisten.
- **Rekomendasi**: Simpan ref tombol pemicu menu di `AthenaBrandMenu` untuk mengembalikan fokus saat `AccountDialog` ditutup; terapkan `<dialog>` native (atau semantik drawer non-modal `aria-modal="false"` + fokus awal/akhir) pada `AuditPanel`; tambahkan `closedby="any"` beserta fallback klik backdrop untuk Safari dan perbaiki `aria-labelledby`.

#### `AUD-12` — *Touch target* < 24×24px & pemotongan `ConnectionDialog` pada viewport 390px
- **Domain / Sumber**: Responsivitas & Mobile (`ui-a11y`, `web-modern`)
- **Lokasi**:
  - `components/Sidebar/SidebarMessageList.tsx:106` (hapus thread **16×16px**), `components/Sidebar/ChatAttachments.tsx:161` (hapus lampiran **20×20px**)
  - Kontrol 24–36px lainnya: `components/system/CanvasChatSidebar.tsx:127`, `components/Sidebar/SidebarComposer.tsx:168,175`, `components/Welcome/WorkspaceWelcome.tsx:335`, `components/system/WorkspaceHeader.tsx:107`, `components/system/AthenaBrandMenu.tsx:70`, `components/system/AccountDialog.tsx:100`
  - `components/system/ConnectionDialog.tsx:62,148`: lebar tetap `w-96` tanpa `max-w-[calc(100%-1.5rem)]`, `max-h`, atau `overflow-y-auto`; tombol `Batal` tanpa padding/min-height
- **Dampak**: Gagal kriteria WCAG 2.5.8 (minimal 24×24px) pada tombol hapus thread & lampiran, sulit diketuk pada perangkat mobile, dan `ConnectionDialog` berisiko terpotong pada layar sempit 390px.
- **Rekomendasi**: Pastikan minimal `min-h-11 min-w-11` di mobile (atau minimal 24–36px desktop sesuai konteks) untuk kontrol interaktif, dan tambahkan `max-w-[calc(100%-1.5rem)] max-h-[calc(100dvh-1.5rem)] overflow-y-auto` serta padding memadai pada `ConnectionDialog`.

---

### P2 — Major (18 temuan)

#### `AUD-13` — Route agen: body/prompt tanpa batas, kuota non-transaksional, timeout hilang, & run latar tidak di-abort
- **Domain / Sumber**: Keamanan & Reliabilitas API (`sec-api`)
- **Lokasi**: `app/api/agent/route.ts:31-36,180-200`, `app/api/agent/stream/route.ts:53-59,415-460`
- **Bukti**: Tidak ada batas byte body mentah (berbeda dari `POST /api/workspace` 64 KB) dan `message` tidak memiliki `.max(...)`. `POST /api/agent` memanggil `preFlightCheckAndIncrementRun` di luar transaksi DB sebelum `startAgentRun` sehingga `409 RUN_IN_PROGRESS` membuang kuota `daily_runs` secara permanen; tidak ada `RUN_TIMEOUT_MS`. Di `stream/route.ts`, `withTimeout` tidak meneruskan `AbortSignal` ke `invokeAgent`/`resumeAgent`/`streamModelTurn` maupun mengikat `request.signal`.
- **Dampak**: Risiko pemakaian memori/token berlebih, kebocoran kuota saat konflik `409`, serta eksekusi agen yang terus memodifikasi DB/kanvas setelah klien terputus atau timeout.
- **Rekomendasi**: Batasi ukuran byte raw body dan `message.max(8000)`, bungkus increment kuota + `startAgentRun` dalam satu transaksi, dan alirkan `AbortController` gabungan (`RUN_TIMEOUT_MS` + `request.signal`) hingga LangGraph dan `streamModelTurn`.

#### `AUD-14` — Tidak ada rate limit/kuota pada `POST /api/voice/transcribe` & `POST /api/files`
- **Domain / Sumber**: Keamanan API (`sec-api`)
- **Lokasi**: `app/api/voice/transcribe/route.ts:65-128`, `app/api/files/route.ts:21-89`
- **Bukti**: Pengguna aktif dapat mengirim upload audio 10 MB ke STT dan file 5 MB ke Storage tanpa batas frekuensi atau kuota harian/penyimpanan. `POST /api/files` memanggil `await fileEntry.arrayBuffer()` (baris 72) sebelum memeriksa ukuran.
- **Dampak**: Potensi pembengkakan biaya STT pihak ketiga, kejenuhan Storage, dan tekanan memori saat unggahan besar.
- **Rekomendasi**: Terapkan rate limit per pengguna dan kuota harian/storage pada kedua endpoint, serta validasi `Content-Length` dan `fileEntry.size > MAX_UPLOAD_BYTES` sebelum memanggil `arrayBuffer()`.

#### `AUD-15` — Dekompresi & alokasi XLSX/CSV tanpa batas (*zip-bomb* DoS)
- **Domain / Sumber**: Keamanan Upload (`sec-api`)
- **Lokasi**: `lib/analysis/files.ts:241-306`
- **Bukti**: `MAX_UPLOAD_BYTES` (5 MB) hanya membatasi ukuran terkompresi. `ExcelJS.Workbook().xlsx.load(buffer)` tidak membatasi ukuran hasil dekompresi, dan `parseCsv` memuat seluruh matriks baris ke memori sebelum memeriksa `MAX_UPLOAD_ROWS` (5.000) di baris 292.
- **Dampak**: File XLSX terkompresi kecil atau CSV dengan jutaan baris dapat menghabiskan RAM/CPU proses server.
- **Rekomendasi**: Validasi total byte *uncompressed* dan jumlah entri *central directory* zip sebelum `xlsx.load`, hentikan iterasi `eachRow` saat melewati batas baris/kolom, dan terapkan batas saat parsing streaming CSV.

#### `AUD-16` — Bypass gerbang approval `save_recipe` & ketidaksesuaian *case-sensitivity*
- **Domain / Sumber**: Keamanan Agen & HITL (`sec-api`)
- **Lokasi**: `lib/agent/tools/datasets.ts:476-505`, `lib/db/repositories/recipes.ts:37-71`
- **Bukti**: `saveRecipeTool` hanya memeriksa `snapshot.approvedTargets` bila `existing && overwrite` bernilai *truthy*. Saat `overwrite` tidak diisi/`false`, `saveThreadRecipe` tetap menyisipkan `maxVersion + 1` sehingga menimpa resep aktif tanpa persetujuan. Pengecekan eksistensi di tool bersifat *case-insensitive* (baris 481), sedangkan query repo bersifat *case-sensitive* (`recipes.ts:53`).
- **Dampak**: Agen dapat mengganti versi resep tersimpan tanpa persetujuan pengguna.
- **Rekomendasi**: Wajibkan approval kapan pun `existing` ditemukan (tanpa bergantung pada flag `overwrite`) dan selaraskan normalisasi huruf besar/kecil antara tool dan repository.

#### `AUD-17` — Batas *prompt-injection*: snapshot dinamis & `state.plan` disisipkan di `SystemMessage`
- **Domain / Sumber**: Keamanan Agen AI (`sec-api`)
- **Lokasi**: `lib/agent/graph.ts:472-478`, `lib/agent/snapshot.ts:360-432`
- **Bukti**: Nama dataset, nama kolom, judul kanvas/widget/form, riwayat pesan pengguna, dan `state.plan` disisipkan ke dalam `SystemMessage` tepat setelah `SYSTEM_PROMPT`.
- **Dampak**: Data tidak tepercaya dari file atau input pengguna memiliki posisi instruksi sistem yang meningkatkan risiko *indirect prompt injection*.
- **Rekomendasi**: Pertahankan hanya instruksi statis di `SystemMessage`; pindahkan snapshot dinamis dan `state.plan` ke blok `HumanMessage` dengan delimiter data tidak tepercaya yang tegas.

#### `AUD-18` — Verifikasi TLS PostgreSQL checkpointer LangGraph nonaktif secara default
- **Domain / Sumber**: Keamanan Database (`sec-api`)
- **Lokasi**: `lib/agent/checkpointer.ts:12-30` (perilaku saat ini diasertasi di `lib/__tests__/agent-contract.test.ts:198`)
- **Bukti**: Bila URL tidak memuat `sslmode=verify-full` atau `verify-ca` (dan bukan koneksi lokal/`disable`), `buildPgPoolConfig` menetapkan `ssl: { rejectUnauthorized: false }`.
- **Dampak**: Koneksi checkpointer rentan terhadap serangan *man-in-the-middle* bila sertifikat server tidak diverifikasi.
- **Rekomendasi**: Sertakan CA certificate Supabase / wajibkan `rejectUnauthorized: true` (atau `sslmode=verify-full`) di produksi dan perbarui unit test terkait.

#### `AUD-19` — JSON tidak valid memicu `500 INTERNAL_ERROR` pada `POST /api/workspace/connections`
- **Domain / Sumber**: Reliabilitas API (`sec-api`)
- **Lokasi**: `app/api/workspace/connections/route.ts:28`
- **Bukti**: `schema.safeParse(await request.json())` melempar `SyntaxError` untuk payload JSON rusak (kelas bug yang sama dengan `[QC-03]`) dan belum memiliki batas ukuran byte body sebelum parsing.
- **Dampak**: Klien menerima status `500` alih-alih `400 INVALID_JSON` dan tidak ada perlindungan ukuran payload.
- **Rekomendasi**: Baca body sebagai teks dengan batas byte, parse di dalam `try/catch`, lalu kembalikan `jsonError("INVALID_JSON", ..., 400)`.

#### `AUD-20` — Drift skema Drizzle terhadap migrasi SQL & snapshot
- **Domain / Sumber**: Integritas Database (`arch-perf` — direkalibrasi dari P1 `#9`)
- **Lokasi**: `drizzle/0011_interactive_workspace.sql:3-24`, `drizzle/meta/`, `lib/db/schema/datasets.ts:161,163,438`
- **Bukti**: Migrasi `0011` menambahkan tabel `archived_usage`, `chat_cleanup`, fungsi `archive_deleted_usage()`, dan trigger `retain_usage`, tetapi kedua tabel belum didefinisikan di `lib/db/schema/*.ts`. Snapshot di `drizzle/meta/` berhenti di `0010_snapshot.json` (`0011`–`0013` tidak ada). Selain itu `lib/db/schema/datasets.ts` mendefinisikan `pgTable("canvases", ...)` dua kali (`frameBase` dan `canvases`), dan tipe `CanvasRow` (baris 438) meng-infer `frameBase` sehingga kehilangan `offsetX`/`offsetY`.
- **Dampak**: `drizzle-kit generate`/`check` berpotensi menyimpang dari kondisi DB aktual dan runtime bergantung pada *fallback* raw SQL (`app/api/me/account/route.ts:22-25,84-102`).
- **Rekomendasi**: Definisikan `archived_usage` dan `chat_cleanup` di `lib/db/schema/`, selaraskan snapshot migrasi hingga `0013`, dan hapus `frameBase` setelah seluruh environment memastikan migrasi `0011` aktif.

#### `AUD-21` — Ukuran pool dual-driver & risiko parameter startup `statement_timeout` Supavisor
- **Domain / Sumber**: Performa & Koneksi DB (`arch-perf`)
- **Lokasi**: `lib/db/client.ts:21,28`, `lib/agent/checkpointer.ts:37,59,62`
- **Bukti**: `postgres.js` memakai `max: 4` dan `pg.Pool` checkpointer memakai `max: 5` (total **9 koneksi per proses**; setup pool menambah `max: 2`). Selain itu opsi startup `statement_timeout` dikirim melalui transaction pooler port `:6543` (`20000` di `client.ts`, `15000` di `checkpointer.ts`).
- **Dampak**: Potensi melewati batas koneksi pooler per instance saat skalasi horizontal, serta parameter startup `statement_timeout` dapat diabaikan atau ditolak oleh mode transaksi Supavisor/PgBouncer.
- **Rekomendasi**: Tetapkan anggaran total koneksi per instance (atau pisahkan koneksi direct untuk checkpointer) dan gunakan `SET LOCAL statement_timeout` per transaksi atau konfigurasi role DB.

#### `AUD-22` — `hydrateWorkspace` menjalankan 16 query serial tanpa batas & pembacaan dataset tidak konsisten
- **Domain / Sumber**: Performa & Konsistensi DB (`arch-perf`)
- **Lokasi**: `lib/db/repositories/workspaces.ts:116-231,534-537`, `lib/db/services/workspace.ts:91-97`, `lib/db/services/files.ts:341-351`
- **Bukti**: `hydrateWorkspace` membungkus 16 query `Promise.all` (tanpa batas untuk `salesRows`, `incomeRows`, `auditLogs`, dll.) di dalam transaksi `repeatable read, read only` dengan `max_pipeline: 1` sehingga dieksekusi serial. `loadBoundDatasetsForComponents(ws)` di `workspace.ts:91-97` kemudian dipanggil via `getDb()` **di luar** transaksi snapshot tersebut. `confirmFileMapping` (`files.ts:341-351`) memuat ulang seluruh 16 query hanya untuk menghitung `produkHppKosong`.
- **Dampak**: Latensi tinggi, pemakaian memori besar, dan kemungkinan ketidakkonsistenan snapshot antara struktur komponen dan dataset terikat.
- **Rekomendasi**: Masukkan `loadBoundDatasetsForComponents` ke transaksi baca yang sama, ganti `loadWorkspaceData` di `confirmFileMapping` dengan satu query `SELECT DISTINCT product` yang di-join ke `products`, dan terapkan batas/paginasi untuk `auditLogs` serta pemuatan selektif.

#### `AUD-23` — Query `SELECT` tanpa batas / paginasi
- **Domain / Sumber**: Performa DB (`arch-perf`)
- **Lokasi**: `lib/db/services/admin.ts:232-270` (`listAdminUsers` dengan dua `LEFT JOIN LATERAL`), `lib/db/repositories/audit.ts:104-109` (`listAuditLogsByWorkspace`), `lib/db/repositories/messages.ts:74-78` (`listThreadMessages`), `lib/db/repositories/generic-datasets.ts:206-236` (`loadDatasetsRowsByIds`)
- **Dampak**: Seiring bertambahnya jumlah pengguna, log audit, pesan, dan baris dataset, query ini dapat menghabiskan waktu eksekusi dan RAM server.
- **Rekomendasi**: Tambahkan paginasi *cursor*/`LIMIT` pada `listAdminUsers` (ganti lateral join dengan agregasi `GROUP BY user_id`), batasi pembacaan `auditLogs`/`messages`, dan terapkan batas baris/byte pada `loadDatasetsRowsByIds`.

#### `AUD-24` — Indeks FK dan indeks array GIN belum tersedia
- **Domain / Sumber**: Performa DB (`arch-perf`)
- **Lokasi**: `lib/db/schema/files.ts:25,116,159`, `lib/db/schema/observability.ts:24,45-47,69,141`, `lib/db/schema/hitl.ts:45`, `lib/db/schema/datasets.ts:32,414`, `lib/db/schema/quota.ts:81`
- **Bukti**: Kolom tanpa indeks btree penuh: `sales_rows.file_id`, `income_rows.file_id`, `files.thread_id`, `tool_traces.thread_id`, `pending_actions.thread_id`, `messages.run_id`, `canvas_form_submissions.user_id`, `limit_audit_log.changed_by`, dan `agent_runs.thread_id` (hanya ada indeks parsial `WHERE status = 'running'`). Kolom array `datasets.source_file_ids` tidak memiliki indeks GIN meski dikueri dengan `any(...)` di `app/api/me/account/route.ts:85`.
- **Dampak**: *Sequential scan* saat operasi `ON DELETE CASCADE`, riwayat run per thread, maupun penghapusan akun.
- **Rekomendasi**: Tambahkan indeks btree pada FK yang sering diakses/cascade dan indeks GIN pada `datasets.source_file_ids`.

#### `AUD-25` — Bundle klien *eager* & tidak adanya penggunaan `next/dynamic`
- **Domain / Sumber**: Performa Frontend (`arch-perf`)
- **Lokasi**: `components/ai/charts/ChartJsChart.tsx:81`, `lib/ai-ui/registry.ts:2-24`, `lib/ai-ui/binding-resolver.ts:1`, `lib/ai-ui/resolver.ts:14`
- **Bukti**: Terdapat 0 pemakaian `next/dynamic` pada 313 file sumber. `ChartJsChart.tsx` mengimpor `chart.js/auto` (membawa semua jenis chart & plugin). `lib/ai-ui/registry.ts` mengimpor secara statis seluruh 13 widget dan 5 template. `decimal.js` ikut terbawa ke bundle klien melalui `resolver.ts` (meski `lib/ai-ui/*` sendiri terkonfirmasi bebas global browser/`node:`).
- **Dampak**: Ukuran JavaScript awal halaman workspace dan showcase lebih besar dari yang dibutuhkan.
- **Rekomendasi**: Gunakan impor *tree-shaken* `chart.js` dengan `Chart.register(...)`, muat widget/template berat secara *lazy* dengan `next/dynamic`, dan pertimbangkan memisahkan helper format ringan dari ekspor klien `resolver.ts`.

#### `AUD-26` — Celah cakupan pengujian (4 tes DB di-skip & 7/13 API route belum teruji langsung)
- **Domain / Sumber**: Kualitas & Pengujian (`arch-perf`)
- **Lokasi**:
  - 4 tes ter-gate `ATHENA_LOCAL_DB_TEST === "1"` (`127.0.0.1:55422`): `lib/__tests__/db-read-recovery.test.ts:47`, `lib/__tests__/interactive-workspace.test.ts:33`, `lib/__tests__/issue22-routes.test.ts:20` (seluruh file), `lib/__tests__/issue23.test.ts:152`
  - 7/13 rute API tanpa pengujian unit/integrasi langsung: `app/api/files/route.ts`, `app/api/agent/route.ts`, `app/api/threads/route.ts`, `app/api/threads/[threadId]/replay/route.ts`, `app/api/me/usage/route.ts`, `app/api/health/route.ts`, `app/api/supabase/health/route.ts` (catatan: `"lib/replay"` hanya direferensikan di `generic-agent-mechanism.test.ts:195`, bukan rute HTTP-nya)
- **Dampak**: Regresi pada kompatibilitas migrasi `0011`, route form/kuota/purge akun, upload file, serta endpoint replay dan usage berpotensi tidak tertangkap di `npm test` default.
- **Rekomendasi**: Sediakan job CI dengan Postgres ephemeral yang menjalankan `ATHENA_LOCAL_DB_TEST=1` dan tambahkan test mock untuk rute API yang belum tercakup.

#### `AUD-27` — Semantik tabel, status sort, & scroll region keyboard belum lengkap
- **Domain / Sumber**: Aksesibilitas Data (`ui-a11y`, `web-modern`)
- **Lokasi**:
  - `components/ai/widgets/DataTable.tsx:154-200` (tanpa `<caption>`, `scope="col"`, `aria-sort`, scroll region `tabIndex={0}`/`role="region"`, live status, dan memakai `localeCompare` alih-alih `Intl.Collator`)
  - `components/ai/widgets/PivotTableWidget.tsx:41-42` (tanpa scroll region & `<caption>`)
  - `app/admin/users/page.tsx:60-72` & `app/admin/users/[userId]/page.tsx:167-210` (tanpa `scope="col"`; halaman daftar juga tanpa scroll region/`<caption>`)
  - `app/admin/page.tsx:113-114,171-172` (tanpa scroll region/`<caption>`)
- **Dampak**: Navigasi tabel bagi pengguna pembaca layar dan scroll horizontal via keyboard kurang jelas, serta arah pengurutan hanya terlihat secara visual.
- **Rekomendasi**: Tambahkan `<caption>`, `scope="col"`, `aria-sort`, pengumuman `role="status"`, pembungkus scroll `role="region"` dengan `tabIndex={0}` + label aksesibel, dan *hoist* `Intl.Collator` pada `DataTable`.

#### `AUD-28` — Celah keyboard & semantik menu, accordion, tablist, *drag-only*, dan widget disclosure
- **Domain / Sumber**: Aksesibilitas Komponen (`ui-a11y`, `web-modern`)
- **Lokasi**:
  - `components/system/AthenaBrandMenu.tsx:67,99`: `role="menu"` tanpa navigasi Arrow/Home/End, fokus awal saat dibuka, dan pengembalian fokus saat `Escape` (alternatif: `popover="auto"`)
  - `components/landing/FaqSection.tsx:64-97`: tanpa `aria-controls`, tanpa `inert`/`hidden="until-found"` pada panel tertutup (alternatif: `<details>`/`<summary>`)
  - `components/system/ResponsiveLayout.tsx:22-41`: switcher Chat/Canvas mobile tanpa `role="tablist"`, `role="tab"`, `aria-selected`
  - `components/system/DragPort.tsx:1-15`: `<span>` *drag-only* tanpa alternatif keyboard, `role`, `tabIndex`, atau `aria-label`
  - `components/system/ThreadList.tsx:73`: tombol hapus hanya muncul saat *hover* (`opacity-0 group-hover:opacity-100`)
  - `components/Sidebar/SidebarMessageList.tsx:67`: toggle thread terbaru tanpa `aria-expanded`
  - `components/system/UploadDropzone.tsx:101,109`: progress bar tanpa `role="progressbar"`/`aria-valuenow`/`aria-label`; pesan error tanpa `role="alert"`
  - `components/system/ConnectionDialog.tsx:70`: `fail("")` tidak dipanggil sebelum submit ulang sehingga error lama tetap tampil; `name(id)` tanpa fallback
- **Dampak**: Interaksi komponen sulit digunakan pada perangkat sentuh maupun oleh pengguna keyboard/pembaca layar.
- **Rekomendasi**: Lengkapi pola ARIA/keyboard tiap komponen sesuai spesifikasi WAI-ARIA dan gunakan elemen HTML native (`<details>`, `popover="auto"`) di tempat yang tepat.

#### `AUD-29` — Bug shortcut global `Space`/`Delete` & kurangnya `"use client"` di `ConnectionDialog`
- **Domain / Sumber**: Interaksi & Konvensi Next.js (`ui-a11y`)
- **Lokasi**: `components/Canvas/useCanvasShortcuts.ts:19-43`, `components/system/ConnectionDialog.tsx:1`
- **Bukti**: `useCanvasShortcuts` tidak mengecualikan elemen `BUTTON`, `A`, `SELECT`, `[role="button"]`, maupun modifier key (`ctrlKey`/`metaKey`/`altKey`), serta tidak mereset tool `"hand"` saat `window.blur`. `ConnectionDialog.tsx` memakai React hooks dan `useWorkspace()` tanpa direktif `"use client";`.
- **Dampak**: Menekan `Space` pada tombol toolbar membajak aktivasi tombol menjadi tool *hand*; Alt+Tab saat menahan `Space` membuat tool *hand* macet; impor `ConnectionDialog` dari Server Component akan menggagalkan build.
- **Rekomendasi**: Terapkan guard elemen interaktif/modifier serta reset tool pada `window.blur`, dan tambahkan `"use client";` di baris 1 `ConnectionDialog.tsx`.

#### `AUD-30` — Motion, scrollbar, `transition-all` (17), visibilitas SSR `ScrollReveal`, & performa gambar
- **Domain / Sumber**: Performa Rendering & Modern Web (`ui-a11y`, `web-modern`)
- **Lokasi**:
  - `components/landing/ScrollChrome.tsx:21,30` & `components/Sidebar/SidebarMessageList.tsx:45`: `scrollTo`/`scrollIntoView` *smooth* mengabaikan `prefers-reduced-motion`; progress bar memakai listener JS `scroll`/`resize` alih-alih CSS `animation-timeline: scroll()`
  - **17** kemunculan `transition-all` (terverifikasi dari laporan awal ~16 di `#8`)
  - `components/Sidebar/SidebarMessageList.tsx:59`, `components/system/ChatSidebar.tsx:56`, `components/Welcome/WelcomeSidebar.tsx:84`: styling `scrollbar-color` tanpa fallback `@supports not (scrollbar-color: auto)` `::-webkit-scrollbar` serta thumb 35% opacity gagal kontras 3:1
  - `components/landing/ScrollReveal.tsx:18,52`: merender `opacity-0 translate-y-5` pada SSR sehingga konten tersembunyi bila JS lambat atau gagal
  - `components/about/AboutTeamSection.tsx:135-141`: `<Image unoptimized>` menonaktifkan optimasi AVIF/WebP & resize
  - `components/system/AthenaBrandMenu.tsx:81`, `components/landing/Navbar.tsx:22`: atribut `priority` dipasang pada ikon logo kecil sehingga bersaing dengan kandidat LCP sesungguhnya
- **Dampak**: Animasi tidak menghormati preferensi aksesibilitas, rendering berpotensi memicu layout thrash, fallback scrollbar kurang kontras, dan prioritas fetch LCP kurang optimal.
- **Rekomendasi**: Hormati `prefers-reduced-motion`, ganti `transition-all` dengan properti spesifik (`transition-colors`/`transform`/`opacity`), tambahkan fallback scrollbar yang kontras, gunakan strategi *progressive enhancement* pada `ScrollReveal`, hapus `unoptimized` jika domain gambar mendukung, dan lepas `priority` dari logo kecil.

---

### P3 — Minor (25 temuan)

#### Keamanan & Reliabilitas API (11 temuan)
| ID | Lokasi | Ringkasan Temuan & Rekomendasi |
|---|---|---|
| `AUD-31` | `app/api/agent/stream/route.ts:417-424` | Event SSE `run_started` masih memancarkan field `model: modelName` meski `[QC-02]` telah menghapusnya dari `GET /api/agent`. Hapus bila tidak diperlukan klien. |
| `AUD-32` | `app/api/supabase/health/route.ts:51-64` | Endpoint tanpa autentikasi membocorkan `host` dan `err.message` mentah. Hapus `host` dan kembalikan pesan error generik. |
| `AUD-33` | `app/api/threads/[threadId]/route.ts:104-129`, `lib/db/repositories/threads.ts:69-79` | `DELETE /api/threads/[threadId]` belum menolak penghapusan saat `agent_runs.status='running'`, belum memanggil `getCheckpointer().deleteThread` / `clearThreadQueryCache`, dan menyisakan file yatim (`files.thread_id` `on delete set null`). |
| `AUD-34` | `app/api/me/account/route.ts:85-103` | Loop `chat_cleanup` pasca-commit berjalan tanpa lock sehingga permintaan konkuren dapat berpacu, dan error storage sementara mengembalikan `500` setelah DB terhapus (meninggalkan baris antrean macet). |
| `AUD-35` | `lib/auth/server.ts:39-57` | `checkSameOrigin` mengizinkan header `Origin` yang kosong dan membandingkan terhadap `request.url` origin. Tambahkan fallback `Sec-Fetch-Site`/`Referer` dan verifikasi konfigurasi host di balik reverse proxy. |
| `AUD-36` | `app/api/threads/route.ts:66-76` | `POST /api/threads` melewati pemeriksaan `context.limits.isActive`, sehingga akun nonaktif masih dapat membuat thread kosong. |
| `AUD-37` | `lib/replay/service.ts:48-51` | `GET /api/threads/[threadId]/replay` memanggil `listCanvasRevisions(db, workspaceId)` sehingga mencampur revisi dari thread lain dalam workspace yang sama. |
| `AUD-38` | `lib/db/services/canvas.ts:366-465,532-676`, `lib/db/schema/datasets.ts:191-194` | `addComponentService`/`updateComponentService` tidak memverifikasi `workspaceId` pada `datasetId` saat penulisan (pembacaan sudah memfilter `workspace_id`, jadi ini celah integritas data). |
| `AUD-39` | `lib/agent/graph.ts:254-275` | Error non-timeout di tengah stream setelah token parsial memanggil `releaseReservation`, sehingga token yang sudah terpakai tidak dihitung pada kuota. |
| `AUD-40` | `app/api/voice/transcribe/route.ts:45-56` | Validasi upload audio hanya mengandalkan `file.type`/ekstensi klien tanpa sniffing *magic bytes*. |
| `AUD-41` | `lib/db/services/ingest.ts` | Sel formula pada ingest mentah (`ingestGenericFile`) belum dinetralkan. Risiko rendah saat ini karena belum ada rute ekspor CSV; terapkan `neutralizeFormulaCell` saat jalur ekspor ditambahkan. |

#### Arsitektur, Tipe Data & Performa Minor (4 temuan)
| ID | Lokasi | Ringkasan Temuan & Rekomendasi |
|---|---|---|
| `AUD-42` | `lib/db/client.ts`, `lib/db/services/stt-settings.ts`, `lib/supabase/admin.ts`, `lib/voice/crypto.ts` | Terdapat **0** guard `import "server-only"` pada modul server. Saat ini file klien hanya memakai `import type`, namun menambahkan `server-only` mencegah kebocoran impor tidak sengaja. |
| `AUD-43` | `lib/analysis/index.ts:2`, `lib/analysis/store.ts`, `lib/analysis/templates.ts:7` | Store in-memory legacy `store.ts` (mengimpor `node:crypto`) masih diekspor ulang dari barrel produksi `lib/analysis/index.ts`. (Dikoreksi: sebenarnya diimpor oleh `templates.ts:7`, yang juga hanya diekspor ulang di `index.ts:4`.) |
| `AUD-44` | `lib/db/services/forms.ts:844`, `app/api/me/account/route.ts:90-103`, `lib/db/services/refresh.ts:192`, `lib/db/repositories/workspaces.ts:327-332` | Inefisiensi minor: insert `datasetRows` per baris dalam loop, hapus objek Storage satu per satu, savepoint `tx.transaction` per dataset, serta filter/sort `visibleFormInputRows` di dalam `.map()` ($O(F \times I)$). Gunakan batching dan pengelompokan `Map`. |
| `AUD-45` | `lib/ai-ui/registry.ts:26-27` + 7 modul >1k LOC | `ComponentType<any>` (`registry.ts`), **20** kemunculan `as unknown as` di `app/`, `components/`, `lib/` (terverifikasi dari angka awal 17), serta 7 modul berukuran > 1.000 LOC (`ShowcaseClient.tsx`, `WorkspaceContext.tsx`, `fixtures.ts`, `resolver.ts`, `graph.ts`, `canvas.ts`, `forms.ts`). |

#### Kebersihan UI, CSS & DOM (10 temuan)
| ID | Lokasi | Ringkasan Temuan & Rekomendasi |
|---|---|---|
| `AUD-46` | `app/workspace/workspace.css:10-12` | Mereferensikan `--font-inter` yang tidak dimuat (sementara `app/layout.tsx:10` memuat `--font-manrope`) sehingga jatuh ke `system-ui`, serta meng-override lokal `--paper`, `--accent`, dan `--line`. |
| `AUD-47` | `app/globals.css` | Belum menyetel `color-scheme: light` dan aturan fallback `@media (forced-colors: active)` untuk border/indikator fokus. |
| `AUD-48` | `components/system/AccountDialog.tsx:300` | Marker disclosure native `<details>`/`<summary>` berada di sisi kanan jauh alih-alih di sebelah teks label (catatan UX minor sesuai panduan `accordion`). |
| `AUD-49` | `components/system/AccountDialog.tsx:41`, `components/system/AthenaBrandMenu.tsx:31` | `fetch("/api/me/account")` sekunder tanpa `AbortController` / mounted guard (dan `AthenaBrandMenu` melakukan fetch ulang setiap kali menu dibuka). |
| `AUD-50` | `components/landing/Navbar.tsx:16`, `components/landing/Footer.tsx:18` | `<Image alt={APP_NAME}>` berdampingan dengan `<span>{APP_NAME}</span>`, menyebabkan pembaca layar mengumumkan nama brand dua kali. Ubah menjadi `alt=""`. |
| `AUD-51` | `components/Sidebar/SidebarComposer.tsx:125,130` | Ukuran teks error lampiran/suara terlalu kecil (`text-[10px]`). Naikkan ke `text-xs` dan hubungkan dengan `aria-describedby`. |
| `AUD-52` | `components/system/ConnectorLayer.tsx:163` | SVG `<marker id="athena-link-arrow">` hardcoded berisiko bertabrakan jika dua board di-mount bersamaan. Gunakan `useId()`. |
| `AUD-53` | `components/system/MultiFrameBoard.tsx:85,102` | `useEnteringIds` hanya membersihkan timer saat unmount, bukan pada cleanup effect saat `ids` berubah. |
| `AUD-54` | `components/system/WorkspaceHeader.tsx:86`, `components/system/CanvasChatSidebar.tsx:180,187` | Tombol belum menyertakan atribut eksplisit `type="button"`. |
| `AUD-55` | `components/Sidebar/sidebarMessageListt.tsx` | File re-export duplikat dengan typo nama (hanya direferensikan oleh `ShowcaseClient.tsx:2208`). Hapus dan arahkan langsung ke `SidebarMessageList.tsx`. |

---

## Ringkasan Pengecekan yang Lolos (Clean Checks)

Berdasarkan hasil verifikasi silang pada domain UI (`#7`), arsitektur (`#9`), dan keamanan (`#10`):

- **Sink keamanan kritis bersih (`#10`)**: Tidak ditemukan RCE tanpa autentikasi, SQL injection via `sql.raw`/`sql.unsafe`, secret hardcoded, maupun *sink* XSS (`dangerouslySetInnerHTML`, `eval`, `new Function`).
- **Siklus hidup `Chart.js` bersih (`#7`)**: `components/ai/charts/ChartJsChart.tsx:83-130` memiliki generation counter, flag `cancelled`, *reuse/destroy* instance saat ganti tipe grafik, dan `.destroy()` saat unmount.
- **Siklus hidup perekam suara bersih (`#7`)**: `components/voice/useVoiceRecorder.ts:575-656` membersihkan `MediaStream` tracks, `MediaRecorder`, `AudioContext`, timer recording/cooldown/timeout, `fetchAbortRef`, dan listener `keydown`; pembacaan `sessionStorage` ditunda dengan `setTimeout(..., 0)` sehingga aman terhadap SSR/hidrasi.
- **Pembersihan RAF & observer bersih (`#7`)**: `AsciiBackdrop.tsx`, `TelemetryStrip.tsx`, `VoiceWaveform.tsx`, `CanvasViewport.tsx`, `ConnectorLayer.tsx`, `FrameActions.tsx`, `NavbarShell.tsx`, `ScrollChrome.tsx`, dan `useMobileHeight.ts` seluruhnya membersihkan listener, observer, dan `requestAnimationFrame`.
- **Hidrasi & `cacheComponents` bersih (`#7`)**: Tidak ditemukan *mismatch* `Date.now()`/`new Date()`/`Math.random()` saat render di komponen klien; halaman `app/workspace/page.tsx`, `[threadId]/[projectName]/page.tsx`, dan `app/admin/**` membungkus pembacaan dinamis dalam `<Suspense>`.
- **Keamanan browser `lib/ai-ui/*` bersih (`#9`)**: Nol akses global browser (`window`, `document`, `localStorage`, `navigator`, observer) dan nol impor `node:`/`lib/db` di seluruh `lib/ai-ui/*`.
- **Pasangan kontras yang lolos WCAG AA (`#7`)**: `--accent #0066ff` pada `#fff` (**4.83:1**), `--accent-hover #2868d7` pada `#fff` (**5.18:1**), `--ink-muted #6b7480` pada `#fff` (**4.74:1**), `--warning #b45309` pada `#fffbeb` (**4.84:1**), `--danger #be123c` pada `#fff1f2` (**5.72:1**), dan aksen admin `#0f766e` pada `#fff` (**5.47:1**).

---

## Log Klaim yang Ditolak / Dikoreksi

Seluruh koreksi dari tahap verifikasi (`#11`) dicatat secara transparan di bawah ini:

| Sumber | Klaim Awal | Hasil Verifikasi / Tindakan |
|---|---|---|
| `web-modern` (`#8`) | 10 temuan `legacy-scan` rule `js/copying-array-methods` | **Ditolak (False Positive sesuai rubrik `dropWhen`)** karena `main/tsconfig.json:3` menyetel `"target": "ES2017"` dan tidak ada `.browserslistrc`. Daftar 10 lokasi yang aman dirapikan ke `.toSorted()`/`.findLast()` setelah `target` dinaikkan ke `ES2023+`: `DataTable.tsx:106`, `MultiFrameBoard.tsx:456`, `lib/agent/graph.ts:453,1155`, `lib/agent/snapshot.ts:386`, `lib/agent/tools/canvas.ts:540`, `lib/ai-ui/resolver.ts:846,866`, `lib/db/services/workspace.ts:72`, `lib/observability/metrics.ts:97`. |
| `arch-perf` (`#9`) | `lib/analysis/store.ts` diklaim *"zero production callers"* | **Dikoreksi**: sebenarnya diimpor oleh `lib/analysis/templates.ts:7` (yang sendiri hanya diekspor ulang dari `lib/analysis/index.ts:4`). |
| `arch-perf` (`#9`) | Jumlah `as unknown as` diklaim **17** | **Dikoreksi**: jumlah aktual adalah **20** kemunculan di seluruh `app/`, `components/`, dan `lib/`. |
| `web-modern` (`#8`) | Rasio kontras `--ink-muted #6b7480` pada putih dilaporkan **4.65:1** | **Dikoreksi**: hasil hitung terverifikasi adalah **4.74:1** (tetap lolos di atas putih, namun di atas `#f5f7fa` = 4.41:1 dan `#eef3fa` = 4.25:1). |
| `web-modern` (`#8`) | Jumlah `transition-all` dilaporkan ~**16** | **Dikoreksi**: jumlah aktual terverifikasi adalah **17** kemunculan. |
| `web-modern` (`#8`) | Temuan fokus keyboard & kontras diklasifikasikan **P0** | **Direkalibrasi menjadi P1** sesuai rubrik #5 (`AUD-07`, `AUD-08`). |
| `arch-perf` (`#9`) | Drift skema/snapshot Drizzle diklasifikasikan **P1** | **Direkalibrasi menjadi P2** (`AUD-20`) karena runtime saat ini masih terjaga oleh *fallback* raw SQL. |
| `sec-api` (`#10`) | Item `payloadHash` terpisah sebagai P3 #20 di samping P1 #1 | **Dideduplikasi**: digabung sepenuhnya ke dalam `AUD-01` (P1) agar tidak terhitung ganda. |

---

## Roadmap Perbaikan Prioritas

### Gelombang 1 — P1 Keamanan, Pool Koneksi, & Integritas Data
1. `AUD-01`: Perbaiki IDOR lintas-tenant, filter `workspaceId`, verifikasi `payloadHash`, dan composite FK pada `canvas_form_submissions`.
2. `AUD-02`: Amankan URL VPS STT (wajib `https:` di prod, blokir IP privat/metadata, `redirect: "error"`, rate limit probe).
3. `AUD-03`: Hilangkan risiko *self-deadlock* pool di `POST /api/agent/stream` dengan meneruskan `tx` ke `getLimits` dan `getUsageSummary`.
4. `AUD-04`: Refactor `upsertProductsFromSalesRows` menjadi batch `onConflictDoUpdate` di dalam memori terlebih dahulu.
5. `AUD-05`: Tambahkan `AbortSignal` dan `reader.cancel()` pada `streamAgentSse` + cleanup `AbortController` di `WorkspaceContext`.
6. `AUD-06`: Pasang security headers dan CSP pada `next.config.ts` / proxy.

### Gelombang 2 — P1 Aksesibilitas & UI Kritis
1. `AUD-07`: Pulihkan indikator fokus keyboard solid (≥3:1) dan kecualikan tombol *back-to-top* tersembunyi dari urutan tab.
2. `AUD-08`: Sesuaikan token warna CTA, error, placeholder, dan border interaktif agar memenuhi WCAG 1.4.3 / 1.4.11.
3. `AUD-09`: Tambahkan guard IME (`isComposing || keyCode === 229`) pada 5 handler `Enter`.
4. `AUD-10`: Lengkapi label programatik dan perbaiki asosiasi `htmlFor`/checkbox ganda.
5. `AUD-11`: Perbaiki fokus kembali, `aria-labelledby`, semantik drawer `AuditPanel`, dan `closedby="any"` + fallback backdrop Safari.
6. `AUD-12`: Perbesar *touch target* < 24px dan perbaiki sizing responsif `ConnectionDialog` pada 390px.

### Gelombang 3 — P2 Reliabilitas, DB, Performa, & Cakupan Tes
1. Hardening API & AI: `AUD-13` (batas body/timeout/abort stream), `AUD-14` (rate limit & cek ukuran sebelum buffer), `AUD-15` (anti zip-bomb XLSX/CSV), `AUD-16` (gerbang approval `save_recipe`), `AUD-17` (isolasi snapshot dari `SystemMessage`), `AUD-18` (TLS verify checkpointer), `AUD-19` (parse JSON aman `workspace/connections`).
2. DB & Bundle: `AUD-20` (selaraskan skema/snapshot Drizzle & hapus `frameBase`), `AUD-21` (anggaran pool & `SET LOCAL statement_timeout`), `AUD-22` (konsistensi snapshot & efisiensi `confirmFileMapping`), `AUD-23` (paginasi/batas query), `AUD-24` (indeks FK + GIN `source_file_ids`), `AUD-25` (tree-shake `Chart.js` + `next/dynamic`).
3. Tes & UI/UX Major: `AUD-26` (CI Postgres untuk 4 tes skip + test 7 API route), `AUD-27` (semantik tabel & scroll region), `AUD-28` (menu/accordion/tablist/drag-only/disclosure), `AUD-29` (`useCanvasShortcuts` + `"use client"`), `AUD-30` (`prefers-reduced-motion`, `transition-all`, scrollbar, `ScrollReveal`, `Image`).

### Gelombang 4 — P3 Hardening & Hygiene
1. Keamanan/reliabilitas minor (`AUD-31` s/d `AUD-41`), termasuk pembersihan `model` dari event SSE `run_started`, sanitasi response `supabase/health`, dan lifecycle `DELETE /api/threads/[threadId]`.
2. Kebersihan arsitektur & tipe data (`AUD-42` s/d `AUD-45`), termasuk `import "server-only"`, pemisahan `store.ts` dari barrel produksi, batching minor, dan pengurangan `as unknown as` (20) / pemecahan modul >1k LOC.
3. Polish UI/CSS (`AUD-46` s/d `AUD-55`), termasuk sinkronisasi `--font-manrope` di `workspace.css`, `color-scheme`/`forced-colors`, `alt=""` logo duplikat, `useId()` SVG marker, dan penghapusan `sidebarMessageListt.tsx`.
4. Opsional pasca-upgrade: setelah `main/tsconfig.json` menaikkan `target` ke `ES2023+`, rapikan 10 pola salin-array yang saat ini ditolak sebagai *false positive*.

---

## Status Remediasi & Verifikasi (`AUD-01` s/d `AUD-55`)

Remediasi selesai dijalankan pada working tree `main/` (branch `testing-app`), diverifikasi melalui gate otomatis penuh, penerapan migrasi live Supabase `0014_audit_hardening.sql`, build produksi, live HTTP smoke/security probes, dan pemindaian ulang `legacy-scan`.

### Hasil Gate Otomatis & Verifikasi Live (`2027-01-02` WIB)

| Gate / Pemeriksaan | Hasil | Detail Aktual |
|---|---|---|
| `npx.cmd tsc --noEmit` | **PASS** | `exit 0` (0 error setelah penambahan `"IDEMPOTENCY_CONFLICT"` pada `ApiErrorCode` di `main/lib/api-error.ts`) |
| `npm.cmd run lint` | **PASS** | `exit 0` (0 error, 0 warning) |
| `npm.cmd run test` | **PASS** | `34 passed \| 1 skipped (35)` file · `196 passed \| 4 skipped (200)` test (+18 test baru: `api-routes.test.ts` 10 & `security-regressions.test.ts` 8; 4 skip butuh `ATHENA_LOCAL_DB_TEST=1`) |
| `npm.cmd run db:check` | **PASS** | `exit 0` (`Everything's fine`) |
| Migrasi `0014_audit_hardening.sql` (live Supabase) | **PASS** | Diterapkan dalam transaksi (`BEGIN`/`COMMIT`): `2/2` constraint (`canvas_forms_workspace_id_id_key(u)`, `canvas_form_submissions_workspace_form_fk(f)`) dan `11/11` index terkonfirmasi (`canvas_form_submissions_workspace_form_idempotency_idx`, 9 FK btree index, `datasets_source_file_ids_gin_idx`) |
| Cek RLS Supabase (`check-rls.mts`) | **PASS** | `Public tables: 37, RLS enabled: 37, missing: []` |
| `npm.cmd run build` | **PASS** | `exit 0` (`25/25` route prerendered/dynamic; 1 warning non-blocking Turbopack pada `lib/agent/checkpointer.ts:21` terkait `readFileSync(raw, "utf8")`) |
| Live HTTP Smoke & Security Probes (`next start -p 3099 -H 127.0.0.1`) | **PASS** | `21/22` pass di skrip awal + verifikasi ulang `AUD-19`: `GET /` memuat 6/6 security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`, `Content-Security-Policy`); `GET /api/supabase/health` `200` tanpa `host`/raw error (`keys=["status","configured","authHealthy","authenticated"]`); `GET /api/agent` tanpa `model`; `POST /api/workspace` dengan `sec-fetch-site: cross-site` `403`; `POST /api/workspace/connections` JSON rusak mengembalikan `401 UNAUTHENTICATED` saat tanpa `Origin` atau `Origin: http://localhost:3099` (tanpa `500`; `400 INVALID_JSON` terverifikasi di `api-routes.test.ts`), dan `403` saat `Origin: http://127.0.0.1:3099` atau `https://evil.example` |
| `legacy-scan main --json` | **PASS** | `scannedFileCount: 298`, `activeGuideCount: 38`, `activeRuleCount: 52`, `skippedDocsAndTestsCount: 35`: **0 temuan IME tersisa** (hanya 10 item `js/copying-array-methods` yang sebelumnya ditolak sebagai *false positive* di bawah `target: ES2017`) |
| Scan `transition-all` (`components/`, `app/`) | **PASS** | `0` kemunculan tersisa |

> [!NOTE]
> **Catatan migrasi `0014_audit_hardening`**: Migrasi telah terdaftar di `main/drizzle/meta/_journal.json` (`when: 1798822232991`) dan diterapkan live ke Supabase tanpa menghapus data pengguna. Seluruh 37 tabel `public` tetap berstatus RLS aktif.

### Matriks Status `AUD-01` s/d `AUD-55`

| ID | Sev | Status | Ringkasan Perbaikan / Catatan |
|---|---|---|---|
| `AUD-01` | P1 | **Fixed** | `forms.ts` memverifikasi kepemilikan `canvasForms` sebelum lookup idempotensi, filter `workspaceId`, bandingkan `payloadHash` (`IDEMPOTENCY_CONFLICT` 409), composite FK + unique index diterapkan di `0014_audit_hardening.sql` |
| `AUD-02` | P1 | **Fixed** | `validateSttUrlSafety` (HTTPS prod kecuali `STT_ALLOW_PRIVATE_HOSTS=true`, blokir kredensial/loopback/RFC1918/CGNAT/link-local/metadata/IPv6-ULA/NAT64 + DNS check), `redirect: "error"`, blokir HTTP Bearer di prod, rate limit 10 probe/mnt pada `testSttConnectionAction` (DNS dilewati hanya bila mock `fetchImpl` disuntikkan di test) |
| `AUD-03` | P1 | **Fixed** | `getLimits`, `getUsageSummary`, dan `createDbQuotaManager` menerima `db?: DbOrTx`; route agent/stream membungkus kuota + `startAgentRun` dalam satu `db.transaction` |
| `AUD-04` | P1 | **Fixed** | `upsertProductsFromSalesRows` deduplikasi in-memory lalu batched `onConflictDoNothing` + `onConflictDoUpdate` (menjaga HPP & `previousPrice`) |
| `AUD-05` | P1 | **Fixed** | `streamAgentSse` menerima `AbortSignal` + `reader.cancel()`; `WorkspaceContext` mengelola `streamAbortRef` (abort saat restart, `selectThread`, `createThread`, unmount) |
| `AUD-06` | P1 | **Fixed** | `next.config.ts` `headers()` menyetel 6 security header termasuk HSTS dan CSP (`'unsafe-eval'` hanya non-production); terverifikasi live di `GET /` |
| `AUD-07` | P1 | **Fixed** | Outline fokus solid `focus-visible:outline-2` pada auth, welcome search, widget, dialog action, `FrameActions`; tombol *back-to-top* `ScrollChrome` digate `tabIndex`/`aria-hidden` |
| `AUD-08` | P1 | **Fixed** | Penyesuaian token warna WCAG AA/3:1 (`--ink-muted: #5f6874`, `--positive: #13734d`, `--line-strong: #8994a3`, CTA `#2868D7`/`#1f56b8`, error `text-red-700`, placeholder `#5f6874`, border `#7d8794`) |
| `AUD-09` | P1 | **Fixed** | Guard IME `isComposing \|\| keyCode === 229` pada 5 handler `Enter` (`InputFieldWidget`, `SidebarComposer`, `ChatComposer`, `QuestionCard`, `WelcomeComposer`); 0 temuan IME di `legacy-scan` |
| `AUD-10` | P1 | **Fixed** | Label programatik, `htmlFor`/`id` valid, `<form>` + `type="submit"` pada composer/card/widget, `role="textbox"` + `aria-labelledby` read-only, checkbox tunggal `<label>` |
| `AUD-11` | P1 | **Fixed** | `AuditPanel` (`aria-modal`, `aria-labelledby`, fokus masuk/kembali, Escape/backdrop); `AthenaBrandMenu` simpan `triggerRef`; `AccountDialog`/`ConnectionDialog`/`WorkspaceWelcome` `closedby="any"` + fallback backdrop Safari; hapus `aria-modal`/`Escape` redundan di `<dialog>` native |
| `AUD-12` | P1 | **Fixed** | Target sentuh dinaikkan (`max-md:min-h-11 max-md:min-w-11` / `h-11 w-11 sm:h-9 sm:w-9`); `ConnectionDialog` responsif `max-w-[calc(100%-1.5rem)] max-h-[calc(100dvh-1.5rem)] overflow-y-auto` + padding tombol `Batal` |
| `AUD-13` | P2 | **Fixed** | Batas body 64 KB (`readJsonBodyWithLimit`), `message.max(8000)`, transaksi kuota+`startAgentRun`, `RUN_TIMEOUT_MS` + `request.signal` via `AbortController` hingga `streamModelTurn`/`graph.invoke` |
| `AUD-14` | P2 | **Fixed** | Rate limit per user (`files`: 30/mnt, `voice/transcribe`: 20/mnt) dan validasi `Content-Length`/`fileEntry.size` sebelum `arrayBuffer()` |
| `AUD-15` | P2 | **Fixed** | `inspectZipLimits` (max 25 MB uncompressed, 200 entry, tolak ZIP64) sebelum `xlsx.load`, batas iterasi baris/kolom XLSX, dan streaming `parseCsvBounded` |
| `AUD-16` | P2 | **Fixed** | `save_recipe` mewajibkan approval untuk resep yang sudah ada (case-insensitive) tanpa bergantung `overwrite`; `recipes.ts` memakai `lower(name)` |
| `AUD-17` | P2 | **Fixed** | `SystemMessage(SYSTEM_PROMPT)` statis; snapshot dinamis dan `state.plan` diisolasi di `HumanMessage` `<untrusted_workspace_context>` |
| `AUD-18` | P2 | **Partial (Mitigated)** | `checkpointer.ts` mendukung `DATABASE_CA_CERT`/`PGSSLROOTCERT` (`rejectUnauthorized: true`) dan mempertahankan `sslmode=verify-full\|verify-ca` ketat; fallback Supavisor tetap tersedia dengan warning prod sekali bila CA env belum diset |
| `AUD-19` | P2 | **Fixed** | `POST /api/workspace/connections` memakai `readJsonBodyWithLimit` (64 KB, `400 INVALID_JSON`); terverifikasi unit test & live (tidak pernah `500`) |
| `AUD-20` | P2 | **Fixed** | `archivedUsage` & `chatCleanup` didefinisikan di skema Drizzle & diekspor; `CanvasRow` meng-infer `canvases` (`CanvasBaseRow` dipertahankan untuk test pre-0011); `db:check` 0 warning |
| `AUD-21` | P2 | **Fixed** | Hapus startup `statement_timeout` dari `lib/db/client.ts` dan `checkpointer.ts`; turunkan `pg.Pool` checkpointer menjadi `max: 3` |
| `AUD-22` | P2 | **Fixed** | `loadWorkspaceData` + `loadBoundDatasetsForComponents` dalam satu RR read-only tx; `applyColumnMappingService` memakai satu query `selectDistinct` leftJoin |
| `AUD-23` | P2 | **Fixed** | `listAdminUsers` mengganti lateral join dengan `GROUP BY user_id` + `limit`/`offset` (100/0); default limit pada `listAuditLogsByWorkspace` (200), `listThreadMessages` (500), `loadDatasetsRowsByIds` (5000/dataset via `row_number()`) |
| `AUD-24` | P2 | **Fixed** | 9 indeks FK btree + GIN `datasets_source_file_ids_gin_idx` dideklarasikan di skema dan diterapkan live lewat `0014_audit_hardening.sql` |
| `AUD-25` | P2 | **Partial (Mitigated)** | `ChartJsChart.tsx` tree-shaken `Chart.register(...)`, `registry.ts` bertipe `WidgetPropsMap`; lazy-loading `next/dynamic` dan pemisahan `decimal.js` klien belum dilakukan (deferred) |
| `AUD-26` | P2 | **Partial (Mitigated)** | Menambah `api-routes.test.ts` (10 test) & `security-regressions.test.ts` (8 test); 4 tes lokal masih di-skip tanpa `ATHENA_LOCAL_DB_TEST=1` / job CI Postgres ephemeral |
| `AUD-27` | P2 | **Fixed** | `DataTable`, `PivotTableWidget`, dan 5 tabel admin menambahkan `<caption>`, `scope="col"`, scroll region `role="region" tabIndex={0}`, serta `aria-sort`/live `role="status"`/`Intl.Collator` pada `DataTable` |
| `AUD-28` | P2 | **Fixed** | Keyboard ARIA lengkap pada `AthenaBrandMenu`, `FaqSection` (`inert` + `aria-controls`/`aria-labelledby`), `ResponsiveLayout` (`tablist`/`tab`), `DragPort` (`role="button"` + Enter/Space), `ThreadList` (`focus-within`), `SidebarMessageList` (`aria-expanded`), `UploadDropzone` (`progressbar`/`alert`), `ConnectionDialog` (`fail("")` + fallback label) |
| `AUD-29` | P2 | **Fixed** | `useCanvasShortcuts` mengecualikan kontrol interaktif/modifier dan mereset tool `hand` saat `window.blur`; tambah `"use client";` di `ConnectionDialog.tsx` |
| `AUD-30` | P2 | **Fixed** | `prefers-reduced-motion` pada `ScrollChrome`/`SidebarMessageList`; CSS `animation-timeline: scroll()` + fallback JS; 0 `transition-all` tersisa; `.athena-scrollbar` + webkit fallback; `ScrollReveal` SSR-visible; hapus `unoptimized` di `AboutTeamSection`; hapus `priority` logo kecil |
| `AUD-31` | P3 | **Fixed** | Field `model` dihapus dari event SSE `run_started` |
| `AUD-32` | P3 | **Fixed** | `GET /api/supabase/health` tidak lagi membocorkan `host` atau `err.message` mentah (terverifikasi live) |
| `AUD-33` | P3 | **Fixed** | `DELETE /api/threads/[threadId]` menolak `409 RUN_IN_PROGRESS` transaksional dan memanggil `clearThreadQueryCache` + `getCheckpointer().deleteThread` best-effort |
| `AUD-34` | P3 | **Fixed** | `chat_cleanup` di `DELETE /api/me/account` memakai claim atomik `FOR UPDATE SKIP LOCKED RETURNING`, batch `storage.remove`, dan requeue error sementara tanpa `500` pasca-commit |
| `AUD-35` | P3 | **Partial (Mitigated)** | `checkSameOrigin` menolak `Sec-Fetch-Site: cross-site` dan memeriksa fallback `Referer`; pada `next start -H 127.0.0.1`, perbandingan terhadap `request.url` (`localhost:3099`) tetap butuh konfigurasi host/proxy yang sesuai di produksi |
| `AUD-36` | P3 | **Fixed** | `POST /api/threads` menolak akun nonaktif dengan `403 ACCOUNT_INACTIVE` |
| `AUD-37` | P3 | **Fixed** | `lib/replay/service.ts` memfilter revisi kanvas hanya milik `threadId` yang diminta |
| `AUD-38` | P3 | **Fixed** | `addComponentService`/`updateComponentService` memverifikasi `datasetId` milik `params.workspaceId` |
| `AUD-39` | P3 | **Fixed** | Error non-timeout saat stream merekonsiliasi pemakaian token parsial alih-alih melepaskan reservasi ke `0` |
| `AUD-40` | P3 | **Fixed** | `hasValidAudioMagicBytes` memeriksa 12 byte awal upload audio (WebM/EBML, Ogg, WAV, FLAC, MP3, MP4/M4A) sebelum memanggil STT |
| `AUD-41` | P3 | **Fixed** | `neutralizeFormulaCell` diekspor ulang di `lib/db/services/ingest.ts` dan `lib/analysis/files.ts` (+ regression test); siap dipakai saat rute ekspor CSV ditambahkan |
| `AUD-42` | P3 | **Fixed** | Paket `server-only` dipasang; `import "server-only";` ditambahkan ke `client.ts`, `stt-settings.ts`, `admin.ts`, `crypto.ts` + alias Vitest & `--conditions=react-server` di script DB |
| `AUD-43` | P3 | **Fixed** | Re-export `./store` di `lib/analysis/index.ts` dipersempit hanya ke `seedDefaultSuggestedActions` dan `seedDemoWorkspace` |
| `AUD-44` | P3 | **Fixed** | Batch insert `datasetRows` di `forms.ts` & `refresh.ts`, batch `storage.remove`, dan pengelompokan `Map` untuk `visibleFormInputRows` di `workspaces.ts` |
| `AUD-45` | P3 | **Partial (Mitigated)** | `ComponentType<any>` di `registry.ts` diganti `WidgetPropsMap` bertipe dan beberapa `as unknown as` dihapus; pemecahan 7 modul >1k LOC belum dilakukan (deferred) |
| `AUD-46` | P3 | **Fixed** | `app/workspace/workspace.css` memakai `var(--font-sans)` dan menghapus override lokal redundan |
| `AUD-47` | P3 | **Fixed** | `app/globals.css` menambahkan `color-scheme: light` dan aturan `@media (forced-colors: active)` |
| `AUD-48` | P3 | **Fixed** | Marker chevron `<details>` di `AccountDialog.tsx` dipindahkan berdampingan dengan label summary |
| `AUD-49` | P3 | **Fixed** | Fetch `/api/me/account` di `AccountDialog` & `AthenaBrandMenu` memakai `AbortController` dan cache `nameLoadedRef` |
| `AUD-50` | P3 | **Fixed** | Logo dekoratif berdampingan teks brand di `Navbar.tsx` dan `Footer.tsx` diubah menjadi `alt=""` |
| `AUD-51` | P3 | **Fixed** | Ukuran error lampiran/suara di `SidebarComposer.tsx` dinaikkan ke `text-xs` dengan `aria-describedby` |
| `AUD-52` | P3 | **Fixed** | SVG `<marker>` di `ConnectorLayer.tsx` memakai ID unik `useId()` |
| `AUD-53` | P3 | **Fixed** | `useEnteringIds` di `MultiFrameBoard.tsx` membersihkan timer saat `idsKey` berubah |
| `AUD-54` | P3 | **Fixed** | Menambahkan `type="button"` eksplisit pada `WorkspaceHeader.tsx` dan `CanvasChatSidebar.tsx` |
| `AUD-55` | P3 | **Fixed** | File typo `components/Sidebar/sidebarMessageListt.tsx` dihapus dan referensi di `ShowcaseClient.tsx:2208` diperbarui |

### Sisa Caveat & Tindak Lanjut Opsional
1. **Turbopack warning**: `./lib/agent/checkpointer.ts:21` memicu warning tracing karena `readFileSync(raw, "utf8")` saat membaca path `DATABASE_CA_CERT`/`PGSSLROOTCERT`. Pertimbangkan `/*turbopackIgnore: true*/` atau membatasi input ke PEM inline pada deploy serverless.
2. **TLS Checkpointer produksi (`AUD-18`)**: Setel `DATABASE_CA_CERT` (PEM CA Supabase) atau `sslmode=verify-full` di environment produksi agar verifikasi sertifikat selalu aktif.
3. **CI Postgres (`AUD-26`)**: Tambahkan job CI Postgres ephemeral untuk menjalankan 4 test yang ter-gate `ATHENA_LOCAL_DB_TEST=1`.
4. **Optimasi lanjutan (`AUD-25`, `AUD-45`)**: Lazy-load widget berat via `next/dynamic` dan pecah bertahap 7 modul >1k LOC bila diperlukan.
5. **Host reverse proxy (`AUD-35`)**: Pastikan `request.url` / host proxy konsisten dengan `Origin` klien di produksi agar `checkSameOrigin` tidak menolak traffic sah lintas alias lokal/host.
