import "server-only";
import { lookup as dnsLookup } from "node:dns/promises";
import { isIP } from "node:net";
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

function isBlockedIpv4Octets(a: number, b: number): boolean {
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a >= 224) return true;
  return false;
}

function parseIpv4(addr: string): [number, number, number, number] | null {
  const parts = addr.split(".");
  if (parts.length !== 4) return null;
  const nums = parts.map((p) => Number(p));
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  return [nums[0], nums[1], nums[2], nums[3]];
}

function expandIpv6(addr: string): number[] | null {
  const clean = addr.split("%")[0].toLowerCase();
  const halves = clean.split("::");
  if (halves.length > 2) return null;

  const parsePart = (part: string): number[] | null => {
    if (!part) return [];
    const tokens = part.split(":");
    const out: number[] = [];
    for (const token of tokens) {
      if (token.includes(".")) {
        const ipv4 = parseIpv4(token);
        if (!ipv4) return null;
        out.push((ipv4[0] << 8) | ipv4[1], (ipv4[2] << 8) | ipv4[3]);
      } else {
        if (!/^[0-9a-f]{1,4}$/.test(token)) return null;
        out.push(Number.parseInt(token, 16));
      }
    }
    return out;
  };

  const left = parsePart(halves[0]);
  if (!left) return null;
  if (halves.length === 1) {
    return left.length === 8 ? left : null;
  }
  const right = parsePart(halves[1]);
  if (!right) return null;
  const missing = 8 - left.length - right.length;
  if (missing < 0) return null;
  return [...left, ...Array<number>(missing).fill(0), ...right];
}

function isBlockedIpAddress(rawAddr: string): boolean {
  const addr = rawAddr.split("%")[0].trim().toLowerCase();
  const family = isIP(addr);
  if (family === 4) {
    const octets = parseIpv4(addr);
    return octets ? isBlockedIpv4Octets(octets[0], octets[1]) : true;
  }
  if (family === 6) {
    const hextets = expandIpv6(addr);
    if (!hextets) return true;
    const isAllZeroPrefix =
      hextets[0] === 0 &&
      hextets[1] === 0 &&
      hextets[2] === 0 &&
      hextets[3] === 0 &&
      hextets[4] === 0;
    if (isAllZeroPrefix && hextets[5] === 0 && hextets[6] === 0) {
      if (hextets[7] === 0 || hextets[7] === 1) return true;
    }
    // IPv4-mapped IPv6 (::ffff:a.b.c.d / ::ffff:XXXX:YYYY)
    if (isAllZeroPrefix && hextets[5] === 0xffff) {
      return isBlockedIpv4Octets(hextets[6] >> 8, hextets[6] & 0xff);
    }
    // NAT64 well-known prefix (64:ff9b::/96)
    if (
      hextets[0] === 0x0064 &&
      hextets[1] === 0xff9b &&
      hextets[2] === 0 &&
      hextets[3] === 0 &&
      hextets[4] === 0 &&
      hextets[5] === 0
    ) {
      return isBlockedIpv4Octets(hextets[6] >> 8, hextets[6] & 0xff);
    }
    // ULA (fc00::/7), link-local (fe80::/10), deprecated site-local (fec0::/10), multicast (ff00::/8)
    if ((hextets[0] & 0xfe00) === 0xfc00) return true;
    if ((hextets[0] & 0xffc0) === 0xfe80) return true;
    if ((hextets[0] & 0xffc0) === 0xfec0) return true;
    if ((hextets[0] & 0xff00) === 0xff00) return true;
    return false;
  }
  return true;
}

export async function validateSttUrlSafety(
  url: string,
  options: { allowPrivate?: boolean; env?: SttSettingsEnv; resolveDns?: boolean } = {},
): Promise<{ ok: true; url: string } | { ok: false; message: string }> {
  const env = options.env ?? process.env;
  const allowPrivate =
    options.allowPrivate ?? readEnv(env, "STT_ALLOW_PRIVATE_HOSTS") === "true";
  const normalized = normalizeVpsUrl(url);
  if (!normalized) {
    return {
      ok: false,
      message: "URL VPS harus diawali http:// atau https://.",
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    return { ok: false, message: "Format URL VPS tidak valid." };
  }

  if (parsed.username || parsed.password) {
    return {
      ok: false,
      message: "URL VPS tidak boleh menyertakan kredensial.",
    };
  }

  if (env.NODE_ENV === "production" && !allowPrivate && parsed.protocol !== "https:") {
    return {
      ok: false,
      message: "URL VPS wajib menggunakan https:// di environment produksi.",
    };
  }

  if (!allowPrivate) {
    const host = parsed.hostname.replace(/^\[|\]$/g, "").toLowerCase();
    if (
      host === "localhost" ||
      host.endsWith(".localhost") ||
      host === "metadata.google.internal" ||
      host === "metadata.goog"
    ) {
      return {
        ok: false,
        message: "URL VPS tidak boleh mengarah ke host internal atau lokal.",
      };
    }

    if (isIP(host) !== 0) {
      if (isBlockedIpAddress(host)) {
        return {
          ok: false,
          message: "URL VPS tidak boleh mengarah ke alamat IP privat atau internal.",
        };
      }
    } else if (options.resolveDns !== false) {
      let resolved: Array<{ address: string }>;
      try {
        resolved = await dnsLookup(host, { all: true });
      } catch {
        return {
          ok: false,
          message: "Hostname URL VPS tidak dapat diresolusi.",
        };
      }
      if (resolved.length === 0) {
        return {
          ok: false,
          message: "Hostname URL VPS tidak memiliki alamat IP valid.",
        };
      }
      for (const entry of resolved) {
        if (isBlockedIpAddress(entry.address)) {
          return {
            ok: false,
            message: "URL VPS mengarah ke alamat IP privat atau internal.",
          };
        }
      }
    }
  }

  return { ok: true, url: normalized };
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
      const safety = await validateSttUrlSafety(raw);
      if (!safety.ok) {
        fieldErrors.vpsUrl = safety.message;
      } else {
        updates.vpsUrl = safety.url;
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
