"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AUDIO_TOO_LARGE_MESSAGE,
  COOLDOWN_MS,
  COOLDOWN_STORAGE_KEY,
  EMPTY_RECORDING_MESSAGE,
  EMPTY_TRANSCRIPT_MESSAGE,
  FETCH_TIMEOUT_MS,
  FORBIDDEN_MESSAGE,
  INVALID_AUDIO_MESSAGE,
  MAX_AUDIO_BYTES,
  MAX_RECORDING_MS,
  MIC_BUSY_MESSAGE,
  MIC_INSECURE_CONTEXT_MESSAGE,
  MIC_NOT_FOUND_MESSAGE,
  MIC_PERMISSION_DENIED_MESSAGE,
  MIC_UNSUPPORTED_MESSAGE,
  SESSION_EXPIRED_MESSAGE,
  STT_UNAVAILABLE_MESSAGE,
  VOICE_GENERIC_ERROR_MESSAGE,
  VOICE_START_FAILED_MESSAGE,
} from "./voice-messages";
import type { VoiceStatus } from "./VoiceMicButton";

const MIME_CANDIDATES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4",
  "audio/ogg;codecs=opus",
];

export type UseVoiceRecorderOptions = {
  disabled?: boolean;
  onTranscript: (text: string) => void;
};

export type UseVoiceRecorderResult = {
  status: VoiceStatus;
  unavailable: boolean;
  supported: boolean;
  message: string | null;
  elapsedMs: number;
  analyser: AnalyserNode | null;
  start: () => Promise<void>;
  stop: () => void;
  cancel: () => void;
  clearMessage: () => void;
};

function normalizeMime(value: string): string {
  return (value || "audio/webm").split(";")[0].trim().toLowerCase();
}

function filenameForMime(mimeType: string): string {
  if (mimeType === "audio/mp4" || mimeType === "audio/x-m4a") return "voice.m4a";
  if (mimeType === "audio/ogg") return "voice.ogg";
  if (mimeType === "audio/mpeg") return "voice.mp3";
  if (mimeType === "audio/wav") return "voice.wav";
  return "voice.webm";
}

function mediaErrorMessage(err: unknown): string {
  const name =
    err && typeof err === "object" && "name" in err
      ? String((err as { name?: unknown }).name)
      : "";
  switch (name) {
    case "NotAllowedError":
    case "SecurityError":
      return MIC_PERMISSION_DENIED_MESSAGE;
    case "NotFoundError":
    case "DevicesNotFoundError":
      return MIC_NOT_FOUND_MESSAGE;
    case "NotReadableError":
    case "TrackStartError":
      return MIC_BUSY_MESSAGE;
    case "OverconstrainedError":
      return MIC_NOT_FOUND_MESSAGE;
    default:
      return VOICE_START_FAILED_MESSAGE;
  }
}

function errorCodeFromPayload(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const record = payload as Record<string, unknown>;
  const nested =
    record.error && typeof record.error === "object"
      ? (record.error as Record<string, unknown>)
      : null;
  if (typeof nested?.code === "string") return nested.code;
  if (typeof record.code === "string") return record.code;
  return null;
}

