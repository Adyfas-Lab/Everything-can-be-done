import { describe, expect, it, vi } from "vitest";
import {
  getSttSettingsMasked,
  resolveSttConfig,
  saveSttSettings,
} from "@/lib/db/services/stt-settings";
import { encryptSecret } from "@/lib/voice/crypto";
import type { SttSettingsRow } from "@/lib/db/schema";

const SECRET = Buffer.alloc(32, 9).toString("base64");
const OTHER_SECRET = Buffer.alloc(32, 3).toString("base64");

function makeRow(overrides: Partial<SttSettingsRow> = {}): SttSettingsRow {
  return {
    id: 1,
    groqApiKeyEnc: null,
    vpsApiKeyEnc: null,
    vpsUrl: null,
    updatedAt: new Date("2026-12-30T08:00:00.000Z"),
    updatedBy: "11111111-1111-4111-8111-111111111111",
    ...overrides,
  };
}

describe("resolveSttConfig (DB → env)", () => {
  it("13a. DB menang atas env", async () => {
    const readRow = vi.fn(async () =>
      makeRow({
        groqApiKeyEnc: encryptSecret("db-groq-key", SECRET),
        vpsApiKeyEnc: encryptSecret("db-vps-key", SECRET),
        vpsUrl: "https://db-vps.example.test/",
      }),
    );

    const config = await resolveSttConfig({
      readRow,
      env: {
        STT_SETTINGS_SECRET: SECRET,
        API_STT_GROQ: "env-groq-key",
        API_STT_VPS: "env-vps-key",
        API_STT_VPS_URL: "https://env-vps.example.test",
        STT_GROQ_MODEL: "whisper-large-v3-turbo",
        STT_VPS_MODEL: "large-v3-turbo",
        STT_PROVIDER_ORDER: "groq,vps",
      },
    });

    expect(readRow).toHaveBeenCalledTimes(1);
    expect(config.groq.apiKey).toBe("db-groq-key");
    expect(config.vps.apiKey).toBe("db-vps-key");
    expect(config.vps.url).toBe("https://db-vps.example.test");
    expect(config.order).toEqual(["groq", "vps"]);
  });

  it("13b. field DB kosong jatuh ke env", async () => {
    const config = await resolveSttConfig({
      readRow: async () =>
        makeRow({
          groqApiKeyEnc: encryptSecret("db-groq-key", SECRET),
        }),
      env: {
        STT_SETTINGS_SECRET: SECRET,
        API_STT_GROQ: "env-groq-key",
        API_STT_VPS: "env-vps-key",
        API_STT_VPS_URL: "https://env-vps.example.test/",
      },
    });

    expect(config.groq.apiKey).toBe("db-groq-key");
    expect(config.vps.apiKey).toBe("env-vps-key");
    expect(config.vps.url).toBe("https://env-vps.example.test");
    expect(config.order).toEqual(["groq", "vps"]);
  });

  it("13c. STT_SETTINGS_SECRET tidak ada → env tetap dipakai, DB tidak dibaca", async () => {
    const readRow = vi.fn(async () =>
      makeRow({
        groqApiKeyEnc: encryptSecret("db-groq-key", SECRET),
        vpsApiKeyEnc: encryptSecret("db-vps-key", SECRET),
        vpsUrl: "https://db-vps.example.test",
      }),
    );

    const config = await resolveSttConfig({
      readRow,
      env: {
        API_STT_GROQ: "env-groq-key",
        API_STT_VPS: "env-vps-key",
        API_STT_VPS_URL: "https://env-vps.example.test",
      },
    });

    expect(readRow).not.toHaveBeenCalled();
    expect(config.groq.apiKey).toBe("env-groq-key");
    expect(config.vps.apiKey).toBe("env-vps-key");
    expect(config.order).toEqual(["groq", "vps"]);
  });

  it("13d. secret salah → dekripsi gagal, fallback ke env", async () => {
    const config = await resolveSttConfig({
      readRow: async () =>
        makeRow({
          groqApiKeyEnc: encryptSecret("db-groq-key", SECRET),
        }),
      env: {
        STT_SETTINGS_SECRET: OTHER_SECRET,
        API_STT_GROQ: "env-groq-key",
      },
    });

    expect(config.groq.apiKey).toBe("env-groq-key");
    expect(config.order).toEqual(["groq"]);
  });

  it("13e. provider tidak terkonfigurasi difilter; VPS butuh URL valid", async () => {
    const config = await resolveSttConfig({
      readRow: async () => null,
      env: {
        STT_SETTINGS_SECRET: SECRET,
        API_STT_VPS: "vps-key",
        API_STT_VPS_URL: "ftp://invalid.example",
        STT_PROVIDER_ORDER: "vps,groq",
      },
    });

    expect(config.order).toEqual([]);
    expect(config.vps.url).toBeNull();

    const configWithGroq = await resolveSttConfig({
      readRow: async () => null,
      env: {
        STT_SETTINGS_SECRET: SECRET,
        API_STT_GROQ: "groq-key",
        STT_PROVIDER_ORDER: "vps,groq",
      },
    });
    expect(configWithGroq.order).toEqual(["groq"]);
  });

  it("13f. urutan STT_PROVIDER_ORDER=vps,groq dihormati", async () => {
    const config = await resolveSttConfig({
      readRow: async () => null,
      env: {
        STT_SETTINGS_SECRET: SECRET,
        API_STT_GROQ: "groq-key",
        API_STT_VPS: "vps-key",
        API_STT_VPS_URL: "https://vps.example.test",
        STT_PROVIDER_ORDER: "vps,groq",
      },
    });
    expect(config.order).toEqual(["vps", "groq"]);
  });
});

