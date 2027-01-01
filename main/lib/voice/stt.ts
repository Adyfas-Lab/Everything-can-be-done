import {
  resolveSttConfig,
  validateSttUrlSafety,
  type SttConfig,
  type SttProvider,
} from "@/lib/db/services/stt-settings";

export { type SttProvider } from "@/lib/db/services/stt-settings";

export type TranscribeInput = {
  audio: Blob | File;
  filename: string;
  mimeType: string;
  language?: string;
  prompt?: string;
};

export type TranscribeResult = {
  text: string;
  provider: SttProvider;
  latencyMs: number;
};

export type SttFailureReason =
  | "not_configured"
  | "timeout"
  | "network"
  | "auth"
  | "rate_limited"
  | "server_error"
  | "invalid_response"
  | "invalid_audio";

export type TranscribeOutcome =
  | { ok: true; result: TranscribeResult }
  | { ok: false; reason: SttFailureReason };

export type TranscribeOptions = {
  fetchImpl?: typeof fetch;
  config?: SttConfig;
  timeoutMs?: Partial<Record<SttProvider, number>>;
};

export const STT_UNAVAILABLE_MESSAGE =
  "Layanan suara sedang gangguan. Silakan coba lagi nanti atau ketik pesan Anda.";

export const DEFAULT_STT_PROMPT =
  "omzet, laba kotor, laba bersih, margin, persediaan, pelanggan, invoice, revenue, spreadsheet, ROI, arus kas";

export const GROQ_TIMEOUT_MS = 25_000;
export const VPS_TIMEOUT_MS = 60_000;
export const MAX_AUDIO_BYTES = 10 * 1024 * 1024;

const GROQ_DEFAULT_BASE_URL = "https://api.groq.com/openai/v1";

type ProviderCallResult =
  | { ok: true; text: string }
  | { ok: false; reason: SttFailureReason };

function groqEndpoint(): string {
  const base = (process.env.STT_GROQ_BASE_URL?.trim() || GROQ_DEFAULT_BASE_URL)
    .replace(/\/+$/, "");
  return `${base}/audio/transcriptions`;
}

function vpsEndpoint(baseUrl: string): string {
  const base = baseUrl.trim().replace(/\/+$/, "");
  return base.endsWith("/v1")
    ? `${base}/audio/transcriptions`
    : `${base}/v1/audio/transcriptions`;
}

function buildFormData(input: TranscribeInput, model: string): FormData {
  const form = new FormData();
  form.append("file", input.audio, input.filename);
  form.append("model", model);
  form.append("response_format", "json");
  if (input.language && input.language.trim()) {
    form.append("language", input.language.trim());
  }
  const prompt = input.prompt ?? DEFAULT_STT_PROMPT;
  if (prompt) form.append("prompt", prompt);
  return form;
}

function isAbortError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return (
    err.name === "AbortError" ||
    err.name === "TimeoutError" ||
    err.message.toLowerCase().includes("aborted")
  );
}

async function callProvider(
  provider: SttProvider,
  input: TranscribeInput,
  config: SttConfig,
  fetchImpl: typeof fetch,
  timeoutMs: number,
  isCustomFetch = false,
): Promise<ProviderCallResult> {
  const apiKey = provider === "groq" ? config.groq.apiKey : config.vps.apiKey;
  if (!apiKey) return { ok: false, reason: "not_configured" };

  let endpoint: string;
  let model: string;
  if (provider === "groq") {
    endpoint = groqEndpoint();
    model = config.groq.model;
  } else {
    if (!config.vps.url) return { ok: false, reason: "not_configured" };
    endpoint = vpsEndpoint(config.vps.url);
    model = config.vps.model;
  }

  const allowPrivate = process.env.STT_ALLOW_PRIVATE_HOSTS?.trim() === "true";
  if (
    process.env.NODE_ENV === "production" &&
    !allowPrivate &&
    endpoint.toLowerCase().startsWith("http://")
  ) {
    return { ok: false, reason: "network" };
  }

  const safety = await validateSttUrlSafety(endpoint, {
    resolveDns: !isCustomFetch,
  });
  if (!safety.ok) {
    return { ok: false, reason: "network" };
  }

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const response = await fetchImpl(safety.url, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: buildFormData(input, model),
      redirect: "error",
      signal: controller.signal,
    });

    const status = response.status;

    if (status >= 200 && status < 300) {
      let payload: unknown;
      try {
        payload = await response.json();
      } catch {
        return { ok: false, reason: "invalid_response" };
      }
      if (
        payload &&
        typeof payload === "object" &&
        typeof (payload as { text?: unknown }).text === "string"
      ) {
        return { ok: true, text: (payload as { text: string }).text };
      }
      return { ok: false, reason: "invalid_response" };
    }

    if (status === 400 || status === 413) {
      if (provider === "vps" && status === 400) {
        const body = await response.text().catch(() => "");
        if (/model/i.test(body) && !/audio/i.test(body)) {
          return { ok: false, reason: "server_error" };
        }
      }
      return { ok: false, reason: "invalid_audio" };
    }

    if (status === 401 || status === 403) {
      return { ok: false, reason: "auth" };
    }
    if (status === 429) {
      return { ok: false, reason: "rate_limited" };
    }
    return { ok: false, reason: "server_error" };
  } catch (err) {
    if (timedOut || isAbortError(err)) {
      return { ok: false, reason: "timeout" };
    }
    return { ok: false, reason: "network" };
  } finally {
    clearTimeout(timer);
  }
}

