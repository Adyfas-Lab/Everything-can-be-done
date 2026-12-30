import { afterEach, describe, expect, it, vi } from "vitest";
import {
  decryptSecret,
  encryptSecret,
  isValidSettingsSecret,
} from "@/lib/voice/crypto";
import {
  STT_UNAVAILABLE_MESSAGE,
  transcribeWithFallback,
  type TranscribeInput,
} from "@/lib/voice/stt";
import type { SttConfig } from "@/lib/db/services/stt-settings";
import { POST } from "@/app/api/voice/transcribe/route";

vi.mock("@/lib/auth/server", () => ({
  requireUser: async () => ({ id: "user-1", email: "user@example.com" }),
  checkSameOrigin: () => undefined,
}));

vi.mock("@/lib/db/services/account", () => ({
  resolveAccountContext: async () => ({
    limits: { isActive: true },
    profile: { id: "user-1", email: "user@example.com" },
    workspaceId: "workspace-1",
  }),
}));

const input: TranscribeInput = {
  audio: new Blob(["fake-audio"], { type: "audio/webm" }),
  filename: "voice.webm",
  mimeType: "audio/webm",
};

function makeConfig(overrides: Partial<SttConfig> = {}): SttConfig {
  return {
    order: ["groq", "vps"],
    groq: { apiKey: "groq-key", model: "whisper-large-v3-turbo" },
    vps: {
      apiKey: "vps-key",
      url: "https://stt.example.test",
      model: "large-v3-turbo",
    },
    ...overrides,
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function textResponse(body: string, status: number): Response {
  return new Response(body, { status });
}

function mockFetch() {
  return vi.fn<typeof fetch>();
}

describe("STT fallback adapter", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("1. Groq sukses → provider groq, VPS tidak dipanggil", async () => {
    const fetchImpl = mockFetch();
    fetchImpl.mockResolvedValueOnce(jsonResponse({ text: "halo dunia" }));

    const outcome = await transcribeWithFallback(input, {
      config: makeConfig(),
      fetchImpl,
    });

    expect(outcome).toMatchObject({
      ok: true,
      result: { text: "halo dunia", provider: "groq" },
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("https://api.groq.com/openai/v1/audio/transcriptions");
    expect((init as RequestInit).headers).toMatchObject({
      Authorization: "Bearer groq-key",
    });
    const form = (init as RequestInit).body as FormData;
    expect(form.get("model")).toBe("whisper-large-v3-turbo");
    expect(form.get("response_format")).toBe("json");
    expect(form.get("file")).toBeInstanceOf(Blob);
  });

  it("2. Groq 429 → fallback VPS sukses", async () => {
    const fetchImpl = mockFetch();
    fetchImpl
      .mockResolvedValueOnce(textResponse("rate limited", 429))
      .mockResolvedValueOnce(jsonResponse({ text: "dari vps" }));

    const outcome = await transcribeWithFallback(input, {
      config: makeConfig(),
      fetchImpl,
    });

    expect(outcome).toMatchObject({
      ok: true,
      result: { text: "dari vps", provider: "vps" },
    });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(fetchImpl.mock.calls[1][0]).toBe(
      "https://stt.example.test/v1/audio/transcriptions",
    );
    const form = (fetchImpl.mock.calls[1][1] as RequestInit).body as FormData;
    expect(form.get("model")).toBe("large-v3-turbo");
  });

  it("3. Groq 500 + VPS 500 → server_error", async () => {
    const fetchImpl = mockFetch();
    fetchImpl
      .mockResolvedValueOnce(textResponse("boom", 500))
      .mockResolvedValueOnce(textResponse("boom", 502));

    const outcome = await transcribeWithFallback(input, {
      config: makeConfig(),
      fetchImpl,
    });

    expect(outcome).toEqual({ ok: false, reason: "server_error" });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("4. Groq timeout (AbortError) → fallback VPS", async () => {
    const fetchImpl = mockFetch();
    const abortError = Object.assign(new Error("aborted"), {
      name: "AbortError",
    });
    fetchImpl
      .mockRejectedValueOnce(abortError)
      .mockResolvedValueOnce(jsonResponse({ text: "cadangan" }));

    const outcome = await transcribeWithFallback(input, {
      config: makeConfig(),
      fetchImpl,
    });

    expect(outcome).toMatchObject({
      ok: true,
      result: { text: "cadangan", provider: "vps" },
    });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("5. Groq 400 invalid audio → tidak fallback", async () => {
    const fetchImpl = mockFetch();
    fetchImpl.mockResolvedValueOnce(textResponse("bad audio", 400));

    const outcome = await transcribeWithFallback(input, {
      config: makeConfig(),
      fetchImpl,
    });

    expect(outcome).toEqual({ ok: false, reason: "invalid_audio" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("6. Groq 401 → VPS 401 → auth", async () => {
    const fetchImpl = mockFetch();
    fetchImpl
      .mockResolvedValueOnce(textResponse("unauthorized", 401))
      .mockResolvedValueOnce(textResponse("unauthorized", 401));

    const outcome = await transcribeWithFallback(input, {
      config: makeConfig(),
      fetchImpl,
    });

    expect(outcome).toEqual({ ok: false, reason: "auth" });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("7. Hanya satu provider terkonfigurasi → hanya itu yang dipanggil", async () => {
    const fetchImpl = mockFetch();
    fetchImpl.mockResolvedValueOnce(textResponse("boom", 500));

    const outcome = await transcribeWithFallback(input, {
      config: makeConfig({
        vps: { apiKey: null, url: null, model: "large-v3-turbo" },
      }),
      fetchImpl,
    });

    expect(outcome).toEqual({ ok: false, reason: "server_error" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl.mock.calls[0][0]).toContain("api.groq.com");
  });

  it("8. Tidak ada provider terkonfigurasi → not_configured tanpa fetch", async () => {
    const fetchImpl = mockFetch();

    const outcome = await transcribeWithFallback(input, {
      config: makeConfig({
        groq: { apiKey: null, model: "whisper-large-v3-turbo" },
        vps: { apiKey: null, url: null, model: "large-v3-turbo" },
      }),
      fetchImpl,
    });

    expect(outcome).toEqual({ ok: false, reason: "not_configured" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("9. Urutan provider vps,groq dihormati", async () => {
    const fetchImpl = mockFetch();
    fetchImpl.mockResolvedValueOnce(jsonResponse({ text: "vps dulu" }));

    const outcome = await transcribeWithFallback(input, {
      config: makeConfig({ order: ["vps", "groq"] }),
      fetchImpl,
    });

    expect(outcome).toMatchObject({
      ok: true,
      result: { provider: "vps", text: "vps dulu" },
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl.mock.calls[0][0]).toBe(
      "https://stt.example.test/v1/audio/transcriptions",
    );
  });

  it("10. Body 2xx bukan JSON / tanpa text → invalid_response lalu fallback", async () => {
    const fetchImpl = mockFetch();
    fetchImpl
      .mockResolvedValueOnce(textResponse("plain text", 200))
      .mockResolvedValueOnce(jsonResponse({ text: "vps valid" }));

    const first = await transcribeWithFallback(input, {
      config: makeConfig(),
      fetchImpl,
    });
    expect(first).toMatchObject({
      ok: true,
      result: { provider: "vps", text: "vps valid" },
    });

    const fetchImpl2 = mockFetch();
    fetchImpl2
      .mockResolvedValueOnce(jsonResponse({ ok: true }))
      .mockResolvedValueOnce(jsonResponse({ nope: 1 }));

    const second = await transcribeWithFallback(input, {
      config: makeConfig(),
      fetchImpl: fetchImpl2,
    });
    expect(second).toEqual({ ok: false, reason: "invalid_response" });
    expect(fetchImpl2).toHaveBeenCalledTimes(2);
  });

  it("VPS 400 karena nama model → fallback; VPS URL /v1 tidak diduplikasi", async () => {
    const fetchImpl = mockFetch();
    fetchImpl
      .mockResolvedValueOnce(textResponse("model not found", 400))
      .mockResolvedValueOnce(jsonResponse({ text: "groq cadangan" }));

    const outcome = await transcribeWithFallback(input, {
      config: makeConfig({
        order: ["vps", "groq"],
        vps: {
          apiKey: "vps-key",
          url: "https://stt.example.test/v1",
          model: "large-v3-turbo",
        },
      }),
      fetchImpl,
    });

    expect(outcome).toMatchObject({
      ok: true,
      result: { provider: "groq", text: "groq cadangan" },
    });
    expect(fetchImpl.mock.calls[0][0]).toBe(
      "https://stt.example.test/v1/audio/transcriptions",
    );
  });

  it("memakai base URL Groq kustom bila STT_GROQ_BASE_URL diset", async () => {
    vi.stubEnv("STT_GROQ_BASE_URL", "https://proxy.example.test/openai/v1/");
    const fetchImpl = mockFetch();
    fetchImpl.mockResolvedValueOnce(jsonResponse({ text: "ok" }));

    await transcribeWithFallback(input, {
      config: makeConfig(),
      fetchImpl,
    });

    expect(fetchImpl.mock.calls[0][0]).toBe(
      "https://proxy.example.test/openai/v1/audio/transcriptions",
    );
    vi.unstubAllEnvs();
  });

  it("pesan gangguan 503 persis sesuai kontrak", () => {
    expect(STT_UNAVAILABLE_MESSAGE).toBe(
      "Layanan suara sedang gangguan. Silakan coba lagi nanti atau ketik pesan Anda.",
    );
  });
});

describe("STT crypto", () => {
  it("11. enkripsi→dekripsi kembali sama; IV acak; secret salah gagal null", () => {
    const secret = "a".repeat(32);
    const secret2 = "b".repeat(32);
    const plaintext = "gsk_super_secret_value_1234";

    const first = encryptSecret(plaintext, secret);
    const second = encryptSecret(plaintext, secret);

    expect(first.startsWith("v1:")).toBe(true);
    expect(first).not.toBe(second);
    expect(decryptSecret(first, secret)).toBe(plaintext);
    expect(decryptSecret(second, secret)).toBe(plaintext);
    expect(decryptSecret(first, secret2)).toBeNull();
    expect(decryptSecret("v1:bad:payload", secret)).toBeNull();
    expect(decryptSecret(first, "short")).toBeNull();
  });

  it("menerima secret base64 32 byte dan menolak placeholder pendek", () => {
    const base64Secret = Buffer.alloc(32, 7).toString("base64");
    expect(isValidSettingsSecret(base64Secret)).toBe(true);
    expect(isValidSettingsSecret("x".repeat(32))).toBe(true);
    expect(isValidSettingsSecret("openssl rand -base64 32")).toBe(false);
    expect(isValidSettingsSecret("")).toBe(false);

    const encrypted = encryptSecret("kunci-rahasia", base64Secret);
    expect(decryptSecret(encrypted, base64Secret)).toBe("kunci-rahasia");
  });
});

describe("Route /api/voice/transcribe validation", () => {
  it("12. > 10 MB → 413 AUDIO_TOO_LARGE", async () => {
    const form = new FormData();
    const big = new Uint8Array(10 * 1024 * 1024 + 1);
    form.append("file", new File([big], "voice.webm", { type: "audio/webm" }));

    const response = await POST(
      new Request("http://localhost:3000/api/voice/transcribe", {
        method: "POST",
        body: form,
      }),
    );

    expect(response.status).toBe(413);
    const body = await response.json();
    expect(body.error.code).toBe("AUDIO_TOO_LARGE");
    expect(body.error.message).toBe("Rekaman terlalu besar. Coba lebih singkat.");
  });

  it("12b. tipe salah → 400 INVALID_AUDIO", async () => {
    const form = new FormData();
    form.append("file", new File(["hello"], "catatan.txt", { type: "text/plain" }));

    const response = await POST(
      new Request("http://localhost:3000/api/voice/transcribe", {
        method: "POST",
        body: form,
      }),
    );

    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error.code).toBe("INVALID_AUDIO");
  });

  it("12c. field file hilang → 400 INVALID_AUDIO", async () => {
    const form = new FormData();
    form.append("language", "id");

    const response = await POST(
      new Request("http://localhost:3000/api/voice/transcribe", {
        method: "POST",
        body: form,
      }),
    );

    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error.code).toBe("INVALID_AUDIO");
  });

  it("12d. file kosong → 400 INVALID_AUDIO", async () => {
    const form = new FormData();
    form.append("file", new File([], "voice.webm", { type: "audio/webm" }));

    const response = await POST(
      new Request("http://localhost:3000/api/voice/transcribe", {
        method: "POST",
        body: form,
      }),
    );

    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error.code).toBe("INVALID_AUDIO");
  });
});
