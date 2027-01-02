import { io } from "next/cache";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { getAdminContext } from "@/lib/auth/admin";
import { getSttSettingsMasked } from "@/lib/db/services/stt-settings";
import { isValidSettingsSecret } from "@/lib/voice/crypto";
import { SttSettingsForm } from "./SttSettingsForm";

function formatDateTimeWib(iso: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

async function SttSettingsContent() {
  await io();
  const ctx = await getAdminContext();
  if (!ctx.ok) {
    if (ctx.reason === "mfa" || ctx.reason === "expired") redirect("/auth/admin-mfa");
    if (ctx.reason === "unauthenticated") {
      redirect("/auth/login?next=/admin/stt");
    }
    notFound();
  }

  const settings = await getSttSettingsMasked();
  const secretReady = isValidSettingsSecret(process.env.STT_SETTINGS_SECRET);

  return (
    <div className="space-y-8">
      <div className="space-y-2 border-b border-[#e2e8f0] pb-5">
        <h1 className="text-2xl font-semibold tracking-tight text-[#18181b]">
          Pengaturan Suara (STT)
        </h1>
        <p className="max-w-3xl text-sm leading-relaxed text-[#52525b]">
          Atur API key Groq dan VPS Whisper untuk fitur suara jadi teks. Urutan
          fallback: Groq lebih dulu, lalu VPS. Bila keduanya gagal, tombol mic
          dinonaktifkan sementara dan pengguna tetap bisa mengetik.
        </p>
        {settings.updatedAt && (
          <p className="text-xs text-[#52525b]">
            Terakhir diperbarui: {formatDateTimeWib(settings.updatedAt)} WIB
          </p>
        )}
      </div>

      <SttSettingsForm settings={settings} secretReady={secretReady} />
    </div>
  );
}

export default function AdminSttPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-md border border-[#e2e8f0] bg-white p-6 text-sm text-[#52525b]">
          Memuat pengaturan suara...
        </div>
      }
    >
      <SttSettingsContent />
    </Suspense>
  );
}
