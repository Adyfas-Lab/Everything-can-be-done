export const MAX_RECORDING_MS = 60_000;
export const MAX_AUDIO_BYTES = 10 * 1024 * 1024;
export const FETCH_TIMEOUT_MS = 75_000;
export const COOLDOWN_MS = 60_000;
export const COOLDOWN_STORAGE_KEY = "athena_stt_cooldown_until";

export const MIC_PERMISSION_DENIED_MESSAGE =
  "Izin mikrofon ditolak. Aktifkan izin mikrofon di browser lalu coba lagi.";
export const MIC_NOT_FOUND_MESSAGE =
  "Mikrofon tidak ditemukan. Pastikan mikrofon terpasang lalu coba lagi.";
export const MIC_BUSY_MESSAGE = "Mikrofon sedang dipakai aplikasi lain.";
export const MIC_UNSUPPORTED_MESSAGE =
  "Browser ini belum mendukung perekaman suara. Silakan ketik pesan Anda.";
export const MIC_INSECURE_CONTEXT_MESSAGE =
  "Suara hanya bisa dipakai melalui HTTPS atau localhost.";
export const EMPTY_TRANSCRIPT_MESSAGE =
  "Suara tidak terdengar. Coba bicara lebih dekat ke mikrofon.";
export const STT_UNAVAILABLE_MESSAGE =
  "Layanan suara sedang gangguan. Silakan coba lagi nanti atau ketik pesan Anda.";
export const INVALID_AUDIO_MESSAGE =
  "Audio tidak dapat diproses. Coba rekam ulang.";
export const AUDIO_TOO_LARGE_MESSAGE =
  "Rekaman terlalu besar. Coba lebih singkat.";
export const SESSION_EXPIRED_MESSAGE =
  "Sesi berakhir. Silakan masuk kembali.";
export const FORBIDDEN_MESSAGE = "Permintaan tidak diizinkan.";
export const EMPTY_RECORDING_MESSAGE = "Rekaman kosong. Coba lagi.";
export const VOICE_START_FAILED_MESSAGE =
  "Perekaman suara gagal dimulai. Coba lagi.";
export const VOICE_GENERIC_ERROR_MESSAGE =
  "Permintaan suara gagal. Coba lagi.";

export function formatVoiceDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}
