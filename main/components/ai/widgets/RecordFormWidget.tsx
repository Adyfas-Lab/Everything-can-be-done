"use client";
import { DragPort } from "@/components/system/DragPort";

import { useId, useState, type FormEvent } from "react";
import {
  FileInputRefSchema,
  type InputFieldData,
  type InputFieldValue,
} from "@/lib/ai-ui/schemas";
import { WidgetCardShell } from "./WidgetState";

export type RecordFormField = {
  id: string;
  title: string;
  data?: InputFieldData;
};

export type RecordFormFieldError = {
  input_component_id: string;
  code?: string;
  message: string;
};

export type RecordFormSubmitResult = {
  ok: boolean;
  error?: string;
  fieldErrors?: RecordFormFieldError[];
  successMessage?: string;
};

export type RecordFormUploadHandler = (file: File) => Promise<
  | {
      ok: true;
      ref: {
        file_id: string;
        filename: string;
        mime_type?: string;
        size_bytes?: number;
      };
    }
  | { ok: false; error: string }
>;

export type RecordFormWidgetProps = {
  formId: string;
  canvasId?: string;
  title: string;
  description?: string | null;
  submitLabel?: string;
  fields: RecordFormField[];
  initialValues?: Record<string, InputFieldValue>;
  onSubmit?: (
    values: Record<string, InputFieldValue>,
  ) => Promise<RecordFormSubmitResult>;
  onUploadFile?: RecordFormUploadHandler;
  disabled?: boolean;
  loading?: boolean;
  error?: string | null;
  pending?: boolean;
  readOnly?: boolean;
  initialFormError?: string | null;
  initialFieldErrors?: RecordFormFieldError[] | Record<string, string>;
  initialSuccessMessage?: string | null;
  className?: string;
};

function formatUnitSuffix(unit: InputFieldData["unit"]): string {
  if (unit === "rupiah") return "Rp";
  if (unit === "persen") return "%";
  if (unit === "angka") return "angka";
  return "";
}

function toTextValue(value: InputFieldValue | undefined): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") return value.filename ?? value.file_id;
  return String(value);
}

function isEmptyValue(value: InputFieldValue | undefined): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === "string") return value.trim() === "";
  return false;
}

function buildInitialValues(
  fields: RecordFormField[],
  initialValues?: Record<string, InputFieldValue>,
): Record<string, InputFieldValue> {
  const next: Record<string, InputFieldValue> = {};
  for (const field of fields) {
    if (initialValues && field.id in initialValues) {
      next[field.id] = initialValues[field.id];
    } else {
      next[field.id] = field.data?.value ?? null;
    }
  }
  return next;
}

function buildInitialSignature(
  fields: RecordFormField[],
  initialValues?: Record<string, InputFieldValue>,
): string {
  return fields
    .map(
      (field) =>
        `${field.id}:${JSON.stringify(
          initialValues && field.id in initialValues
            ? initialValues[field.id]
            : (field.data?.value ?? null),
        )}`,
    )
    .join("|");
}

function normalizeFieldErrors(
  input?: RecordFormFieldError[] | Record<string, string>,
): Record<string, string> {
  if (!input) return {};
  if (Array.isArray(input)) {
    const out: Record<string, string> = {};
    for (const item of input) {
      if (item.input_component_id) {
        out[item.input_component_id] = item.message;
      }
    }
    return out;
  }
  return { ...input };
}

type FormFieldRowProps = {
  field: RecordFormField;
  value: InputFieldValue;
  error?: string;
  disabled: boolean;
  uploading: boolean;
  onValueChange: (value: InputFieldValue) => void;
  onUpload: (file: File) => void;
};

