import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { sttSettings, type SttSettingsRow } from "@/lib/db/schema";
import {
  decryptSecret,
  encryptSecret,
  isValidSettingsSecret,
  SettingsSecretMissingError,
} from "@/lib/voice/crypto";

export type SttProvider = "groq" | "vps";

export type SttConfig = {
  order: SttProvider[];
  groq: { apiKey: string | null; model: string };
  vps: { apiKey: string | null; url: string | null; model: string };
};

export type SttSettingsSource = "db" | "env" | "none";

export type SttSettingsMasked = {
  groq: {
    configured: boolean;
    source: SttSettingsSource;
    preview: string | null;
  };
  vps: {
    configured: boolean;
    source: SttSettingsSource;
    preview: string | null;
    url: string;
  };
  updatedAt: string | null;
  updatedBy: string | null;
};

export type SttSettingsEnv = Record<string, string | undefined>;

export type SttSettingsDeps = {
  readRow?: () => Promise<SttSettingsRow | null>;
  env?: SttSettingsEnv;
};

export type SaveSttSettingsInput = {
  groqApiKey?: string;
  vpsApiKey?: string;
  vpsUrl?: string;
  clearGroqApiKey?: boolean;
  clearVpsApiKey?: boolean;
  clearVpsUrl?: boolean;
};

export type SaveSttSettingsResult =
  | { ok: true }
  | {
      ok: false;
      code: "SETTINGS_SECRET_MISSING" | "VALIDATION_ERROR";
      message: string;
      fieldErrors?: Record<string, string>;
    };

export const DEFAULT_GROQ_MODEL = "whisper-large-v3-turbo";
export const DEFAULT_VPS_MODEL = "large-v3-turbo";
export const DEFAULT_STT_PROVIDER_ORDER: SttProvider[] = ["groq", "vps"];
const MAX_KEY_LENGTH = 512;

function readEnv(env: SttSettingsEnv, key: string): string | null {
  const value = env[key]?.trim();
  return value ? value : null;
}

export function normalizeVpsUrl(value: string | null | undefined): string | null {
  const raw = value?.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return raw.replace(/\/+$/, "");
  } catch {
    return null;
  }
}

export function parseProviderOrder(
  env: SttSettingsEnv = process.env,
): SttProvider[] {
  const raw = readEnv(env, "STT_PROVIDER_ORDER") ?? DEFAULT_STT_PROVIDER_ORDER.join(",");
  const seen = new Set<SttProvider>();
  const order: SttProvider[] = [];
  for (const token of raw.split(",")) {
    const provider = token.trim().toLowerCase();
    if (provider === "groq" || provider === "vps") {
      if (!seen.has(provider)) {
        seen.add(provider);
        order.push(provider);
      }
    }
  }
  return order.length > 0 ? order : [...DEFAULT_STT_PROVIDER_ORDER];
}

async function defaultReadRow(): Promise<SttSettingsRow | null> {
  try {
    const db = getDb();
    const [row] = await db
      .select()
      .from(sttSettings)
      .where(eq(sttSettings.id, 1))
      .limit(1);
    return row ?? null;
  } catch {
    // Table missing / DB unreachable / no DATABASE_URL: fall back to env.
    return null;
  }
}

type ResolvedStt = {
  config: SttConfig;
  row: SttSettingsRow | null;
  groqSource: SttSettingsSource;
  vpsSource: SttSettingsSource;
  groqKey: string | null;
  vpsKey: string | null;
  vpsUrl: string | null;
};

async function resolveInternal(deps: SttSettingsDeps = {}): Promise<ResolvedStt> {
  const env = deps.env ?? process.env;
  const secret = env.STT_SETTINGS_SECRET;
  const canReadDb = isValidSettingsSecret(secret);

  let row: SttSettingsRow | null = null;
  if (canReadDb) {
    try {
      row = deps.readRow ? await deps.readRow() : await defaultReadRow();
    } catch {
      row = null;
    }
  }

  const dbGroqKey = row?.groqApiKeyEnc
    ? decryptSecret(row.groqApiKeyEnc, secret)
    : null;
  const dbVpsKey = row?.vpsApiKeyEnc
    ? decryptSecret(row.vpsApiKeyEnc, secret)
    : null;
  const dbVpsUrl = normalizeVpsUrl(row?.vpsUrl);

  const envGroqKey = readEnv(env, "API_STT_GROQ");
  const envVpsKey = readEnv(env, "API_STT_VPS");
  const envVpsUrl = normalizeVpsUrl(readEnv(env, "API_STT_VPS_URL"));

  const groqKey = dbGroqKey || envGroqKey;
  const vpsKey = dbVpsKey || envVpsKey;
  const vpsUrl = dbVpsUrl || envVpsUrl;

  const groqSource: SttSettingsSource = dbGroqKey
    ? "db"
    : envGroqKey
      ? "env"
      : "none";
  const vpsSource: SttSettingsSource = dbVpsKey
    ? "db"
    : envVpsKey
      ? "env"
      : "none";

  const groq = {
    apiKey: groqKey,
    model: readEnv(env, "STT_GROQ_MODEL") ?? DEFAULT_GROQ_MODEL,
  };
  const vps = {
    apiKey: vpsKey,
    url: vpsUrl,
    model: readEnv(env, "STT_VPS_MODEL") ?? DEFAULT_VPS_MODEL,
  };

  const isConfigured = (provider: SttProvider): boolean =>
    provider === "groq"
      ? Boolean(groq.apiKey)
      : Boolean(vps.apiKey && vps.url);

  const order = parseProviderOrder(env).filter(isConfigured);

  return {
    config: { order, groq, vps },
    row,
    groqSource,
    vpsSource,
    groqKey,
    vpsKey,
    vpsUrl,
  };
}

