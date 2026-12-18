# Athena

**AI yang membantu memahami data bisnis, menemukan masalah, dan menyiapkan keputusan yang tetap dikendalikan manusia.**

Athena adalah agen AI untuk penjual online: ia membaca file penjualan, menghitung estimasi laba lewat tool, mencocokkannya dengan dana yang benar-benar cair (file income), menemukan selisih beserta penyebabnya, lalu mengusulkan tindakan yang baru dijalankan setelah penjual menyetujui.

**Prinsip:** AI mengusulkan, kode menjaga, manusia memutuskan.

## Dokumentasi

| Dokumen | Isi |
|---|---|
| [docs/PRD.md](./docs/PRD.md) | Masalah, target pengguna, ruang lingkup MVP, kebutuhan fungsional, aturan HITL, metrik, timeline, risiko |
| [docs/MEKANISME-SISTEM.md](./docs/MEKANISME-SISTEM.md) | Cara kerja lengkap dari unggah sampai selesai, contoh angka utuh, self-check, audit & undo |
| [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) | Arsitektur sistem, tech stack TypeScript end-to-end + LangGraph TS, data model, API/SSE, deployment |
| [docs/README.md](./docs/README.md) | Indeks dokumen dan hal yang perlu dikonfirmasi sebelum coding |

## Stack

TypeScript end-to-end: Next.js/React di web, Node.js + Fastify di API, LangGraph versi TypeScript (`@langchain/langgraph`) + checkpointer PostgreSQL, DeepSeek API (`@langchain/openai`), Zod, Drizzle ORM + Supabase Postgres/Storage/Auth, `decimal.js`, `csv-parse`, `exceljs`, Recharts, Vitest, Playwright.
