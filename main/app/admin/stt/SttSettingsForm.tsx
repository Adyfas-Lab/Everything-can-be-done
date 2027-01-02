"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import type {
  SttSettingsMasked,
  SttSettingsSource,
} from "@/lib/db/services/stt-settings";
import {
  saveSttSettingsAction,
  testSttConnectionAction,
  type SaveSttSettingsState,
  type TestSttConnectionState,
} from "./actions";

const PROVIDER_LABELS: Record<"groq" | "vps", string> = {
  groq: "Groq",
  vps: "VPS Whisper",
};

function sourceLabel(source: SttSettingsSource): string {
  if (source === "db") return "Tersimpan (DB)";
  if (source === "env") return "Dari env";
  return "Belum diset";
}

function badgeClass(source: SttSettingsSource): string {
  if (source === "db") {
    return "border-[#99f6e4] bg-[#f0fdfa] text-[#1d4ed8]";
  }
  if (source === "env") {
    return "border-[#bfdbfe] bg-[#eff6ff] text-[#1e40af]";
  }
  return "border-[#e2e8f0] bg-[#f8fafc] text-[#52525b]";
}

function SaveButton({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending || disabled}
      className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-[#2563eb] px-5 text-sm font-medium text-white transition-colors hover:bg-[#1d4ed8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563eb] disabled:cursor-not-allowed disabled:opacity-60"
    >
      {pending ? "Menyimpan..." : "Simpan"}
    </button>
  );
}

function TestButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-[#cbd5e1] bg-white px-4 text-sm font-medium text-[#18181b] transition-colors hover:bg-[#f8fafc] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563eb] disabled:cursor-not-allowed disabled:opacity-60"
    >
      {pending ? "Menguji koneksi..." : "Tes koneksi"}
    </button>
  );
}

const inputClass =
  "mt-1.5 min-h-[44px] w-full rounded-md border border-[#cbd5e1] bg-white px-3 text-sm text-[#18181b] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#2563eb]";

