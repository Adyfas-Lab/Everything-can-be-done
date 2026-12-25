import { describe, expect, it } from "vitest";
import { TOOL_ALLOWLIST } from "@/lib/agent/tools";
import {
  arePortShapesCompatible,
  getPortShape,
} from "@/lib/ai-ui/catalog";
import {
  FileInputRefSchema,
  validateComponentConfigProps,
} from "@/lib/ai-ui/schemas";

describe("interaction foundation contracts", () => {
  it("validates typed input schemas for date, checkbox, file, and required flag", () => {
    expect(
      validateComponentConfigProps("input_field", {
        input_type: "date",
        min_date: "2026-01-01",
        max_date: "2026-12-31",
        required: true,
      }).ok,
    ).toBe(true);

    expect(
      validateComponentConfigProps("input_field", {
        input_type: "date",
        min_date: "01/01/2026",
      }).ok,
    ).toBe(false);

    expect(
      validateComponentConfigProps("input_field", {
        input_type: "checkbox",
        label: "Disetujui",
        required: false,
      }).ok,
    ).toBe(true);

    expect(
      validateComponentConfigProps("input_field", {
        input_type: "file",
        accept: ["csv", "xlsx"],
        max_size: 5 * 1024 * 1024,
      }).ok,
    ).toBe(true);

    expect(
      validateComponentConfigProps("input_field", {
        input_type: "file",
        accept: ["pdf"],
      }).ok,
    ).toBe(false);
  });

  it("supports typed ports, text/string alias compatibility, and dynamic table ports", () => {
    expect(arePortShapesCompatible("text", "string")).toBe(true);
    expect(arePortShapesCompatible("number", "string")).toBe(false);
    expect(
      getPortShape("input_field", { input_type: "date" }, "output", "value"),
    ).toBe("date");
    expect(
      getPortShape("input_field", { input_type: "checkbox" }, "output", "value"),
    ).toBe("boolean");
    expect(
      getPortShape("input_field", { input_type: "file" }, "output", "value"),
    ).toBe("file");
    expect(getPortShape("table", {}, "input", "import")).toBe("file");
    expect(getPortShape("table", {}, "input", "column:produk")).toBe("string");
  });

  it("validates file references strictly", () => {
    expect(
      FileInputRefSchema.safeParse({
        file_id: "11111111-1111-4111-8111-111111111111",
        filename: "sales.csv",
        size_bytes: 1200,
      }).success,
    ).toBe(true);
    expect(
      FileInputRefSchema.safeParse({
        file_id: "not-a-uuid",
        path: "/etc/passwd",
      }).success,
    ).toBe(false);
  });

  it("never exposes user-only submit/import record actions as agent tools", () => {
    expect(TOOL_ALLOWLIST.has("submit_form")).toBe(false);
    expect(TOOL_ALLOWLIST.has("import_records")).toBe(false);
    expect(TOOL_ALLOWLIST.has("set_input_value")).toBe(false);
  });
});
