"use client";

import { useId, useState } from "react";
import { FileInputRefSchema, type InputFieldData, type InputFieldValue } from "@/lib/ai-ui/schemas";
import { WidgetCardShell } from "./WidgetState";

export type InputFieldWidgetFullProps = {
  componentId: string;
  title: string;
  data?: InputFieldData;
  onSaveValue?: (
    componentId: string,
    value: InputFieldValue,
  ) => Promise<{ ok: boolean; error?: string }>;
  onUploadFile?: (file: File) => Promise<{ ok: true; ref: { file_id: string; filename: string; mime_type?: string; size_bytes?: number } } | { ok: false; error: string }>;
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

function toDraft(val: InputFieldValue | undefined): string {
  if (val === null || val === undefined) return "";
  if (typeof val === "object") return val.filename ?? val.file_id;
  return String(val);
}

export function InputFieldWidget({
  componentId,
  title,
  data,
  onSaveValue,
  onUploadFile,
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
    hintParts.push("Terisi otomatis dari input lain.");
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
        {isReadOnly ? (
          <span
            id={inputId}
            className="block text-xs font-medium text-ink-secondary"
          >
            {title}
            {data?.required && (
              <span className="ml-1 text-danger" aria-hidden="true">*</span>
            )}
          </span>
        ) : inputType === "checkbox" ? null : (
          <label
            htmlFor={inputId}
            className="block text-xs font-medium text-ink-secondary"
          >
            {title}
            {data?.required && (
              <span className="ml-1 text-danger" aria-hidden="true">*</span>
            )}
          </label>
        )}

        {isReadOnly ? (
          <div
            role="textbox"
            aria-readonly="true"
            aria-labelledby={inputId}
            aria-describedby={describedBy}
            className="flex min-h-[44px] items-center justify-between gap-2 rounded-lg border border-line bg-surface-sunken px-3.5 text-sm font-medium text-ink tabular-nums"
          >
            <span>
              {data?.value === null || data?.value === undefined || data.value === ""
                ? "Belum ada nilai"
                : typeof data.value === "object"
                  ? data.value.filename ?? data.value.file_id
                  : String(data.value)}
            </span>
            {unitSuffix && data?.value !== null && data?.value !== undefined && (
              <span className="text-xs font-normal text-ink-secondary">
                {unitSuffix}
              </span>
            )}
          </div>
        ) : inputType === "checkbox" ? (
          <label
            htmlFor={inputId}
            className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-lg border border-line-strong bg-surface px-3.5 text-sm text-ink"
          >
            <input
              id={inputId}
              type="checkbox"
              checked={data?.value === true}
              required={data?.required}
              disabled={disabled || saving}
              aria-invalid={Boolean(fieldError)}
              aria-describedby={describedBy}
              onChange={async (e) => {
                if (!onSaveValue || disabled) return;
                setSaving(true);
                setFieldError(null);
                const res = await onSaveValue(componentId, e.target.checked);
                setSaving(false);
                if (!res.ok) setFieldError(res.error ?? "Gagal menyimpan nilai.");
              }}
              className="h-4 w-4 rounded border-line-strong accent-accent"
            />
            <span>
              {data?.placeholder || title}
              {data?.required && (
                <span className="ml-1 text-danger" aria-hidden="true">*</span>
              )}
            </span>
          </label>
        ) : inputType === "file" ? (
          <div className="space-y-2">
            <input
              id={inputId}
              type="file"
              accept=".csv,.xlsx"
              required={data?.required && !data?.value}
              disabled={disabled || saving}
              aria-invalid={Boolean(fieldError)}
              aria-describedby={describedBy}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const lower = file.name.toLowerCase();
                if (!lower.endsWith(".csv") && !lower.endsWith(".xlsx")) {
                  setFieldError("Format file tidak didukung. Gunakan .csv atau .xlsx.");
                  return;
                }
                if (!onUploadFile || !onSaveValue || disabled) {
                  setDraft(file.name);
                  return;
                }
                setSaving(true);
                setFieldError(null);
                const uploaded = await onUploadFile(file);
                if (!uploaded.ok) {
                  setSaving(false);
                  setFieldError(uploaded.error);
                  return;
                }
                const parsedRef = FileInputRefSchema.safeParse(uploaded.ref);
                if (!parsedRef.success) {
                  setSaving(false);
                  setFieldError("Referensi file tidak valid.");
                  return;
                }
                const saved = await onSaveValue(componentId, parsedRef.data);
                setSaving(false);
                if (!saved.ok) {
                  setFieldError(saved.error ?? "Gagal menyimpan referensi file.");
                } else {
                  setDraft(uploaded.ref.filename);
                }
              }}
              className="block w-full rounded-lg border border-dashed border-line-strong bg-surface px-3 py-2.5 text-xs text-ink file:mr-3 file:rounded-lg file:border-0 file:bg-accent-soft file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-accent-hover disabled:opacity-60"
            />
            {draft && (
              <p className="text-xs text-ink-secondary">
                File terpilih: <span className="font-medium text-ink">{draft}</span>
              </p>
            )}
          </div>
        ) : inputType === "select" ? (
          <select
            id={inputId}
            value={draft}
            required={data?.required}
            disabled={disabled || saving}
            aria-invalid={Boolean(fieldError)}
            aria-describedby={describedBy}
            onChange={(e) => {
              const next = e.target.value;
              setDraft(next);
              void commitValue(next);
            }}
            className="block min-h-[44px] w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink focus:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:bg-surface-sunken disabled:opacity-60"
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
              type={inputType === "number" ? "number" : inputType === "date" ? "date" : "text"}
              value={draft}
              required={data?.required}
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
                if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                if (e.key === "Enter") {
                  e.preventDefault();
                  void commitValue(draft);
                }
              }}
              className="block min-h-[44px] min-w-0 flex-1 rounded-lg border border-line-strong bg-surface px-3.5 text-sm text-ink placeholder:text-ink-muted tabular-nums focus:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:bg-surface-sunken disabled:opacity-60"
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
