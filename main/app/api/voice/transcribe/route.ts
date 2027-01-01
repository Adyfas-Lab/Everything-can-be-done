import { hasValidAudioMagicBytes } from "@/app/api/_lib/audio";
import { checkSlidingWindowRateLimit } from "@/app/api/_lib/rate-limit";
import { apiErrorToResponse, AppApiError } from "@/lib/api-error";
import { checkSameOrigin, requireUser } from "@/lib/auth/server";
import { resolveAccountContext } from "@/lib/db/services/account";
import {
  MAX_AUDIO_BYTES,
  STT_UNAVAILABLE_MESSAGE,
  transcribeWithFallback,
} from "@/lib/voice/stt";

const ALLOWED_MIME_TYPES = new Set([
  "audio/webm",
  "audio/mp4",
  "audio/ogg",
  "audio/mpeg",
  "audio/wav",
  "audio/x-m4a",
]);

const EXTENSION_MIME: Record<string, string> = {
  webm: "audio/webm",
  mp4: "audio/mp4",
  m4a: "audio/mp4",
  ogg: "audio/ogg",
  oga: "audio/ogg",
  mpeg: "audio/mpeg",
  mp3: "audio/mpeg",
  wav: "audio/wav",
};

const INVALID_AUDIO_MESSAGE = "Audio tidak dapat diproses. Coba rekam ulang.";
const AUDIO_TOO_LARGE_MESSAGE = "Rekaman terlalu besar. Coba lebih singkat.";

function sttErrorResponse(
  code: "INVALID_AUDIO" | "AUDIO_TOO_LARGE" | "STT_UNAVAILABLE",
  message: string,
  status: number,
): Response {
  return Response.json({ error: { code, message } }, { status });
}

function normalizeMimeType(value: string | null | undefined): string {
  return (value ?? "").split(";")[0].trim().toLowerCase();
}

function resolveAudioMime(file: Blob, filename: string): string | null {
  const fromType = normalizeMimeType(file.type);
  if (ALLOWED_MIME_TYPES.has(fromType)) return fromType;

  const extension = filename.includes(".")
    ? filename.split(".").pop()?.toLowerCase() ?? ""
    : "";
  const fromExtension = EXTENSION_MIME[extension];
  return fromExtension && ALLOWED_MIME_TYPES.has(fromExtension)
    ? fromExtension
    : null;
}

function fallbackFilename(mimeType: string): string {
  if (mimeType === "audio/mp4" || mimeType === "audio/x-m4a") return "voice.m4a";
  if (mimeType === "audio/ogg") return "voice.ogg";
  if (mimeType === "audio/mpeg") return "voice.mp3";
  if (mimeType === "audio/wav") return "voice.wav";
  return "voice.webm";
}

export async function POST(request: Request) {
  try {
    checkSameOrigin(request);
  } catch (err) {
    return apiErrorToResponse(err);
  }

  let userId = "";
  try {
    const user = await requireUser();
    userId = user.id;
    const context = await resolveAccountContext(user);
    if (!context.limits.isActive) {
      throw new AppApiError("ACCOUNT_INACTIVE", "Account is inactive.", 403);
    }
  } catch (err) {
    return apiErrorToResponse(err);
  }

  const rate = checkSlidingWindowRateLimit({
    key: `voice-transcribe:${userId}`,
    limit: 20,
    windowMs: 60_000,
  });
  if (!rate.ok) {
    return Response.json(
      {
        error: {
          code: "RATE_LIMITED",
          message: "Terlalu banyak permintaan suara. Coba lagi dalam 1 menit.",
        },
      },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      },
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return sttErrorResponse("INVALID_AUDIO", INVALID_AUDIO_MESSAGE, 400);
  }

  const file = formData.get("file");
  if (!(file instanceof Blob) || file.size === 0) {
    return sttErrorResponse("INVALID_AUDIO", INVALID_AUDIO_MESSAGE, 400);
  }

  if (file.size > MAX_AUDIO_BYTES) {
    return sttErrorResponse("AUDIO_TOO_LARGE", AUDIO_TOO_LARGE_MESSAGE, 413);
  }

  const isNamedFile = file instanceof File && typeof file.name === "string";
  const rawNamed = isNamedFile
    ? file.name
    : typeof formData.get("filename") === "string"
      ? (formData.get("filename") as string)
      : "";

  const providedName = rawNamed.trim();
  const mimeType = resolveAudioMime(file, providedName);

  if (!mimeType) {
    return sttErrorResponse("INVALID_AUDIO", INVALID_AUDIO_MESSAGE, 400);
  }
  const headerBytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (!hasValidAudioMagicBytes(headerBytes)) {
    return sttErrorResponse("INVALID_AUDIO", INVALID_AUDIO_MESSAGE, 400);
  }
  const filename = providedName || fallbackFilename(mimeType);

  const rawLanguage = formData.get("language");
  const language =
    typeof rawLanguage === "string" &&
    (rawLanguage.trim().toLowerCase() === "id" ||
      rawLanguage.trim().toLowerCase() === "en")
      ? rawLanguage.trim().toLowerCase()
      : undefined;

  const outcome = await transcribeWithFallback({
    audio: file,
    filename,
    mimeType,
    language,
  });

  if (outcome.ok) {
    return Response.json({
      text: outcome.result.text,
      provider: outcome.result.provider,
    });
  }

  console.warn("[STT_TRANSCRIBE_FAILED]", {
    reason: outcome.reason,
    sizeBytes: file.size,
    mimeType,
  });

  if (outcome.reason === "invalid_audio") {
    return sttErrorResponse("INVALID_AUDIO", INVALID_AUDIO_MESSAGE, 400);
  }

  return sttErrorResponse(
    "STT_UNAVAILABLE",
    STT_UNAVAILABLE_MESSAGE,
    503,
  );
}