function isProviderConfigured(provider: SttProvider, config: SttConfig): boolean {
  return provider === "groq"
    ? Boolean(config.groq.apiKey)
    : Boolean(config.vps.apiKey && config.vps.url);
}

export async function transcribeWithFallback(
  input: TranscribeInput,
  options: TranscribeOptions = {},
): Promise<TranscribeOutcome> {
  const config = options.config ?? (await resolveSttConfig());
  const fetchImpl = options.fetchImpl ?? fetch;

  const candidates = config.order.filter((provider) =>
    isProviderConfigured(provider, config),
  );
  if (candidates.length === 0) {
    return { ok: false, reason: "not_configured" };
  }

  let lastReason: SttFailureReason = "not_configured";

  for (const provider of candidates) {
    const timeoutMs =
      options.timeoutMs?.[provider] ??
      (provider === "groq" ? GROQ_TIMEOUT_MS : VPS_TIMEOUT_MS);
    const startedAt = Date.now();
    const result = await callProvider(
      provider,
      input,
      config,
      fetchImpl,
      timeoutMs,
      options.fetchImpl !== undefined && options.fetchImpl !== fetch,
    );
    const latencyMs = Date.now() - startedAt;

    if (result.ok) {
      console.info("[STT_PROVIDER_OK]", {
        provider,
        latencyMs,
        sizeBytes: input.audio.size,
      });
      return {
        ok: true,
        result: { text: result.text, provider, latencyMs },
      };
    }

    lastReason = result.reason;
    console.warn("[STT_PROVIDER_FAILED]", {
      provider,
      reason: result.reason,
      latencyMs,
      sizeBytes: input.audio.size,
    });

    if (result.reason === "invalid_audio") {
      return { ok: false, reason: "invalid_audio" };
    }
  }

  return { ok: false, reason: lastReason };
}

export function createSilentWav(
  durationMs = 500,
  sampleRate = 16_000,
): Blob {
  const samples = Math.max(1, Math.floor((sampleRate * durationMs) / 1000));
  const dataSize = samples * 2;
  const buffer = Buffer.alloc(44 + dataSize);
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(dataSize, 40);
  return new Blob([new Uint8Array(buffer)], { type: "audio/wav" });
}

export type ProbeResult =
  | { ok: true; latencyMs: number }
  | { ok: false; reason: SttFailureReason };

export async function probeSttProvider(
  provider: SttProvider,
  options: Omit<TranscribeOptions, "config"> & { config?: SttConfig } = {},
): Promise<ProbeResult> {
  const config = options.config ?? (await resolveSttConfig());
  if (!isProviderConfigured(provider, config)) {
    return { ok: false, reason: "not_configured" };
  }
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs =
    options.timeoutMs?.[provider] ??
    (provider === "groq" ? GROQ_TIMEOUT_MS : VPS_TIMEOUT_MS);
  const startedAt = Date.now();
  const audio = createSilentWav();
  const result = await callProvider(
    provider,
    {
      audio,
      filename: "probe.wav",
      mimeType: "audio/wav",
      prompt: "",
    },
    config,
    fetchImpl,
    timeoutMs,
    options.fetchImpl !== undefined && options.fetchImpl !== fetch,
  );
  const latencyMs = Date.now() - startedAt;
  if (result.ok) return { ok: true, latencyMs };
  return { ok: false, reason: result.reason };
}