function FormFieldRow({
  field,
  value,
  error,
  disabled,
  uploading,
  onValueChange,
  onUpload,
}: FormFieldRowProps) {
  const inputId = useId();
  const hintId = useId();
  const errorId = useId();
  const data = field.data;
  const inputType = data?.inputType ?? "text";
  const isReadOnly = Boolean(data?.readOnly || data?.linkedFrom);
  const unitSuffix = formatUnitSuffix(data?.unit ?? null);
  const fileInputId = inputId;

  const hintParts: string[] = [];
  if (inputType === "number") {
    if (data?.min != null && data?.max != null) {
      hintParts.push(`Rentang ${data.min} sampai ${data.max}`);
    } else if (data?.min != null) {
      hintParts.push(`Minimal ${data.min}`);
    } else if (data?.max != null) {
      hintParts.push(`Maksimal ${data.max}`);
    }
    if (unitSuffix) hintParts.push(`Satuan: ${unitSuffix}`);
  }
  if (isReadOnly) {
    hintParts.push("Nilai diterima otomatis dari link input lain.");
  }
  const describedBy =
    [hintParts.length > 0 ? hintId : null, error ? errorId : null]
      .filter(Boolean)
      .join(" ") || undefined;

  return (
    <div className="space-y-1.5">
      {isReadOnly ? (
        <span
          id={inputId}
          className="block text-xs font-medium text-ink-secondary"
        >
          {field.title}
          {data?.required && (
            <span className="ml-1 text-danger" aria-hidden="true">
              *
            </span>
          )}
        </span>
      ) : inputType === "checkbox" ? null : (
        <label
          htmlFor={fileInputId}
          className="block text-xs font-medium text-ink-secondary"
        >
          {field.title}
          {data?.required && (
            <span className="ml-1 text-danger" aria-hidden="true">
              *
            </span>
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
            {isEmptyValue(value)
              ? "Belum ada nilai"
              : typeof value === "object" && value !== null
                ? (value.filename ?? value.file_id)
                : String(value)}
          </span>
          {unitSuffix && !isEmptyValue(value) && (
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
            checked={value === true}
            required={data?.required}
            disabled={disabled}
            aria-invalid={Boolean(error)}
            aria-describedby={describedBy}
            onChange={(event) => onValueChange(event.target.checked)}
            className="h-4 w-4 rounded border-line-strong accent-accent"
          />
          <span>
            {data?.placeholder || field.title}
            {data?.required && (
              <span className="ml-1 text-danger" aria-hidden="true">
                *
              </span>
            )}
          </span>
        </label>
      ) : inputType === "file" ? (
        <div className="space-y-1.5">
          <input
            id={inputId}
            type="file"
            accept=".csv,.xlsx"
            required={data?.required && isEmptyValue(value)}
            disabled={disabled || uploading}
            aria-invalid={Boolean(error)}
            aria-describedby={describedBy}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) onUpload(file);
            }}
            className="block w-full rounded-lg border border-dashed border-line-strong bg-surface px-3 py-2.5 text-xs text-ink file:mr-3 file:rounded-lg file:border-0 file:bg-accent-soft file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-accent-hover disabled:opacity-60"
          />
          {!isEmptyValue(value) && (
            <p className="text-xs text-ink-secondary">
              File terpilih:{" "}
              <span className="font-medium text-ink">
                {typeof value === "object" && value !== null
                  ? (value.filename ?? value.file_id)
                  : String(value)}
              </span>
            </p>
          )}
          {uploading && (
            <p className="text-xs text-ink-secondary">Mengunggah file...</p>
          )}
        </div>
      ) : inputType === "select" ? (
        <select
          id={inputId}
          value={typeof value === "string" ? value : ""}
          required={data?.required}
          disabled={disabled}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          onChange={(event) =>
            onValueChange(event.target.value === "" ? null : event.target.value)
          }
          className="block min-h-[44px] w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink focus:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:bg-surface-sunken disabled:opacity-60"
        >
          <option value="">{data?.placeholder || "Pilih opsi..."}</option>
          {(data?.options ?? []).map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      ) : (
        <div className="flex items-center gap-2">
          <input
            id={inputId}
            type={
              inputType === "number"
                ? "number"
                : inputType === "date"
                  ? "date"
                  : "text"
            }
            value={toTextValue(value)}
            required={data?.required}
            min={
              inputType === "number" && data?.min != null ? data.min : undefined
            }
            max={
              inputType === "number" && data?.max != null ? data.max : undefined
            }
            step={
              inputType === "number" && data?.step != null
                ? data.step
                : undefined
            }
            disabled={disabled}
            placeholder={
              data?.placeholder ??
              (inputType === "number" ? "Belum diisi" : "Tulis nilai...")
            }
            aria-invalid={Boolean(error)}
            aria-describedby={describedBy}
            onChange={(event) => {
              const raw = event.target.value;
              if (inputType === "number") {
                if (raw.trim() === "") {
                  onValueChange(null);
                } else {
                  const parsed = Number(raw);
                  onValueChange(Number.isFinite(parsed) ? parsed : raw);
                }
              } else {
                onValueChange(raw === "" ? null : raw);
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

      {error && (
        <p
          id={errorId}
          role="alert"
          className="text-xs font-medium text-danger"
        >
          {error}
        </p>
      )}
    </div>
  );
}

export function RecordFormWidget({
  formId,
  canvasId,
  title,
  description,
  submitLabel = "Simpan",
  fields,
  initialValues,
  onSubmit,
  onUploadFile,
  disabled = false,
  loading = false,
  error = null,
  pending = false,
  readOnly = false,
  initialFormError = null,
  initialFieldErrors,
  initialSuccessMessage = null,
  className = "",
}: RecordFormWidgetProps) {
  const initialSignature = buildInitialSignature(fields, initialValues);
  const [prevSignature, setPrevSignature] = useState(initialSignature);
  const [values, setValues] = useState<Record<string, InputFieldValue>>(() =>
    buildInitialValues(fields, initialValues),
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>(() =>
    normalizeFieldErrors(initialFieldErrors),
  );
  const [formError, setFormError] = useState<string | null>(initialFormError);
  const [successMessage, setSuccessMessage] = useState<string | null>(
    initialSuccessMessage,
  );
  const [submitting, setSubmitting] = useState(false);
  const [uploadingFieldId, setUploadingFieldId] = useState<string | null>(null);

  if (prevSignature !== initialSignature) {
    setPrevSignature(initialSignature);
    setValues(buildInitialValues(fields, initialValues));
    setFieldErrors({});
    setSuccessMessage(null);
  }

  const busy = Boolean(pending || submitting || disabled);
  const hasFields = fields.length > 0;

  async function handleUpload(field: RecordFormField, file: File) {
    if (!onUploadFile) return;
    const lower = file.name.toLowerCase();
    if (!lower.endsWith(".csv") && !lower.endsWith(".xlsx")) {
      setFieldErrors((prev) => ({
        ...prev,
        [field.id]: "Format file tidak didukung. Gunakan .csv atau .xlsx.",
      }));
      return;
    }
    setUploadingFieldId(field.id);
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next[field.id];
      return next;
    });
    const uploaded = await onUploadFile(file);
    setUploadingFieldId(null);
    if (!uploaded.ok) {
      setFieldErrors((prev) => ({ ...prev, [field.id]: uploaded.error }));
      return;
    }
    const parsedRef = FileInputRefSchema.safeParse(uploaded.ref);
    if (!parsedRef.success) {
      setFieldErrors((prev) => ({
        ...prev,
        [field.id]: "Referensi file tidak valid.",
      }));
      return;
    }
    setValues((prev) => ({ ...prev, [field.id]: parsedRef.data }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || readOnly || !onSubmit) return;

    const errors: Record<string, string> = {};
    for (const field of fields) {
      const data = field.data;
      if (data?.readOnly || data?.linkedFrom) continue;
      const value = values[field.id];
      if (data?.required && isEmptyValue(value)) {
        errors[field.id] = "Wajib diisi.";
        continue;
      }
      if (
        data?.inputType === "number" &&
        typeof value === "number" &&
        Number.isFinite(value)
      ) {
        if (data.min != null && value < data.min) {
          errors[field.id] = `Nilai tidak boleh kurang dari ${data.min}.`;
        } else if (data.max != null && value > data.max) {
          errors[field.id] = `Nilai tidak boleh lebih dari ${data.max}.`;
        }
      }
    }
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setFormError("Periksa kembali isian yang ditandai.");
      setSuccessMessage(null);
      return;
    }

    setSubmitting(true);
    setFormError(null);
    setSuccessMessage(null);
    try {
      const result = await onSubmit(values);
      if (!result.ok) {
        setFieldErrors(normalizeFieldErrors(result.fieldErrors));
        setFormError(result.error ?? "Gagal menyimpan data. Coba lagi.");
        return;
      }
      setFieldErrors({});
      setFormError(null);
      setSuccessMessage(result.successMessage ?? "Data berhasil disimpan.");
      setValues((prev) => {
        const next = { ...prev };
        for (const field of fields) {
          if (field.data?.readOnly || field.data?.linkedFrom) continue;
          next[field.id] = null;
        }
        return next;
      });
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Gagal menyimpan data. Coba lagi.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className={className} data-form-id={formId} data-canvas-id={canvasId}>
      <WidgetCardShell
        title={title}
        subtitle={description ?? undefined}
        loading={loading}
        error={error}
        badge={
          pending || submitting ? (
            <span className="text-xs font-normal text-ink-secondary">
              Menyimpan...
            </span>
          ) : readOnly ? (
            <span className="inline-flex items-center rounded-md border border-line bg-surface-warm px-2 py-0.5 text-xs font-medium text-ink-secondary">
              Hanya baca
            </span>
          ) : (
            <span className="text-xs font-normal text-ink-secondary">
              {fields.length} isian
            </span>
          )
        }
      >
        <form onSubmit={(event) => void handleSubmit(event)} noValidate>
          {formError && (
            <div
              role="alert"
              className="mb-4 rounded-lg border border-danger/20 bg-danger-soft px-3.5 py-2.5 text-xs leading-relaxed text-danger"
            >
              {formError}
            </div>
          )}
          {successMessage && (
            <div
              role="status"
              className="mb-4 rounded-lg border border-positive/25 bg-positive-soft px-3.5 py-2.5 text-xs leading-relaxed text-positive"
            >
              {successMessage}
            </div>
          )}

          {!hasFields ? (
            <div className="rounded-lg border border-dashed border-line-strong bg-surface-warm px-4 py-6 text-center text-xs leading-relaxed text-ink-secondary">
              Form belum memiliki isian.
            </div>
          ) : (
            <div className="space-y-4">
              {fields.map((field) => (
                <div key={field.id} data-component-id={field.id}>
                  <DragPort id={field.id} />
                  <FormFieldRow
                    field={field}
                    value={values[field.id] ?? null}
                    error={fieldErrors[field.id]}
                    disabled={busy || readOnly}
                    uploading={uploadingFieldId === field.id}
                    onValueChange={(value) => {
                      setValues((prev) => ({ ...prev, [field.id]: value }));
                      setFieldErrors((prev) => {
                        if (!prev[field.id]) return prev;
                        const next = { ...prev };
                        delete next[field.id];
                        return next;
                      });
                      if (successMessage) setSuccessMessage(null);
                    }}
                    onUpload={(file) => void handleUpload(field, file)}
                  />
                </div>
              ))}
            </div>
          )}

          <div className="mt-5 flex items-center justify-between gap-3 border-t border-line pt-4">
            <p className="text-xs leading-relaxed text-ink-secondary">
              Data disimpan sebagai baris baru.
            </p>
            <button
              type="submit"
              disabled={
                busy ||
                readOnly ||
                !onSubmit ||
                !hasFields ||
                uploadingFieldId !== null
              }
              className="inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-lg bg-accent-hover px-4 text-sm font-medium text-white transition-colors hover:bg-accent-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50"
            >
              {pending || submitting ? "Menyimpan..." : submitLabel}
            </button>
          </div>
        </form>
      </WidgetCardShell>
    </div>
  );
}