describe("getSttSettingsMasked", () => {
  it("14. tidak pernah memuat substring key penuh; preview hanya 4 karakter terakhir", async () => {
    const groqKey = "gsk_full_secret_value_1234";
    const vpsKey = "vps_full_secret_value_9876";
    const masked = await getSttSettingsMasked({
      readRow: async () =>
        makeRow({
          groqApiKeyEnc: encryptSecret(groqKey, SECRET),
          vpsApiKeyEnc: encryptSecret(vpsKey, SECRET),
          vpsUrl: "https://stt.example.test",
        }),
      env: { STT_SETTINGS_SECRET: SECRET },
    });

    const serialized = JSON.stringify(masked);
    expect(serialized).not.toContain(groqKey);
    expect(serialized).not.toContain(vpsKey);
    expect(serialized).not.toContain("gsk_full");
    expect(serialized).not.toContain("vps_full");
    expect(masked.groq).toEqual({
      configured: true,
      source: "db",
      preview: "••••1234",
    });
    expect(masked.vps).toEqual({
      configured: true,
      source: "db",
      preview: "••••9876",
      url: "https://stt.example.test",
    });
    expect(masked.updatedAt).toBe("2026-12-30T08:00:00.000Z");
  });

  it("menandai sumber env dan memasking key env", async () => {
    const envKey = "gsk_env_secret_abcd";
    const masked = await getSttSettingsMasked({
      readRow: async () => null,
      env: { API_STT_GROQ: envKey },
    });
    expect(JSON.stringify(masked)).not.toContain(envKey);
    expect(masked.groq).toEqual({
      configured: true,
      source: "env",
      preview: "••••abcd",
    });
    expect(masked.vps).toEqual({
      configured: false,
      source: "none",
      preview: null,
      url: "",
    });
  });
});

describe("saveSttSettings validation", () => {
  it("menolak simpan saat STT_SETTINGS_SECRET tidak valid", async () => {
    const previous = process.env.STT_SETTINGS_SECRET;
    delete process.env.STT_SETTINGS_SECRET;
    try {
      const result = await saveSttSettings({ groqApiKey: "gsk_x" }, "admin-1");
      expect(result).toMatchObject({
        ok: false,
        code: "SETTINGS_SECRET_MISSING",
      });
    } finally {
      if (previous !== undefined) process.env.STT_SETTINGS_SECRET = previous;
    }
  });

  it("memvalidasi key kosong/terlalu panjang dan URL VPS", async () => {
    const previous = process.env.STT_SETTINGS_SECRET;
    process.env.STT_SETTINGS_SECRET = SECRET;
    try {
      const emptyKey = await saveSttSettings({ groqApiKey: "   " }, "admin-1");
      expect(emptyKey).toMatchObject({
        ok: false,
        code: "VALIDATION_ERROR",
      });

      const longKey = await saveSttSettings(
        { vpsApiKey: "k".repeat(513) },
        "admin-1",
      );
      expect(longKey).toMatchObject({
        ok: false,
        code: "VALIDATION_ERROR",
      });

      const badUrl = await saveSttSettings(
        { vpsUrl: "ftp://bad.example" },
        "admin-1",
      );
      expect(badUrl).toMatchObject({
        ok: false,
        code: "VALIDATION_ERROR",
      });
    } finally {
      if (previous === undefined) delete process.env.STT_SETTINGS_SECRET;
      else process.env.STT_SETTINGS_SECRET = previous;
    }
  });
});
