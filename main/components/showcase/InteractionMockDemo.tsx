"use client";

import { useState } from "react";
import { DataTable } from "@/components/ai/widgets/DataTable";
import { InputFieldWidget } from "@/components/ai/widgets/InputFieldWidget";
import type { InputFieldValue } from "@/lib/ai-ui/schemas";

type DemoRecordRow = {
  tanggal: string;
  item: string;
  nominal: number;
  terverifikasi: string;
};

const INITIAL_RECORDS: DemoRecordRow[] = [
  {
    tanggal: "2026-12-20",
    item: "Kaos Polos",
    nominal: 150000,
    terverifikasi: "Ya",
  },
  {
    tanggal: "2026-12-21",
    item: "Topi Canvas",
    nominal: 75000,
    terverifikasi: "Tidak",
  },
];

export function InteractionMockDemo() {
  const [tanggal, setTanggal] = useState<string>("2026-12-24");
  const [item, setItem] = useState<string>("");
  const [nominal, setNominal] = useState<number | null>(125000);
  const [terverifikasi, setTerverifikasi] = useState<boolean>(true);
  const [fileName, setFileName] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [rows, setRows] = useState<DemoRecordRow[]>(INITIAL_RECORDS);
  const [importPreview, setImportPreview] = useState<{
    file: string;
    headers: string[];
    errors: string[];
  } | null>(null);

  const handleSave = (
    setter: (val: InputFieldValue) => void,
  ) => async (_id: string, value: InputFieldValue) => {
    setter(value);
    setFormError(null);
    return { ok: true };
  };

  function handleSubmit() {
    setFormError(null);
    setStatusMsg(null);
    if (!item.trim()) {
      setFormError("Nama item wajib diisi sebelum simpan.");
      return;
    }
    if (nominal === null || nominal <= 0) {
      setFormError("Nominal harus lebih besar dari 0.");
      return;
    }
    const nextRow: DemoRecordRow = {
      tanggal: tanggal || "2026-12-24",
      item: item.trim(),
      nominal,
      terverifikasi: terverifikasi ? "Ya" : "Tidak",
    };
    setRows((prev) => [nextRow, ...prev]);
    setItem("");
    setStatusMsg("Baris ditambahkan ke tabel record (mock lokal, tanpa database).");
  }

  function handleMockImport(kind: "valid" | "invalid_type" | "bad_rows") {
    if (kind === "invalid_type") {
      setImportPreview({
        file: "laporan.pdf",
        headers: [],
        errors: ["UNSUPPORTED_FILE_TYPE: Hanya .csv atau .xlsx yang diterima."],
      });
      return;
    }
    if (kind === "bad_rows") {
      setImportPreview({
        file: "transaksi_rusak.csv",
        headers: ["tanggal", "item", "nominal"],
        errors: [
          "Baris 3 kolom 'nominal': nilai 'dua ribu' bukan angka valid.",
          "Baris 5 kolom 'tanggal': format harus YYYY-MM-DD.",
        ],
      });
      return;
    }
    setImportPreview({
      file: "transaksi_ok.csv",
      headers: ["tanggal", "item", "nominal"],
      errors: [],
    });
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
        <InputFieldWidget
          componentId="mock-date"
          title="Tanggal transaksi"
          data={{
            inputType: "date",
            value: tanggal,
            unit: null,
            placeholder: "YYYY-MM-DD",
            min: null,
            max: null,
            step: null,
            options: null,
            required: true,
            readOnly: false,
            linkedFrom: null,
          }}
          onSaveValue={handleSave((v) => setTanggal(typeof v === "string" ? v : ""))}
        />
        <InputFieldWidget
          componentId="mock-item"
          title="Nama item"
          data={{
            inputType: "text",
            value: item,
            unit: null,
            placeholder: "Mis. Jaket Denim",
            min: null,
            max: null,
            step: null,
            options: null,
            required: true,
            readOnly: false,
            linkedFrom: null,
          }}
          onSaveValue={handleSave((v) => setItem(typeof v === "string" ? v : ""))}
        />
        <InputFieldWidget
          componentId="mock-nominal"
          title="Nominal"
          data={{
            inputType: "number",
            value: nominal,
            unit: "rupiah",
            placeholder: "125000",
            min: 0,
            max: 100000000,
            step: 1000,
            options: null,
            required: true,
            readOnly: false,
            linkedFrom: null,
          }}
          onSaveValue={handleSave((v) => setNominal(typeof v === "number" ? v : null))}
        />
        <InputFieldWidget
          componentId="mock-verified"
          title="Sudah diverifikasi"
          data={{
            inputType: "checkbox",
            value: terverifikasi,
            unit: null,
            placeholder: "Ya, data sesuai bukti",
            min: null,
            max: null,
            step: null,
            options: null,
            required: false,
            readOnly: false,
            linkedFrom: null,
          }}
          onSaveValue={handleSave((v) => setTerverifikasi(v === true))}
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={handleSubmit}
          className="rounded-lg bg-accent-hover px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-accent-strong"
        >
          Simpan ke tabel record (mock)
        </button>
        {formError && (
          <p role="alert" className="text-xs font-medium text-danger">
            {formError}
          </p>
        )}
        {statusMsg && (
          <p className="text-xs font-medium text-positive">{statusMsg}</p>
        )}
      </div>

      <DataTable
        title="Tabel record (mock lokal)"
        subtitle={`${rows.length} baris · append-only`}
        columns={[
          { key: "tanggal", label: "Tanggal", format: "text" },
          { key: "item", label: "Item", format: "text" },
          { key: "nominal", label: "Nominal", format: "rupiah" },
          { key: "terverifikasi", label: "Verifikasi", format: "badge" },
        ]}
        rows={rows}
      />

      <div className="space-y-3 rounded-xl border border-line p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-medium text-ink">
              Upload & Preview Import (CSV/XLSX)
            </h4>
            <p className="text-xs text-ink-secondary">
              Uji file tidak didukung, error per baris (atomic reject), dan pratinjau valid.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleMockImport("valid")}
              className="rounded-md border border-line px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-surface-hover"
            >
              Simulasi CSV valid
            </button>
            <button
              type="button"
              onClick={() => handleMockImport("invalid_type")}
              className="rounded-md border border-line px-2.5 py-1.5 text-xs font-medium text-danger hover:bg-danger-soft"
            >
              Simulasi PDF ditolak
            </button>
            <button
              type="button"
              onClick={() => handleMockImport("bad_rows")}
              className="rounded-md border border-line px-2.5 py-1.5 text-xs font-medium text-warning hover:bg-warning-soft"
            >
              Simulasi error baris
            </button>
          </div>
        </div>

        <InputFieldWidget
          componentId="mock-file"
          title="File sumber (.csv / .xlsx)"
          data={{
            inputType: "file",
            value: fileName
              ? {
                  file_id: "11111111-1111-4111-8111-111111111111",
                  filename: fileName,
                }
              : null,
            unit: null,
            placeholder: null,
            min: null,
            max: null,
            step: null,
            options: null,
            required: false,
            readOnly: false,
            linkedFrom: null,
          }}
          onUploadFile={async (file) => {
            setFileName(file.name);
            return {
              ok: true,
              ref: {
                file_id: "11111111-1111-4111-8111-111111111111",
                filename: file.name,
                mime_type: file.type,
                size_bytes: file.size,
              },
            };
          }}
          onSaveValue={async () => ({ ok: true })}
        />

        {importPreview && (
          <div className="rounded-lg border border-line bg-surface-warm p-3 text-xs">
            <p className="font-medium text-ink">
              Pratinjau: {importPreview.file}
            </p>
            {importPreview.errors.length > 0 ? (
              <ul className="mt-2 list-disc space-y-1 pl-4 text-danger">
                {importPreview.errors.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-positive">
                Header cocok ({importPreview.headers.join(", ")}). Siap dikonfirmasi user.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
