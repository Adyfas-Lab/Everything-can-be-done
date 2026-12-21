"use client";

import { useId, useState } from "react";
import type { InputFieldData } from "@/lib/ai-ui/schemas";
import { WidgetCardShell } from "./WidgetState";

export type InputFieldWidgetFullProps = {
  componentId: string;
  title: string;
  data?: InputFieldData;
  onSaveValue?: (
    componentId: string,
    value: number | string | null,
  ) => Promise<{ ok: boolean; error?: string }>;
  disabled?: boolean;
  loading?: boolean;
  error?: string | null;
};

function formatUnitSuffix(unit: InputFieldData["unit"]): string {
  if (unit === "rupiah") return "Rp";
  if (unit === "persen") return "%";
  if (unit === "angka") return "angka";
  return "";
}

function toDraft(val: number | string | null | undefined): string {
  if (val === null || val === undefined) return "";
  return String(val);
}

export function InputFieldWidget({
  componentId,
  title,
  data,
  onSaveValue,
  disabled = false,
  loading = false,
  error = null,
}: InputFieldWidgetFullProps) {
  const inputId = useId();
  const hintId = useId();
  const errorId = useId();

  const inputType = data?.inputType ?? "text";
  const isReadOnly = Boolean(data?.readOnly || data?.linkedFrom);
  const unitSuffix = formatUnitSuffix(data?.unit ?? null);

  const [draft, setDraft] = useState<string>(() => toDraft(data?.value));
  const [prevPropValue, setPrevPropValue] = useState(data?.value);
  const [saving, setSaving] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);

  if (prevPropValue !== data?.value) {
    setPrevPropValue(data?.value);
    setDraft(toDraft(data?.value));
    setFieldError(null);
  }

  const hintParts: string[] = [];
  if (inputType === "number") {
    if (data?.min !== null && data?.min !== undefined && data?.max !== null && data?.max !== undefined) {
      hintParts.push(`Rentang ${data.min} sampai ${data.max}`);
    } else if (data?.min !== null && data?.min !== undefined) {
      hintParts.push(`Minimal ${data.min}`);
    } else if (data?.max !== null && data?.max !== undefined) {
      hintParts.push(`Maksimal ${data.max}`);
    }
    if (unitSuffix) {
      hintParts.push(`Satuan: ${unitSuffix}`);
    }
  }
  if (isReadOnly) {
    hintParts.push("Nilai diterima otomatis dari link input lain.");
  }

  async function commitValue(rawDraft: string) {
    if (isReadOnly || disabled || !onSaveValue) return;
    setFieldError(null);

    let nextValue: number | string | null = null;
    if (inputType === "number") {
      const trimmed = rawDraft.trim();
      if (trimmed === "") {
        nextValue = null;
      } else {
        const parsed = Number(trimmed);
        if (!Number.isFinite(parsed)) {
          setFieldError("Masukkan angka yang valid.");
          return;
        }
        if (data?.min !== null && data?.min !== undefined && parsed < data.min) {
          setFieldError(`Nilai tidak boleh kurang dari ${data.min}.`);
          return;
        }
        if (data?.max !== null && data?.max !== undefined && parsed > data.max) {
          setFieldError(`Nilai tidak boleh lebih dari ${data.max}.`);
          return;
        }
        nextValue = parsed;
      }
    } else if (inputType === "select") {
      nextValue = rawDraft === "" ? null : rawDraft;
    } else {
      const trimmed = rawDraft.trim();
      if (trimmed.length > 500) {
        setFieldError("Teks maksimal 500 karakter.");
        return;
      }
      nextValue = trimmed === "" ? null : trimmed;
    }

    if (nextValue === (data?.value ?? null)) {
      return;
    }

    setSaving(true);
    const res = await onSaveValue(componentId, nextValue);
    setSaving(false);
    if (!res.ok) {
      setFieldError(res.error ?? "Gagal menyimpan nilai input.");
    }
  }

  const describedBy = [
    hintParts.length > 0 ? hintId : null,
    fieldError ? errorId : null,
  ]
    .filter(Boolean)
    .join(" ") || undefined;

  return (
    <WidgetCardShell
      title={title}
      loading={loading}
      error={error}
      badge={
        isReadOnly ? (
          <span className="inline-flex items-center rounded-md border border-accent/25 bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent-hover">
            Dari input
          </span>
        ) : saving ? (
          <span className="text-xs text-ink-secondary">Menyimpan...</span>
        ) : null
      }
    >
      <div className="space-y-2">
        <label
          htmlFor={inputId}
          className="block text-xs font-medium text-ink-secondary"
        >
          {title}
        </label>

        {isReadOnly ? (
          <div
            id={inputId}
            aria-describedby={describedBy}
            className="flex min-h-[44px] items-center justify-between gap-2 rounded-xl border border-line bg-surface-sunken px-3.5 text-sm font-medium text-ink tabular-nums"
          >
            <span>
              {data?.value === null || data?.value === undefined || data.value === ""
                ? "Belum ada nilai"
                : String(data.value)}
            </span>
            {unitSuffix && data?.value !== null && data?.value !== undefined && (
              <span className="text-xs font-normal text-ink-secondary">
                {unitSuffix}
              </span>
            )}
          </div>
        ) : inputType === "select" ? (
          <select
            id={inputId}
            value={draft}
            disabled={disabled || saving}
            aria-invalid={Boolean(fieldError)}
            aria-describedby={describedBy}
            onChange={(e) => {
              const next = e.target.value;
              setDraft(next);
              void commitValue(next);
            }}
            className="block min-h-[44px] w-full rounded-xl border border-line-strong bg-surface px-3 text-sm text-ink focus:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:bg-surface-sunken disabled:opacity-60"
          >
            <option value="">{data?.placeholder || "Pilih opsi..."}</option>
            {(data?.options ?? []).map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        ) : (
          <div className="flex items-center gap-2">
            <input
              id={inputId}
              type={inputType === "number" ? "number" : "text"}
              value={draft}
              min={inputType === "number" && data?.min !== null && data?.min !== undefined ? data.min : undefined}
              max={inputType === "number" && data?.max !== null && data?.max !== undefined ? data.max : undefined}
              step={inputType === "number" && data?.step !== null && data?.step !== undefined ? data.step : undefined}
              disabled={disabled || saving}
              placeholder={data?.placeholder ?? (inputType === "number" ? "Belum diisi" : "Tulis nilai...")}
              aria-invalid={Boolean(fieldError)}
              aria-describedby={describedBy}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={() => void commitValue(draft)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void commitValue(draft);
                }
              }}
              className="block min-h-[44px] min-w-0 flex-1 rounded-xl border border-line-strong bg-surface px-3.5 text-sm text-ink placeholder:text-ink-muted tabular-nums focus:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:bg-surface-sunken disabled:opacity-60"
            />
            {unitSuffix && inputType === "number" && (
              <span className="shrink-0 text-sm font-medium text-ink-secondary">
                {unitSuffix}
              </span>
            )}
          </div>
        )}

        {hintParts.length > 0 && (
          <p id={hintId} className="text-xs leading-relaxed text-ink-secondary">
            {hintParts.join(" · ")}
          </p>
        )}

        {fieldError && (
          <p id={errorId} role="alert" className="text-xs font-medium text-danger">
            {fieldError}
          </p>
        )}
      </div>
    </WidgetCardShell>
  );
}