export function useVoiceRecorder({
  disabled = false,
  onTranscript,
}: UseVoiceRecorderOptions): UseVoiceRecorderResult {
  const [status, setStatus] = useState<VoiceStatus>("idle");
  const [unavailable, setUnavailable] = useState(false);
  const [supported, setSupported] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);

  const statusRef = useRef<VoiceStatus>("idle");
  const unavailableRef = useRef(false);
  const mountedRef = useRef(true);
  const disabledRef = useRef(disabled);
  const onTranscriptRef = useRef(onTranscript);

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const timerRef = useRef<number | null>(null);
  const cooldownTimerRef = useRef<number | null>(null);
  const startedAtRef = useRef(0);
  const canceledRef = useRef(false);
  const stopRequestedRef = useRef(false);
  const fetchAbortRef = useRef<AbortController | null>(null);
  const fetchTimeoutRef = useRef<number | null>(null);
  const stopRef = useRef<() => void>(() => undefined);
  const transcribeRef = useRef<
    (blob: Blob, filename: string) => Promise<void>
  >(async () => undefined);

  useEffect(() => {
    disabledRef.current = disabled;
  }, [disabled]);

  useEffect(() => {
    onTranscriptRef.current = onTranscript;
  }, [onTranscript]);

  const setStatusSafe = useCallback((next: VoiceStatus) => {
    statusRef.current = next;
    if (mountedRef.current) setStatus(next);
  }, []);

  const clearRecordingTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const clearCooldownTimer = useCallback(() => {
    if (cooldownTimerRef.current !== null) {
      window.clearTimeout(cooldownTimerRef.current);
      cooldownTimerRef.current = null;
    }
  }, []);

  const cleanupStream = useCallback(() => {
    const stream = streamRef.current;
    streamRef.current = null;
    stream?.getTracks().forEach((track) => {
      try {
        track.stop();
      } catch {
        // ignore already-stopped tracks
      }
    });
  }, []);

  const cleanupAudio = useCallback(() => {
    const ctx = audioCtxRef.current;
    audioCtxRef.current = null;
    if (ctx) {
      void ctx.close().catch(() => undefined);
    }
    if (mountedRef.current) setAnalyser(null);
  }, []);

  const scheduleCooldown = useCallback(
    (remainingMs: number) => {
      clearCooldownTimer();
      cooldownTimerRef.current = window.setTimeout(
        () => {
          cooldownTimerRef.current = null;
          unavailableRef.current = false;
          if (mountedRef.current) setUnavailable(false);
          try {
            sessionStorage.removeItem(COOLDOWN_STORAGE_KEY);
          } catch {
            // sessionStorage unavailable
          }
        },
        Math.max(0, remainingMs),
      );
    },
    [clearCooldownTimer],
  );

  const markUnavailable = useCallback(() => {
    unavailableRef.current = true;
    if (mountedRef.current) setUnavailable(true);
    try {
      sessionStorage.setItem(
        COOLDOWN_STORAGE_KEY,
        String(Date.now() + COOLDOWN_MS),
      );
    } catch {
      // sessionStorage unavailable
    }
    scheduleCooldown(COOLDOWN_MS);
  }, [scheduleCooldown]);

  const transcribe = useCallback(
    async (blob: Blob, filename: string) => {
      if (!mountedRef.current) return;
      setStatusSafe("transcribing");

      const formData = new FormData();
      formData.append("file", blob, filename);

      const controller = new AbortController();
      fetchAbortRef.current = controller;
      const timeoutId = window.setTimeout(() => {
        controller.abort();
      }, FETCH_TIMEOUT_MS);
      fetchTimeoutRef.current = timeoutId;

      try {
        const response = await fetch("/api/voice/transcribe", {
          method: "POST",
          body: formData,
          signal: controller.signal,
        });

        let payload: unknown = null;
        try {
          payload = await response.json();
        } catch {
          payload = null;
        }

        if (!mountedRef.current) return;

        if (response.ok) {
          const text =
            payload &&
            typeof payload === "object" &&
            typeof (payload as { text?: unknown }).text === "string"
              ? (payload as { text: string }).text.trim()
              : "";
          if (!text) {
            setMessage(EMPTY_TRANSCRIPT_MESSAGE);
            setStatusSafe("idle");
            return;
          }
          setMessage(null);
          setStatusSafe("idle");
          onTranscriptRef.current(text);
          return;
        }

        const code = errorCodeFromPayload(payload);

        if (response.status === 503 || code === "STT_UNAVAILABLE") {
          markUnavailable();
          setMessage(STT_UNAVAILABLE_MESSAGE);
          setStatusSafe("idle");
          return;
        }
        if (response.status === 400 || code === "INVALID_AUDIO") {
          setMessage(INVALID_AUDIO_MESSAGE);
          setStatusSafe("idle");
          return;
        }
        if (response.status === 413 || code === "AUDIO_TOO_LARGE") {
          setMessage(AUDIO_TOO_LARGE_MESSAGE);
          setStatusSafe("idle");
          return;
        }
        if (response.status === 401) {
          setMessage(SESSION_EXPIRED_MESSAGE);
          setStatusSafe("idle");
          return;
        }
        if (response.status === 403) {
          setMessage(FORBIDDEN_MESSAGE);
          setStatusSafe("idle");
          return;
        }
        if (response.status >= 500) {
          markUnavailable();
          setMessage(STT_UNAVAILABLE_MESSAGE);
          setStatusSafe("idle");
          return;
        }

        setMessage(VOICE_GENERIC_ERROR_MESSAGE);
        setStatusSafe("idle");
      } catch {
        if (!mountedRef.current) return;
        // Network failure, timeout, or abort from a live page: treat as outage.
        markUnavailable();
        setMessage(STT_UNAVAILABLE_MESSAGE);
        setStatusSafe("idle");
      } finally {
        window.clearTimeout(timeoutId);
        if (fetchTimeoutRef.current === timeoutId) {
          fetchTimeoutRef.current = null;
        }
        if (fetchAbortRef.current === controller) {
          fetchAbortRef.current = null;
        }
      }
    },
    [markUnavailable, setStatusSafe],
  );

  const stop = useCallback(() => {
    if (statusRef.current !== "recording" || stopRequestedRef.current) return;
    stopRequestedRef.current = true;
    clearRecordingTimer();

    const recorder = recorderRef.current;
    if (!recorder || recorder.state === "inactive") {
      stopRequestedRef.current = false;
      cleanupStream();
      cleanupAudio();
      setStatusSafe("idle");
      return;
    }

    setStatusSafe("transcribing");
    try {
      recorder.stop();
    } catch {
      stopRequestedRef.current = false;
      recorderRef.current = null;
      cleanupStream();
      cleanupAudio();
      setMessage(VOICE_START_FAILED_MESSAGE);
      setStatusSafe("idle");
    }
  }, [clearRecordingTimer, cleanupAudio, cleanupStream, setStatusSafe]);

  const cancel = useCallback(() => {
    if (statusRef.current !== "recording") return;
    canceledRef.current = true;
    stopRequestedRef.current = true;
    clearRecordingTimer();
    chunksRef.current = [];

    const recorder = recorderRef.current;
    recorderRef.current = null;
    if (recorder) {
      recorder.ondataavailable = null;
      recorder.onstop = null;
      recorder.onerror = null;
      if (recorder.state !== "inactive") {
        try {
          recorder.stop();
        } catch {
          // ignore
        }
      }
    }

    cleanupStream();
    cleanupAudio();
    setElapsedMs(0);
    setStatusSafe("idle");
    stopRequestedRef.current = false;
    canceledRef.current = false;
  }, [clearRecordingTimer, cleanupAudio, cleanupStream, setStatusSafe]);

  const start = useCallback(async () => {
    if (
      disabledRef.current ||
      unavailableRef.current ||
      statusRef.current !== "idle"
    ) {
      return;
    }
    if (typeof window === "undefined" || typeof navigator === "undefined") {
      return;
    }

    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setSupported(false);
      setMessage(MIC_UNSUPPORTED_MESSAGE);
      return;
    }

    if (window.isSecureContext === false) {
      setMessage(MIC_INSECURE_CONTEXT_MESSAGE);
      return;
    }

    setMessage(null);

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch (err) {
      if (mountedRef.current) setMessage(mediaErrorMessage(err));
      return;
    }

    if (!mountedRef.current || disabledRef.current) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }

    streamRef.current = stream;

    let mimeType: string | undefined;
    try {
      mimeType = MIME_CANDIDATES.find((candidate) => {
        try {
          return MediaRecorder.isTypeSupported(candidate);
        } catch {
          return false;
        }
      });
    } catch {
      mimeType = undefined;
    }

    let recorder: MediaRecorder;
    try {
      recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
    } catch {
      try {
        recorder = new MediaRecorder(stream);
        mimeType = undefined;
      } catch {
        cleanupStream();
        setMessage(VOICE_START_FAILED_MESSAGE);
        return;
      }
    }

    const actualMime = normalizeMime(recorder.mimeType || mimeType || "audio/webm");
    const filename = filenameForMime(actualMime);

    chunksRef.current = [];
    canceledRef.current = false;
    stopRequestedRef.current = false;
    recorderRef.current = recorder;

    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        chunksRef.current.push(event.data);
      }
    };

    recorder.onerror = () => {
      clearRecordingTimer();
      recorderRef.current = null;
      cleanupStream();
      cleanupAudio();
      if (mountedRef.current) {
        setMessage(VOICE_START_FAILED_MESSAGE);
        setElapsedMs(0);
      }
      stopRequestedRef.current = false;
      setStatusSafe("idle");
    };

    recorder.onstop = () => {
      stopRequestedRef.current = false;
      clearRecordingTimer();
      const chunks = chunksRef.current;
      chunksRef.current = [];
      recorderRef.current = null;
      cleanupStream();
      cleanupAudio();

      const blob = new Blob(chunks, { type: actualMime });
      if (canceledRef.current) {
        canceledRef.current = false;
        if (mountedRef.current) {
          setElapsedMs(0);
          setStatusSafe("idle");
        }
        return;
      }
      if (blob.size === 0) {
        if (mountedRef.current) {
          setMessage(EMPTY_RECORDING_MESSAGE);
          setStatusSafe("idle");
        }
        return;
      }
      if (blob.size > MAX_AUDIO_BYTES) {
        if (mountedRef.current) {
          setMessage(AUDIO_TOO_LARGE_MESSAGE);
          setStatusSafe("idle");
        }
        return;
      }
      void transcribeRef.current(blob, filename);
    };

    try {
      const AudioCtor =
        window.AudioContext ||
        (
          window as typeof window & {
            webkitAudioContext?: typeof AudioContext;
          }
        ).webkitAudioContext;
      if (AudioCtor) {
        const ctx = new AudioCtor();
        audioCtxRef.current = ctx;
        if (ctx.state === "suspended") {
          void ctx.resume().catch(() => undefined);
        }
        const source = ctx.createMediaStreamSource(stream);
        const node = ctx.createAnalyser();
        node.fftSize = 256;
        node.smoothingTimeConstant = 0.75;
        source.connect(node);
        if (mountedRef.current) setAnalyser(node);
      }
    } catch {
      cleanupAudio();
    }

    startedAtRef.current = Date.now();
    setElapsedMs(0);

    try {
      recorder.start(250);
    } catch {
      recorderRef.current = null;
      chunksRef.current = [];
      cleanupStream();
      cleanupAudio();
      setMessage(VOICE_START_FAILED_MESSAGE);
      return;
    }

    setStatusSafe("recording");
    timerRef.current = window.setInterval(() => {
      const elapsed = Date.now() - startedAtRef.current;
      if (mountedRef.current) {
        setElapsedMs(Math.min(elapsed, MAX_RECORDING_MS));
      }
      if (elapsed >= MAX_RECORDING_MS) {
        stopRef.current();
      }
    }, 200);
  }, [cleanupAudio, cleanupStream, clearRecordingTimer, setStatusSafe]);

  useEffect(() => {
    stopRef.current = stop;
  }, [stop]);

  useEffect(() => {
    transcribeRef.current = transcribe;
  }, [transcribe]);

  useEffect(() => {
    mountedRef.current = true;

    // Defer client-only initialization so it does not trigger a synchronous
    // cascading render from the effect body (and stays SSR-consistent).
    const initTimer = window.setTimeout(() => {
      if (!mountedRef.current) return;

      try {
        const raw = sessionStorage.getItem(COOLDOWN_STORAGE_KEY);
        const until = raw ? Number(raw) : Number.NaN;
        const remaining = Number.isFinite(until) ? until - Date.now() : 0;
        if (remaining > 0) {
          unavailableRef.current = true;
          setUnavailable(true);
          scheduleCooldown(remaining);
        } else if (raw) {
          sessionStorage.removeItem(COOLDOWN_STORAGE_KEY);
        }
      } catch {
        // sessionStorage unavailable
      }

      const supports =
        typeof navigator !== "undefined" &&
        Boolean(navigator.mediaDevices?.getUserMedia) &&
        typeof MediaRecorder !== "undefined";
      if (!supports) {
        setSupported(false);
        setMessage(MIC_UNSUPPORTED_MESSAGE);
      }
    }, 0);

    return () => {
      window.clearTimeout(initTimer);
      mountedRef.current = false;
      clearRecordingTimer();
      clearCooldownTimer();
      if (fetchTimeoutRef.current !== null) {
        window.clearTimeout(fetchTimeoutRef.current);
        fetchTimeoutRef.current = null;
      }
      fetchAbortRef.current?.abort();
      const recorder = recorderRef.current;
      recorderRef.current = null;
      if (recorder) {
        recorder.ondataavailable = null;
        recorder.onstop = null;
        recorder.onerror = null;
        if (recorder.state !== "inactive") {
          try {
            recorder.stop();
          } catch {
            // ignore
          }
        }
      }
      cleanupStream();
      cleanupAudio();
    };
  }, [
    clearCooldownTimer,
    clearRecordingTimer,
    cleanupAudio,
    cleanupStream,
    scheduleCooldown,
  ]);

  useEffect(() => {
    if (status !== "recording") return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        cancel();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [status, cancel]);

  const clearMessage = useCallback(() => setMessage(null), []);

  return {
    status,
    unavailable,
    supported,
    message,
    elapsedMs,
    analyser,
    start,
    stop,
    cancel,
    clearMessage,
  };
}
