import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import * as catalogModule from "@/lib/ai-ui/catalog";
import {
  COMPONENT_CATALOG,
  getPortShape,
} from "@/lib/ai-ui/catalog";
import { layoutForSize } from "@/lib/ai-ui/layout";
import {
  WIDGET_COMPONENT_TYPES,
  validateComponentConfigProps,
} from "@/lib/ai-ui/schemas";

describe("component catalog, dynamic binding contract, props validation, and layout", () => {
  it("keeps 10-way parity between WIDGET_COMPONENT_TYPES, COMPONENT_CATALOG, and WIDGET_REGISTRY", () => {
    expect(WIDGET_COMPONENT_TYPES).toHaveLength(10);
    expect(Object.keys(COMPONENT_CATALOG).sort()).toEqual(
      [...WIDGET_COMPONENT_TYPES].sort(),
    );

    const registrySource = readFileSync(
      path.join(process.cwd(), "lib/ai-ui/registry.ts"),
      "utf8",
    );
    for (const type of WIDGET_COMPONENT_TYPES) {
      expect(registrySource).toMatch(new RegExp(`\\b${type}:\\s*`));
    }
  });

  it("removes legacy SUMBER_VALID_SET and SOURCE_CATALOG exports from catalog module", () => {
    expect("SUMBER_VALID_SET" in catalogModule).toBe(false);
    expect("SOURCE_CATALOG" in catalogModule).toBe(false);
    for (const manifest of Object.values(COMPONENT_CATALOG)) {
      expect(manifest.acceptedSources).toEqual([]);
      expect(manifest.sourceRequired).toBe(false);
    }
  });

  it("validates strict configProps and rejects business numbers in props", () => {
    expect(validateComponentConfigProps("metric_card", { unit: "rupiah" }).ok).toBe(true);
    expect(validateComponentConfigProps("metric_card", { value: 999999 }).ok).toBe(false);
    expect(validateComponentConfigProps("table", { maxRows: 100 }).ok).toBe(true);
    expect(validateComponentConfigProps("table", { maxRows: 500 }).ok).toBe(false);
    expect(validateComponentConfigProps("table", { rows: [] }).ok).toBe(false);
    expect(validateComponentConfigProps("bar_chart", { series: [] }).ok).toBe(false);

    expect(
      validateComponentConfigProps("input_field", {
        input_type: "number",
        unit: "persen",
        min: 0,
        max: 100,
        step: 1,
      }).ok,
    ).toBe(true);
    expect(
      validateComponentConfigProps("input_field", {
        input_type: "number",
        min: 50,
        max: 10,
      }).ok,
    ).toBe(false);
    expect(
      validateComponentConfigProps("input_field", {
        input_type: "select",
        options: ["A", "B"],
      }).ok,
    ).toBe(true);
    expect(
      validateComponentConfigProps("input_field", {
        input_type: "select",
        options: ["Same", "Same"],
      }).ok,
    ).toBe(false);
  });

  it("resolves port shapes and responsive grid spans accurately", () => {
    expect(getPortShape("input_field", { input_type: "number" }, "output", "value")).toBe("number");
    expect(getPortShape("input_field", { input_type: "select" }, "output", "value")).toBe("text");
    expect(getPortShape("metric_card", {}, "input", "value")).toBe("number");
    expect(getPortShape("metric_card", {}, "output", "value")).toBeNull();
    expect(getPortShape("comparison", {}, "input", "left_value")).toBe("number");
    expect(getPortShape("comparison", {}, "input", "right_value")).toBe("number");
    expect(getPortShape("table", {}, "input", "value")).toBeNull();

    expect(layoutForSize("penuh")).toEqual({
      desktop: { columnSpan: 12, rowSpan: 1 },
      tablet: { columnSpan: 8, rowSpan: 1 },
      mobile: { columnSpan: 1, rowSpan: 1 },
    });
  });

  it("keeps lib/ai-ui browser-safe with zero node/db imports including binding-resolver", () => {
    for (const file of [
      "schemas.ts",
      "catalog.ts",
      "layout.ts",
      "resolver.ts",
      "binding-resolver.ts",
    ]) {
      const content = readFileSync(path.join(process.cwd(), "lib/ai-ui", file), "utf8");
      expect(content).not.toContain("node:");
      expect(content).not.toContain("@/lib/db");
      expect(content).not.toContain("drizzle-orm");
    }
  });
});
