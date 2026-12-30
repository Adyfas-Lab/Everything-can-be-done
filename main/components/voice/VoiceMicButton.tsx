"use client";

import { Loader2, Mic, Square } from "lucide-react";

export type VoiceStatus = "idle" | "recording" | "transcribing";

type VoiceMicButtonProps = {
  status: VoiceStatus;
  unavailable: boolean;
  disabled?: boolean;
  supported?: boolean;
  onClick: () => void;
  size?: "sm" | "md";
  radius?: "md" | "lg";
  tone?: "default" | "welcome";
  className?: string;
};

export function VoiceMicButton({
  status,
  unavailable,
  disabled = false,
  supported = true,
  onClick,
  size = "md",
  radius = "lg",
  tone = "default",
  className = "",
}: VoiceMicButtonProps) {
  const blocked = disabled || unavailable || supported === false;
  const isDisabled = blocked || status === "transcribing";

  const idleTone =
    tone === "welcome"
      ? "border-[#e5e8ed] bg-white text-[#5b6571] hover:bg-[#f5f7fa] hover:text-[#17191c]"
      : "border-line bg-surface text-ink-secondary hover:bg-surface-hover hover:text-ink";

  let stateTone: string;
  if (blocked) {
    stateTone = `${idleTone} cursor-not-allowed opacity-40`;
  } else if (status === "recording") {
    stateTone = "border-danger bg-danger text-white hover:bg-[#a10f33]";
  } else if (status === "transcribing") {
    stateTone =
      tone === "welcome"
        ? "border-[#e5e8ed] bg-white text-ink-muted"
        : "border-line bg-surface text-ink-muted";
  } else {
    stateTone = idleTone;
  }

  const label = unavailable
    ? "Layanan suara sedang gangguan"
    : status === "recording"
      ? "Hentikan rekaman"
      : status === "transcribing"
        ? "Mengubah suara menjadi teks"
        : "Rekam pesan suara";

  const sizeClass = size === "sm" ? "h-7 w-7" : "h-8 w-8";
  const radiusClass = radius === "md" ? "rounded-md" : "rounded-lg";
  const iconClass = size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4";

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={isDisabled}
      aria-label={label}
      title={label}
      aria-pressed={status === "recording"}
      className={`grid ${sizeClass} flex-none place-items-center border ${radiusClass} transition-colors ${stateTone} ${className}`}
    >
      {status === "transcribing" && !blocked ? (
        <Loader2
          className={`${iconClass} animate-spin motion-reduce:animate-none`}
          strokeWidth={1.75}
          aria-hidden="true"
        />
      ) : status === "recording" && !blocked ? (
        <Square
          className={`${iconClass} fill-current`}
          strokeWidth={1.75}
          aria-hidden="true"
        />
      ) : (
        <Mic className={iconClass} strokeWidth={1.5} aria-hidden="true" />
      )}
    </button>
  );
}
