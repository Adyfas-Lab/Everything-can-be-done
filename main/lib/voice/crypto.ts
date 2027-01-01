import "server-only";
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const PREFIX = "v1";
const IV_BYTES = 12;
const TAG_BYTES = 16;
const KEY_BYTES = 32;

export class SettingsSecretMissingError extends Error {
  readonly code = "SETTINGS_SECRET_MISSING";

  constructor() {
    super("STT_SETTINGS_SECRET belum diset atau tidak valid.");
    this.name = "SettingsSecretMissingError";
  }
}

/**
 * STT_SETTINGS_SECRET must be either a base64-encoded 32-byte key (e.g.
 * `openssl rand -base64 32`) or a string of at least 32 bytes that is hashed
 * with SHA-256 into a 32-byte AES-256 key.
 */
export function deriveEncryptionKey(
  secret: string | null | undefined,
): Buffer | null {
  const value = secret?.trim();
  if (!value) return null;

  if (/^[A-Za-z0-9+/]+={0,2}$/.test(value) && value.length % 4 === 0) {
    const decoded = Buffer.from(value, "base64");
    if (
      decoded.length === KEY_BYTES &&
      decoded.toString("base64") === value
    ) {
      return decoded;
    }
  }

  if (Buffer.byteLength(value, "utf8") >= 32) {
    return createHash("sha256").update(value, "utf8").digest();
  }

  return null;
}

export function isValidSettingsSecret(
  secret: string | null | undefined = process.env.STT_SETTINGS_SECRET,
): boolean {
  return deriveEncryptionKey(secret) !== null;
}

export function encryptSecret(
  plaintext: string,
  secret: string | null | undefined = process.env.STT_SETTINGS_SECRET,
): string {
  const key = deriveEncryptionKey(secret);
  if (!key) throw new SettingsSecretMissingError();

  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv, {
    authTagLength: TAG_BYTES,
  });
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return [
    PREFIX,
    iv.toString("base64"),
    tag.toString("base64"),
    ciphertext.toString("base64"),
  ].join(":");
}

export function decryptSecret(
  payload: string,
  secret: string | null | undefined = process.env.STT_SETTINGS_SECRET,
): string | null {
  const key = deriveEncryptionKey(secret);
  if (!key) return null;

  const parts = payload.split(":");
  if (parts.length !== 4 || parts[0] !== PREFIX) return null;

  try {
    const iv = Buffer.from(parts[1], "base64");
    const tag = Buffer.from(parts[2], "base64");
    const ciphertext = Buffer.from(parts[3], "base64");
    if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES) return null;

    const decipher = createDecipheriv(ALGORITHM, key, iv, {
      authTagLength: TAG_BYTES,
    });
    decipher.setAuthTag(tag);
    const plaintext = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]);
    return plaintext.toString("utf8");
  } catch {
    // Wrong key, tampered payload, or malformed ciphertext: never leak data.
    return null;
  }
}
