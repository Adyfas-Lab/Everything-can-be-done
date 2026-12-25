import { describe, expect, it } from "vitest";
import {
  DEFAULT_COMPONENT_APPEARANCE,
  compactAppearanceForStorage,
  isDefaultAppearance,
  normalizeAppearance,
  resolveAppearanceStyles,
  validateAppearance,
} from "@/lib/ai-ui/appearance";

describe("component appearance contract", () => {
  it("defaults to transparent without border", () => {
    expect(normalizeAppearance(undefined)).toEqual(DEFAULT_COMPONENT_APPEARANCE);
    expect(normalizeAppearance({})).toEqual(DEFAULT_COMPONENT_APPEARANCE);
    expect(isDefaultAppearance(DEFAULT_COMPONENT_APPEARANCE)).toBe(true);
    expect(compactAppearanceForStorage(DEFAULT_COMPONENT_APPEARANCE)).toEqual({});

    const resolved = resolveAppearanceStyles(DEFAULT_COMPONENT_APPEARANCE);
    expect(resolved.isTransparent).toBe(true);
    expect(resolved.style.backgroundColor).toBe("transparent");
    expect(resolved.style.borderStyle).toBe("none");
  });

  it("accepts theme tokens and strict 6-digit hex colors", () => {
    const tokenRes = validateAppearance({
      background: "biru",
      border: { color: "hitam", width: "tebal" },
    });
    expect(tokenRes.ok).toBe(true);
    if (tokenRes.ok) {
      expect(tokenRes.data.background).toBe("biru");
      expect(tokenRes.data.border).toEqual({ color: "hitam", width: "tebal" });
      expect(tokenRes.warnings).toHaveLength(0);
    }

    const hexRes = validateAppearance({
      background: "#1e293b",
      border: { color: "#0f172a", width: "tipis" },
    });
    expect(hexRes.ok).toBe(true);
    if (hexRes.ok) {
      expect(hexRes.data.background).toBe("#1E293B");
      const styles = resolveAppearanceStyles(hexRes.data);
      expect(styles.foregroundHex).toBe("#FFFFFF");
      expect(styles.contrastRatioValue).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("rejects unsafe or malformed color strings and extra keys", () => {
    const badInputs = [
      { background: "red" },
      { background: "#fff" },
      { background: "#11223344" },
      { background: "rgb(0, 0, 0)" },
      { background: "var(--evil)" },
      { background: "url(https://example.com/x)" },
      { background: "biru", color: "#000000" },
      { border: { color: "biru", width: "medium" } },
    ];
    for (const input of badInputs) {
      expect(validateAppearance(input).ok).toBe(false);
    }
  });

  it("warns when border color blends into light frame", () => {
    const res = validateAppearance({
      border: { color: "putih", width: "tipis" },
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.warnings.length).toBeGreaterThan(0);
    }
  });

  it("picks safe high-contrast foreground for light and dark custom backgrounds", () => {
    const dark = resolveAppearanceStyles({
      background: "#111827",
      border: "none",
    });
    const light = resolveAppearanceStyles({
      background: "#F8FAFC",
      border: "none",
    });
    expect(dark.foregroundHex).toBe("#FFFFFF");
    expect(light.foregroundHex).toBe("#17191C");
    expect(dark.contrastRatioValue).toBeGreaterThanOrEqual(4.5);
    expect(light.contrastRatioValue).toBeGreaterThanOrEqual(4.5);
  });
});
