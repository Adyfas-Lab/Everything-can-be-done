import { describe, expect, it } from "vitest";
import { insertAtSelection } from "@/lib/voice/insert-text";

describe("insertAtSelection", () => {
  it("mengisi input kosong tanpa spasi ekstra", () => {
    const result = insertAtSelection("", 0, 0, "Halo dunia");
    expect(result).toEqual({ value: "Halo dunia", caret: 10 });
  });

  it("menyisip di tengah kalimat dengan spasi sebelum dan sesudah", () => {
    const start = "Analisis margin".length;
    const result = insertAtSelection(
      "Analisis margin menu ini",
      start,
      start,
      "dan omzet",
    );
    expect(result.value).toBe("Analisis margin dan omzet menu ini");
    expect(result.caret).toBe("Analisis margin dan omzet".length);
  });

  it("menambah spasi di akhir teks yang belum diakhiri spasi", () => {
    const result = insertAtSelection("Halo", 4, 4, "dunia");
    expect(result).toEqual({ value: "Halo dunia", caret: 10 });
  });

  it("tidak menambah spasi ganda bila teks sudah diakhiri spasi", () => {
    const result = insertAtSelection("Halo ", 5, 5, "dunia");
    expect(result).toEqual({ value: "Halo dunia", caret: 10 });
  });

  it("mengganti seleksi yang dipilih dengan spasi yang benar", () => {
    const start = "Halo ".length;
    const end = start + "dunia".length;
    const result = insertAtSelection("Halo dunia", start, end, "semua");
    expect(result.value).toBe("Halo semua");
    expect(result.caret).toBe("Halo semua".length);
  });

  it("menyisip di awal teks yang ada", () => {
    const result = insertAtSelection("menu ini", 0, 0, "Analisis");
    expect(result.value).toBe("Analisis menu ini");
    expect(result.caret).toBe("Analisis".length);
  });

  it("menjepit posisi di luar rentang teks", () => {
    const result = insertAtSelection("Halo", 99, 120, "dunia");
    expect(result.value).toBe("Halo dunia");
    expect(result.caret).toBe(10);
  });
});
