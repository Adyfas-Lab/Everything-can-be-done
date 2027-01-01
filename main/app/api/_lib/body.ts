import { jsonError } from "@/lib/api-error";

export const DEFAULT_MAX_JSON_BYTES = 64 * 1024;

export type ReadJsonResult =
  | { ok: true; data: unknown }
  | { ok: false; response: Response };

export async function readJsonBodyWithLimit(
  request: Request,
  maxBytes: number = DEFAULT_MAX_JSON_BYTES,
): Promise<ReadJsonResult> {
  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const declared = Number(contentLengthHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      return {
        ok: false,
        response: jsonError(
          "VALIDATION_ERROR",
          `Payload exceeds maximum ${Math.round(maxBytes / 1024)} KB.`,
          413,
        ),
      };
    }
  }

  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return {
      ok: false,
      response: jsonError("INVALID_JSON", "Invalid JSON body.", 400),
    };
  }

  if (Buffer.byteLength(rawBody, "utf8") > maxBytes) {
    return {
      ok: false,
      response: jsonError(
        "VALIDATION_ERROR",
        `Payload exceeds maximum ${Math.round(maxBytes / 1024)} KB.`,
        413,
      ),
    };
  }

  try {
    return { ok: true, data: JSON.parse(rawBody) as unknown };
  } catch {
    return {
      ok: false,
      response: jsonError("INVALID_JSON", "Invalid JSON body.", 400),
    };
  }
}