export function SttSettingsForm({
  settings,
  secretReady,
}: {
  settings: SttSettingsMasked;
  secretReady: boolean;
}) {
  const [saveState, saveAction] = useActionState<
    SaveSttSettingsState | null,
    FormData
  >(saveSttSettingsAction, null);
  const [testState, testAction] = useActionState<
    TestSttConnectionState | null,
    FormData
  >(testSttConnectionAction, null);

  const fieldErrors =
    saveState && !saveState.ok ? (saveState.fieldErrors ?? {}) : {};

  const groqPreview = settings.groq.preview;
  const vpsPreview = settings.vps.preview;

  return (
    <div className="space-y-6">
      {!secretReady && (
        <div
          role="status"
          className="rounded-md border border-[#fde68a] bg-[#fffbeb] px-4 py-3 text-sm leading-relaxed text-[#92400e]"
        >
          <span className="font-medium">
            STT_SETTINGS_SECRET belum valid di server.
          </span>{" "}
          Penyimpanan dari halaman ini dinonaktifkan. Variabel env{" "}
          <code>API_STT_GROQ</code>, <code>API_STT_VPS</code>, dan{" "}
          <code>API_STT_VPS_URL</code> tetap dipakai untuk transkripsi.
        </div>
      )}

      <form
        action={saveAction}
        className="space-y-5 rounded-md border border-[#e2e8f0] bg-white p-5 sm:p-6"
        noValidate
      >
        <div>
          <h2 className="text-base font-semibold text-[#18181b]">
            Kunci API STT
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-[#52525b]">
            Kunci disimpan terenkripsi di database dan tidak pernah ditampilkan
            ulang. Biarkan field kosong bila tidak ingin mengganti nilai yang
            sudah ada.
          </p>
        </div>

        {saveState && saveState.ok && (
          <div
            role="status"
            className="rounded-md border border-[#99f6e4] bg-[#f0fdfa] px-4 py-3 text-sm font-medium text-[#1d4ed8]"
          >
            {saveState.message}
          </div>
        )}

        {saveState && !saveState.ok && (
          <div
            role="alert"
            className="rounded-md border border-[#fecaca] bg-[#fef2f2] px-4 py-3 text-sm text-[#991b1b]"
          >
            {saveState.error}
          </div>
        )}

        <div className="space-y-4">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="groqApiKey"
                className="block text-sm font-medium text-[#18181b]"
              >
                API key Groq (API_STT_GROQ)
              </label>
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${badgeClass(settings.groq.source)}`}
              >
                {sourceLabel(settings.groq.source)}
                {groqPreview ? ` · ${groqPreview}` : ""}
              </span>
            </div>
            <input
              id="groqApiKey"
              name="groqApiKey"
              type="password"
              autoComplete="off"
              spellCheck={false}
              placeholder={settings.groq.configured ? "••••••••" : "gsk_..."}
              aria-invalid={Boolean(fieldErrors.groqApiKey)}
              aria-describedby={
                fieldErrors.groqApiKey ? "err-groqApiKey" : undefined
              }
              className={inputClass}
            />
            {fieldErrors.groqApiKey && (
              <p id="err-groqApiKey" className="mt-1 text-xs text-[#991b1b]">
                {fieldErrors.groqApiKey}
              </p>
            )}
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="vpsApiKey"
                className="block text-sm font-medium text-[#18181b]"
              >
                API key VPS (API_STT_VPS)
              </label>
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${badgeClass(settings.vps.source)}`}
              >
                {sourceLabel(settings.vps.source)}
                {vpsPreview ? ` · ${vpsPreview}` : ""}
              </span>
            </div>
            <input
              id="vpsApiKey"
              name="vpsApiKey"
              type="password"
              autoComplete="off"
              spellCheck={false}
              placeholder={
                settings.vps.configured ? "••••••••" : "Token VPS Whisper"
              }
              aria-invalid={Boolean(fieldErrors.vpsApiKey)}
              aria-describedby={
                fieldErrors.vpsApiKey ? "err-vpsApiKey" : undefined
              }
              className={inputClass}
            />
            {fieldErrors.vpsApiKey && (
              <p id="err-vpsApiKey" className="mt-1 text-xs text-[#991b1b]">
                {fieldErrors.vpsApiKey}
              </p>
            )}
            {!settings.vps.configured && (
              <p className="mt-1 text-xs leading-relaxed text-[#52525b]">
                VPS belum aktif. Isi URL dan token setelah layanan VPS Whisper
                siap; selama kosong, transkripsi memakai Groq.
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="vpsUrl"
              className="block text-sm font-medium text-[#18181b]"
            >
              URL VPS (API_STT_VPS_URL)
            </label>
            <input
              id="vpsUrl"
              name="vpsUrl"
              type="url"
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              defaultValue={settings.vps.url}
              placeholder="https://stt.athena-stt.boxd.sh"
              aria-invalid={Boolean(fieldErrors.vpsUrl)}
              aria-describedby={
                fieldErrors.vpsUrl ? "err-vpsUrl" : "hint-vpsUrl"
              }
              className={inputClass}
            />
            <p id="hint-vpsUrl" className="mt-1 text-xs text-[#52525b]">
              Alamat publik tanpa slash akhir. Route memanggil{" "}
              <code>/v1/audio/transcriptions</code>.
            </p>
            {fieldErrors.vpsUrl && (
              <p id="err-vpsUrl" className="mt-1 text-xs text-[#991b1b]">
                {fieldErrors.vpsUrl}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="text-sm">
            Kode autentikator admin
            <input
              required
              className={inputClass}
              name="code"
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              autoComplete="one-time-code"
            />
          </label>
          <SaveButton disabled={!secretReady} />
          <p className="text-xs leading-relaxed text-[#52525b]">
            Perubahan dari UI menimpa nilai env untuk provider yang diisi.
          </p>
        </div>
      </form>

      <form
        action={testAction}
        className="space-y-4 rounded-md border border-[#e2e8f0] bg-white p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#18181b]">
              Tes koneksi provider
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-[#52525b]">
              Mengirim audio uji kecil dari server ke Groq dan VPS memakai
              pengaturan tersimpan dan env. Kunci API tidak dikirim ke browser.
            </p>
          </div>
          <TestButton />
        </div>

        {testState && !testState.ok && (
          <div
            role="alert"
            className="rounded-md border border-[#fecaca] bg-[#fef2f2] px-4 py-3 text-sm text-[#991b1b]"
          >
            {testState.error}
          </div>
        )}

        {testState && testState.ok && (
          <ul className="space-y-2" aria-label="Hasil tes koneksi">
            {testState.results.map((result) => (
              <li
                key={result.provider}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#e2e8f0] bg-[#f8fafc] px-3.5 py-2.5 text-sm"
              >
                <span className="font-medium text-[#18181b]">
                  {PROVIDER_LABELS[result.provider]}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                    result.ok ? "text-[#1d4ed8]" : "text-[#991b1b]"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`h-1.5 w-1.5 rounded-full ${
                      result.ok ? "bg-[#18865b]" : "bg-[#be123c]"
                    }`}
                  />
                  {result.ok ? "Tersambung" : "Gagal"} · {result.message}
                </span>
              </li>
            ))}
          </ul>
        )}
      </form>
    </div>
  );
}