export async function resolveSttConfig(
  deps: SttSettingsDeps = {},
): Promise<SttConfig> {
  const resolved = await resolveInternal(deps);
  return resolved.config;
}

export async function getSttSettingsMasked(
  deps: SttSettingsDeps = {},
): Promise<SttSettingsMasked> {
  const resolved = await resolveInternal(deps);
  const { row } = resolved;
  const previewOf = (key: string | null): string | null =>
    key ? `••••${key.slice(-4)}` : null;

  return {
    groq: {
      configured: resolved.groqSource !== "none" && Boolean(resolved.groqKey),
      source: resolved.groqSource,
      preview: previewOf(resolved.groqKey),
    },
    vps: {
      configured: Boolean(resolved.vpsKey && resolved.vpsUrl),
      source: resolved.vpsSource,
      preview: previewOf(resolved.vpsKey),
      url: resolved.vpsUrl ?? "",
    },
    updatedAt: row?.updatedAt ? row.updatedAt.toISOString() : null,
    updatedBy: row?.updatedBy ?? null,
  };
}

export async function saveSttSettings(
  input: SaveSttSettingsInput,
  adminId: string,
): Promise<SaveSttSettingsResult> {
  const secret = process.env.STT_SETTINGS_SECRET;
  if (!isValidSettingsSecret(secret)) {
    return {
      ok: false,
      code: "SETTINGS_SECRET_MISSING",
      message: "STT_SETTINGS_SECRET belum diset di server. Hubungi developer.",
    };
  }

  const updates: Partial<{
    groqApiKeyEnc: string | null;
    vpsApiKeyEnc: string | null;
    vpsUrl: string | null;
  }> = {};
  const fieldErrors: Record<string, string> = {};

  if (input.clearGroqApiKey) {
    updates.groqApiKeyEnc = null;
  } else if (input.groqApiKey !== undefined) {
    const key = input.groqApiKey.trim();
    if (!key) {
      fieldErrors.groqApiKey = "API key Groq tidak boleh kosong.";
    } else if (key.length > MAX_KEY_LENGTH) {
      fieldErrors.groqApiKey = `API key Groq maksimal ${MAX_KEY_LENGTH} karakter.`;
    } else {
      try {
        updates.groqApiKeyEnc = encryptSecret(key, secret);
      } catch (err) {
        if (err instanceof SettingsSecretMissingError) {
          return {
            ok: false,
            code: "SETTINGS_SECRET_MISSING",
            message: "STT_SETTINGS_SECRET belum diset di server. Hubungi developer.",
          };
        }
        throw err;
      }
    }
  }

  if (input.clearVpsApiKey) {
    updates.vpsApiKeyEnc = null;
  } else if (input.vpsApiKey !== undefined) {
    const key = input.vpsApiKey.trim();
    if (!key) {
      fieldErrors.vpsApiKey = "API key VPS tidak boleh kosong.";
    } else if (key.length > MAX_KEY_LENGTH) {
      fieldErrors.vpsApiKey = `API key VPS maksimal ${MAX_KEY_LENGTH} karakter.`;
    } else {
      try {
        updates.vpsApiKeyEnc = encryptSecret(key, secret);
      } catch (err) {
        if (err instanceof SettingsSecretMissingError) {
          return {
            ok: false,
            code: "SETTINGS_SECRET_MISSING",
            message: "STT_SETTINGS_SECRET belum diset di server. Hubungi developer.",
          };
        }
        throw err;
      }
    }
  }

  if (input.clearVpsUrl) {
    updates.vpsUrl = null;
  } else if (input.vpsUrl !== undefined) {
    const raw = input.vpsUrl.trim();
    if (!raw) {
      fieldErrors.vpsUrl = "URL VPS tidak boleh kosong.";
    } else {
      const normalized = normalizeVpsUrl(raw);
      if (!normalized) {
        fieldErrors.vpsUrl = "URL VPS harus diawali http:// atau https://.";
      } else {
        updates.vpsUrl = normalized;
      }
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: "Periksa kembali isian pengaturan.",
      fieldErrors,
    };
  }

  const db = getDb();
  const now = new Date();
  await db
    .insert(sttSettings)
    .values({
      id: 1,
      ...updates,
      updatedAt: now,
      updatedBy: adminId,
    })
    .onConflictDoUpdate({
      target: sttSettings.id,
      set: {
        ...updates,
        updatedAt: now,
        updatedBy: adminId,
      },
    });

  return { ok: true };
}

export function recordSttTest(
  adminId: string,
  provider: SttProvider,
  ok: boolean,
): void {
  console.info("[STT_TEST]", { adminId, provider, ok });
}
