import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import ExcelJS from "exceljs";

const FIXTURES_DIR = path.join(process.cwd(), "fixtures");

const RETAIL_CSV = [
  "order_id,tanggal_cair,produk,qty,jumlah_bersih,status_bayar",
  "O-001,2026-10-03,A,2,150000,lunas",
  "O-002,2026-10-03,B,1,80000,lunas",
  "O-003,2026-10-04,A,1,75000,lunas",
  "O-004,2026-10-04,C,3,120000,lunas",
  "O-005,2026-10-05,B,2,160000,lunas",
  "O-006,2026-10-05,A,1,75000,cair",
  "O-007,2026-10-06,C,1,40000,cair",
  "O-008,2026-10-06,B,1,80000,lunas",
  "O-009,2026-10-07,A,4,300000,lunas",
  "O-010,2026-10-07,C,2,80000,batal",
  "O-011,2026-10-08,B,1,80000,lunas",
  "O-012,2026-10-08,C,1,40000,lunas",
].join("\n");

const SERVICE_CSV = [
  "invoice_id,tanggal,klien,jam,tarif_per_jam,status_kerja",
  "J-001,2026-11-02,Klien A,5,200000,selesai",
  "J-002,2026-11-03,Klien B,4,150000,selesai",
  "J-003,2026-11-04,Klien A,3,200000,selesai",
  "J-004,2026-11-05,Klien C,2,250000,batal",
  "J-005,2026-11-06,Klien B,6,150000,selesai",
  "J-006,2026-11-07,Klien A,2,200000,selesai",
].join("\n");

const CLINIC_ROWS = [
  ["visit_id", "tanggal", "pasien_id", "tindakan", "dokter", "tarif", "diskon", "status_bayar"],
  ["C-001", "2026-09-01", "P-01", "Konsultasi", "Dr. A", 150000, 0, "Lunas"],
  ["C-002", "2026-09-01", "P-02", "Konsultasi", "Dr. A", 150000, 20000, "Lunas"],
  ["C-003", "2026-09-02", "P-03", "Scaling", "Dr. B", 400000, 0, "Lunas"],
  ["C-004", "2026-09-02", "P-04", "Konsultasi", "Dr. B", 150000, 0, "Belum"],
  ["C-005", "2026-09-03", "P-05", "Scaling", "Dr. B", 400000, 50000, "Lunas"],
  ["C-006", "2026-09-03", "P-06", "Tambal", "Dr. A", 250000, 0, "Lunas"],
  ["C-007", "2026-09-04", "P-07", "Tambal", "Dr. A", 250000, 25000, "Batal"],
  ["C-008", "2026-09-04", "P-01", "Konsultasi", "Dr. A", 150000, 10000, "Lunas"],
];

async function main() {
  await mkdir(FIXTURES_DIR, { recursive: true });
  await writeFile(path.join(FIXTURES_DIR, "retail_income.csv"), `${RETAIL_CSV}\n`, "utf8");
  await writeFile(path.join(FIXTURES_DIR, "service_invoices.csv"), `${SERVICE_CSV}\n`, "utf8");

  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet("clinic_invoices");
  for (const row of CLINIC_ROWS) {
    sheet.addRow(row);
  }
  await wb.xlsx.writeFile(path.join(FIXTURES_DIR, "clinic_invoices.xlsx"));
  console.log("Generated fixtures in", FIXTURES_DIR);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
