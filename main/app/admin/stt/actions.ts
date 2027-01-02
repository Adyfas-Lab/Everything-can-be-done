"use server";
import { validAdminOrigin } from "@/lib/auth/admin-origin";

import { revalidatePath } from "next/cache";
import {
  ownerSession,
  confirmOwnerAction,
  recordAdminEvent,
} from "@/lib/auth/owner";
import { getAdminContext } from "@/lib/auth/admin";
import {
  recordSttTest,
  resolveSttConfig,
  saveSttSettings,
  type SttProvider,
} from "@/lib/db/services/stt-settings";
import { isValidSettingsSecret } from "@/lib/voice/crypto";
import { probeSttProvider, type SttFailureReason } from "@/lib/voice/stt";

export type SaveSttSettingsState =
  | { ok: true; message: string }
  | {
      ok: false;
      error: string;
      fieldErrors?: Record<string, string>;
    };

export type SttProbeResult = {
  provider: SttProvider;
  ok: boolean;
  message: string;
};

export type TestSttConnectionState =
  { ok: true; results: SttProbeResult[] } | { ok: false; error: string };

function formValue(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

export async function saveSttSettingsAction(
  _prevState: SaveSttSettingsState | null,
  formData: FormData,
): Promise<SaveSttSettingsState> {
  if (!(await validAdminOrigin()))
    return { ok: false, error: "Asal permintaan tidak valid." };
  const ctx = await ownerSession();
  if (ctx.status !== "ready") {
    return { ok: false, error: "Tidak diizinkan." };
  }

  if (!isValidSettingsSecret(process.env.STT_SETTINGS_SECRET)) {
    return {
      ok: false,
      error: "STT_SETTINGS_SECRET belum diset di server. Hubungi developer.",
    };
  }

  const failure = await confirmOwnerAction(ctx, formValue(formData, "code"));
  if (failure) return { ok: false, error: failure };
  const groqApiKey = formValue(formData, "groqApiKey");
  const vpsApiKey = formValue(formData, "vpsApiKey");
  const vpsUrl = formValue(formData, "vpsUrl");

  try {
    const result = await saveSttSettings(
      {
        groqApiKey: groqApiKey || undefined,
        vpsApiKey: vpsApiKey || undefined,
        vpsUrl: vpsUrl || undefined,
      },
      ctx.admin.id,
    );

    if (!result.ok) {
      return {
        ok: false,
        error: result.message,
        fieldErrors: result.fieldErrors,
      };
    }

    revalidatePath("/admin/stt");
    return { ok: true, message: "Pengaturan tersimpan." };
  } catch (err) {
    await recordAdminEvent(ctx.admin.id, "stt", false);
    console.error("[ADMIN_STT_SAVE_ERROR]", {
      adminId: ctx.admin.id,
      reason: err instanceof Error ? err.message : "unknown",
    });
    return {
      ok: false,
      error: "Gagal menyimpan pengaturan. Coba beberapa saat lagi.",
    };
  }
}

function failureMessage(reason: SttFailureReason): string {
  switch (reason) {
    case "not_configured":
      return "Belum dikonfigurasi.";
    case "timeout":
      return "Waktu koneksi habis.";
    case "network":
      return "Tidak dapat terhubung ke provider.";
    case "auth":
      return "API key ditolak provider (401/403).";
    case "rate_limited":
      return "Kuota atau rate limit provider tercapai (429).";
    case "server_error":
      return "Provider mengembalikan error server.";
    case "invalid_response":
      return "Respons provider tidak valid.";
    case "invalid_audio":
      return "Provider menolak audio uji.";
  }
}

export async function testSttConnectionAction(
  _prevState: TestSttConnectionState | null,
  _formData: FormData,
): Promise<TestSttConnectionState> {
  void _prevState;
  void _formData;
  if (!(await validAdminOrigin()))
    return { ok: false, error: "Asal permintaan tidak valid." };
  const ctx = await getAdminContext();
  if (!ctx.ok) {
    return { ok: false, error: "Tidak diizinkan." };
  }

  try {
    const config = await resolveSttConfig();
    const results: SttProbeResult[] = [];
    const providers: SttProvider[] = ["groq", "vps"];

    for (const provider of providers) {
      const probe = await probeSttProvider(provider, { config });
      recordSttTest(ctx.admin.id, provider, probe.ok);
      results.push({
        provider,
        ok: probe.ok,
        message: probe.ok
          ? `Tersambung (${probe.latencyMs} ms).`
          : failureMessage(probe.reason),
      });
    }

    return { ok: true, results };
  } catch (err) {
    console.error("[ADMIN_STT_TEST_ERROR]", {
      adminId: ctx.admin.id,
      reason: err instanceof Error ? err.message : "unknown",
    });
    return {
      ok: false,
      error: "Gagal menguji koneksi. Coba beberapa saat lagi.",
    };
  }
}
