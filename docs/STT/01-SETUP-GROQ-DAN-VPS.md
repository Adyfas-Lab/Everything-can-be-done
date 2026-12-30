# 01 — Setup Groq API & VPS Whisper (boxd)

Panduan menyiapkan dua mesin STT yang dipakai fitur suara Athena. Cukup dilakukan sekali per environment.

- **Jalur utama (Groq)** — API hosted, cepat, gratis dengan kuota harian.
- **Jalur cadangan (VPS boxd)** — Whisper self-hosted, dipakai otomatis saat Groq gagal/limit.

## 1. Setup Groq API (jalur utama)

1. Buka [console.groq.com](https://console.groq.com), daftar/masuk.
2. Masuk ke **API Keys** → **Create API Key**. Beri nama, mis. `athena-stt`.
3. Salin key (`gsk_...`). **Hanya ditampilkan sekali.**
4. Simpan sebagai `API_STT_GROQ` di `.env.local` atau tempel lewat halaman admin `/admin/stt` (lihat [02](./02-BACKEND-FALLBACK-DAN-PENGATURAN.md)).

### Detail endpoint Groq

- URL: `https://api.groq.com/openai/v1/audio/transcriptions`
- Method: `POST multipart/form-data`
- Header: `Authorization: Bearer <API_STT_GROQ>`
- Field: `file` (audio), `model=whisper-large-v3-turbo`, opsional `language` (`id`/`en`), opsional `prompt` (glossary), `response_format=json`.
- Model default: **`whisper-large-v3-turbo`** (OpenAI-compatible).
- Free tier punya rate limit per menit/hari; saat kena `429`, adapter otomatis pindah ke VPS.

### Cek cepat dengan curl

```bash
curl -sS https://api.groq.com/openai/v1/audio/transcriptions \
  -H "Authorization: Bearer $API_STT_GROQ" \
  -F "model=whisper-large-v3-turbo" \
  -F "response_format=json" \
  -F "file=@contoh.webm"
```

Respons sukses: `{"text":"..."}`.

## 2. Setup VPS Whisper di boxd (jalur cadangan)

> **Penting soal "gratis":** boxd memberi **kredit trial $5** (one-time, tanpa kartu) dan batas 2 mesin untuk free tier. Ini **bukan hosting gratis selamanya**. Karena itu VPS dipakai sebagai cadangan dengan **auto-hibernate agresif** supaya biaya mendekati nol saat tidak dipakai, dan Plan B (Groq) tetap jadi jalur utama.

### 2.1 Prasyarat

- CLI `boxd` sudah terpasang & login (`boxd auth --json` menampilkan nama org). Di mesin ini: `~/.local/bin/boxd`, versi `0.3.14`.
- Mesin yang sudah ada (`dark-tree-55f95c`) adalah **box agent** — **jangan** dipakai/diubah untuk STT. Buat mesin terpisah agar tidak saling mengganggu.

### 2.2 Buat VM khusus STT

Region `fra` (sama dengan mesin sekarang). Mulai dari **2 vCPU / 8 GiB**; resize ke 4/16 hanya bila benchmark menunjukkan kurang.

```bash
# Nama contoh: athena-stt. Size 2 vCPU / 8 GiB.
boxd machine new athena-stt --vcpu 2 --memory 8G --region fra \
  --auto-hibernate-timeout=180 --idle-ignore-outbound=on

# Cek status
boxd machine get athena-stt --json
```

Catatan flag:

| Flag | Nilai yang disarankan | Alasan |
|---|---|---|
| `--auto-hibernate-timeout` | `120`–`300` (detik) | Mesin tidur saat tidak ada request masuk. Bangun = cold start (wake + load model). |
| `--idle-ignore-outbound=on` | `on` | Traffic keluar VM (update, telemetry) **tidak** menghitung aktif, jadi tidak menahan mesin tetap hidup. |
| `--auto-suspend-timeout` | **jangan diset / 0** | Standby tetap menagih RAM; lebih baik hibernate (hanya bayar disk) atau bangun saat request. |
| `--delete-after` | **jangan diset** | Mesin ini layanan persisten; jangan auto-destroy. |

### 2.3 Jalankan Whisper server (Docker + Speaches)

Stack: Docker + [Speaches](https://speaches.ai) (dulu `faster-whisper-server`) yang menyediakan endpoint OpenAI-compatible `/v1/audio/transcriptions` di atas `faster-whisper`/CTranslate2.

Langkah di dalam VM (`boxd machine exec athena-stt -- ...` atau SSH):

1. **Install Docker** bila belum ada (image Ubuntu 24.04 di boxd biasanya sudah menyertakan Docker; cek `docker --version`).
2. **Siapkan folder data & volume model** agar model tidak diunduh ulang tiap restart:
   ```bash
   sudo mkdir -p /srv/whisper/hf-cache
   ```
3. **Jalankan container** (port internal `8000`):
   - Image: `ghcr.io/speaches-ai/speaches:latest-cpu`
   - Env model default: `large-v3-turbo` (varian CTranslate2, mis. `mobiuslabsgmbh/faster-whisper-large-v3-turbo` atau alias `large-v3-turbo` bila tersedia di image).
   - `compute_type=int8`, `cpu_threads` = jumlah vCPU.
   - Mount cache model (`/root/.cache/huggingface`) ke `/srv/whisper/hf-cache`.
   - `--restart unless-stopped`, publish `127.0.0.1:8000:8000` (biar hanya bisa diakses lewat proxy boxd / handler lokal).
4. **Warmup**: kirim satu request pendek atau panggil endpoint model agar model benar-benar di-load ke RAM sebelum dianggap siap. Healthcheck container memakai `GET /health`.
5. **Auth token**: bungkus dengan reverse proxy kecil (Caddy/nginx) atau middleware yang mewajibkan header `Authorization: Bearer <API_STT_VPS>` dan menolak request tanpa token. **Jangan ekspos tanpa token.** Batasi ukuran body (mis. 12 MB) dan durasi audio (≤ 60 dtk) di lapisan ini.

Ringkasan perintah (contoh; sesuaikan nama image/tag dengan rilis terbaru):

```bash
docker run -d --name whisper \
  --restart unless-stopped \
  -p 127.0.0.1:8000:8000 \
  -v /srv/whisper/hf-cache:/root/.cache/huggingface \
  -e WHISPER__MODEL=large-v3-turbo \
  ghcr.io/speaches-ai/speaches:latest-cpu

# Healthcheck
curl -sS http://127.0.0.1:8000/health
```

> Bila API key bawaan Speaches tidak bisa diatur sesuai kebutuhan, pasang **Caddy** di depan port 8000 untuk memeriksa `Authorization: Bearer` lalu proxy ke container. Caddy juga bisa meneruskan ke port 8000 yang di-bind ke localhost.

### 2.4 Ekspos lewat named proxy boxd

Mesin boxd bisa punya **bot protection `on`** (seperti mesin agent yang ada). Proxy default dengan bot protection **menolak** request non-browser (curl/fetch dari server Next.js). Karena itu pakai **named proxy**, yang tidak terkena bot protection:

```bash
boxd machine proxy add stt --vm athena-stt --port 8000
# Hasil: https://stt.athena-stt.boxd.sh  (cek address dengan: boxd machine proxy list --vm athena-stt)
```

- Base URL yang dipakai aplikasi: `API_STT_VPS_URL=https://stt.athena-stt.boxd.sh` (tanpa slash akhir).
- Jangan expose SSH/DB ke publik. Hanya publikasikan port layanan STT (via proxy yang sudah ber-token).
- Simpan `API_STT_VPS` (token acak 32 byte, mis. `openssl rand -hex 32`) di sisi VM (env container/Caddy, file mode `600`) dan di sisi aplikasi (env atau UI admin). Nilainya harus sama.

### 2.5 Jaga biaya

Hibernate = bayar disk saja. Rate akun saat dicek (USD): vCPU `$0.047`/active vCPU-jam, RAM `$0.014`/GiB-jam, disk `$0.000096`/GiB-jam.

- Hidup 24 jam dengan ~3 GiB RAM aktif ≈ `3 × $0.014 × 24 ≈ $1/hari` → kredit $5 habis ±5 hari bila **dibiarkan menyala terus**.
- Dengan auto-hibernate 3 menit dan pemakaian wajar (mis. puluhan voice note pendek/hari), biaya hanya beberapa sen per hari; kredit $5 bertahan berminggu-minggu.
- Pantau berkala:
  ```bash
  boxd manage usage --json
  boxd manage billing activity --json
  ```
- Jangan biarkan `auto_suspend` aktif (RAM tetap ditagih saat standby).

### 2.6 Benchmark sebelum dipakai produksi

Ukur di 2 vCPU:

1. **Wake dari hibernate** + load model (request pertama setelah idle) — catat detiknya.
2. **Latensi** untuk audio 5 dtk, 15 dtk, 30 dtk.
3. **RAM terpakai** (`free -h`) saat model termuat.
4. **Kualitas**: 20–30 klip (10 Indonesia murni, 5 Inggris murni, 10 campur, termasuk angka & istilah bisnis).

Gate keputusan:

- Jika audio 15 dtk butuh **≤ 10–15 dtk** → 2 vCPU cukup.
- Jika lebih lambat → resize ke **4 vCPU / 16 GiB**:
  ```bash
  boxd machine resize athena-stt --vcpu 4 --memory 16G -y
  ```
  (running: reboot; sesi exec/SSH putus). Ukur ulang. Jika masih lambat, andalkan Groq sebagai jalur utama dan VPS sebagai cadangan saja.

### 2.7 Troubleshooting VPS

| Gejala | Penyebab & solusi |
|---|---|
| Request dari Next.js dapat 403/HTML bot-protection | Masih lewat proxy default. Pakai named proxy (`stt.<vm>.boxd.sh`) dan pastikan `API_STT_VPS_URL` memakai host itu. |
| Request pertama sangat lama | Mesin sedang wake dari hibernate + load model. Timeout VPS di adapter diset lebih panjang (±60 dtk). |
| `401` dari VPS | Token `API_STT_VPS` tidak sama dengan yang dipasang di VM. |
| `connection refused` setelah hibernate | Container belum selesai start. Cek `docker ps`, `docker logs whisper`, `/health`. |
| RAM penuh / OOM | Naikkan size ke 4/16 atau turunkan `cpu_threads`/gunakan `int8`. |
| Model diunduh ulang tiap start | Volume cache Hugging Face belum ter-mount. |
| Biaya naik lebih cepat | Ada traffic keluar yang menahan mesin aktif (`--idle-ignore-outbound=on`), atau auto-suspend aktif. Cek `boxd manage usage --json`. |

## 3. Isi `.env.local` / dashboard Vercel

```dotenv
API_STT_GROQ=gsk_xxxxxxxxxxxxxxxx
API_STT_VPS=token-acak-panjang-dari-vps
API_STT_VPS_URL=https://stt.athena-stt.boxd.sh
STT_SETTINGS_SECRET=hasil-openssl-rand-base64-32
```

- `STT_SETTINGS_SECRET` dibuat dengan `openssl rand -base64 32`. Jangan diganti setelah ada key tersimpan di DB — key lama tidak bisa didekripsi.
- Di Vercel: set keempat variabel di **Project Settings → Environment Variables** (Production + Preview bila perlu), lalu redeploy.
- Di lokal: cukup di `main/.env.local`; restart `npm run dev` setelah mengubah env.

## 4. Cek kesiapan sebelum lanjut ke backend

- [ ] `API_STT_GROQ` terisi dan curl ke Groq mengembalikan `{"text": "..."}`.
- [ ] VM `athena-stt` hidup, container `whisper` sehat (`/health`), token auth aktif.
- [ ] Named proxy `stt.<vm>.boxd.sh` bisa diakses dari luar dengan `Authorization: Bearer <API_STT_VPS>`.
- [ ] `API_STT_VPS_URL` memakai host named proxy tanpa slash akhir.
- [ ] `STT_SETTINGS_SECRET` terisi untuk environment yang memakai UI admin.
- [ ] Auto-hibernate + `idle-ignore-outbound=on` terpasang; `auto_suspend` mati.
- [ ] Benchmark 2 vCPU tercatat (wake, latensi 5/15/30 dtk, RAM).
