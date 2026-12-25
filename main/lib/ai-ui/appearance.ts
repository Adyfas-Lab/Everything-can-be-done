import type { CSSProperties } from "react";
import { z } from "zod";

export const COLOR_TOKENS = ["hitam", "putih", "biru"] as const;
export type ColorToken = (typeof COLOR_TOKENS)[number];

export const BORDER_WIDTHS = ["tipis", "tebal"] as const;
export type BorderWidth = (typeof BORDER_WIDTHS)[number];

export const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

export const ColorTokenSchema = z.enum(COLOR_TOKENS);

export const HexColorSchema = z
  .string()
  .regex(HEX_COLOR_RE, "Warna custom harus hex 6 digit format #RRGGBB.");

export const ColorValueSchema = z.union([ColorTokenSchema, HexColorSchema]);
export type ColorValue = z.infer<typeof ColorValueSchema>;

export const BorderConfigSchema = z
  .object({
    color: ColorValueSchema,
    width: z.enum(BORDER_WIDTHS),
  })
  .strict();

export const ComponentAppearanceSchema = z
  .object({
    background: z.union([z.literal("none"), ColorValueSchema]).optional(),
    border: z.union([z.literal("none"), BorderConfigSchema]).optional(),
  })
  .strict();

export type ComponentAppearanceInput = z.infer<typeof ComponentAppearanceSchema>;

export type ComponentAppearance = {
  background: "none" | ColorValue;
  border: "none" | { color: ColorValue; width: BorderWidth };
};

export const DEFAULT_COMPONENT_APPEARANCE: ComponentAppearance = {
  background: "none",
  border: "none",
};

const MAX_APPEARANCE_BYTES = 100;

// Theme token fallbacks for contrast checks on the default light surface.
const TOKEN_HEX_MAP: Record<ColorToken, string> = {
  hitam: "#17191C",
  putih: "#FFFFFF",
  biru: "#4285F4",
};

const TOKEN_CSS_VAR_MAP: Record<ColorToken, string> = {
  hitam: "var(--ink)",
  putih: "var(--surface)",
  biru: "var(--accent)",
};

const FRAME_REFERENCE_HEX = "#FCFDFE";
const MIN_TEXT_CONTRAST_AA = 4.5;
const MIN_BORDER_CONTRAST = 1.25;

function parseHexToRgb(hex: string): [number, number, number] {
  const clean = hex.slice(1);
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function channelToLinear(value: number): number {
  const s = value / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHexToRgb(hex);
  return (
    0.2126 * channelToLinear(r) +
    0.7152 * channelToLinear(g) +
    0.0722 * channelToLinear(b)
  );
}

export function contrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  const light = Math.max(lumA, lumB);
  const dark = Math.min(lumA, lumB);
  return (light + 0.05) / (dark + 0.05);
}

function resolveHexForContrast(value: ColorValue): string {
  if (value === "hitam" || value === "putih" || value === "biru") {
    return TOKEN_HEX_MAP[value];
  }
  return value.toUpperCase();
}

export function pickSafeForeground(backgroundHex: string): {
  ink: string;
  inkSecondary: string;
  inkMuted: string;
  contrast: number;
} {
  const darkInk = "#17191C";
  const lightInk = "#FFFFFF";
  const darkRatio = contrastRatio(backgroundHex, darkInk);
  const lightRatio = contrastRatio(backgroundHex, lightInk);

  if (darkRatio >= lightRatio) {
    return {
      ink: darkInk,
      inkSecondary: darkRatio >= 7 ? "#3F4752" : "#252B33",
      inkMuted: darkRatio >= 7 ? "#5B6571" : "#37404A",
      contrast: darkRatio,
    };
  }
  return {
    ink: lightInk,
    inkSecondary: lightRatio >= 7 ? "#E5E8ED" : "#F1F5F9",
    inkMuted: lightRatio >= 7 ? "#CBD5E1" : "#E2E8F0",
    contrast: lightRatio,
  };
}

function normalizeColor(value: ColorValue): ColorValue {
  if (value === "hitam" || value === "putih" || value === "biru") {
    return value;
  }
  return value.toUpperCase();
}

export function normalizeAppearance(raw: unknown): ComponentAppearance {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return DEFAULT_COMPONENT_APPEARANCE;
  }
  const parsed = ComponentAppearanceSchema.safeParse(raw);
  if (!parsed.success) {
    return DEFAULT_COMPONENT_APPEARANCE;
  }
  return {
    background:
      parsed.data.background === undefined || parsed.data.background === "none"
        ? "none"
        : normalizeColor(parsed.data.background),
    border:
      parsed.data.border === undefined || parsed.data.border === "none"
        ? "none"
        : {
            color: normalizeColor(parsed.data.border.color),
            width: parsed.data.border.width,
          },
  };
}

export function isDefaultAppearance(appearance: ComponentAppearance | undefined): boolean {
  if (!appearance) return true;
  return appearance.background === "none" && appearance.border === "none";
}

export function compactAppearanceForStorage(
  appearance: ComponentAppearance,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (appearance.background !== "none") {
    out.background = appearance.background;
  }
  if (appearance.border !== "none") {
    out.border = appearance.border;
  }
  return out;
}

export function validateAppearance(raw: unknown):
  | { ok: true; data: ComponentAppearance; warnings: string[] }
  | { ok: false; error: string } {
  if (raw === undefined || raw === null) {
    return { ok: true, data: DEFAULT_COMPONENT_APPEARANCE, warnings: [] };
  }
  if (typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "Appearance harus berupa objek." };
  }
  const parsed = ComponentAppearanceSchema.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return {
      ok: false,
      error: first
        ? `Appearance tidak valid: ${first.message}`
        : "Appearance tidak valid.",
    };
  }

  const normalized: ComponentAppearance = {
    background:
      parsed.data.background === undefined || parsed.data.background === "none"
        ? "none"
        : normalizeColor(parsed.data.background),
    border:
      parsed.data.border === undefined || parsed.data.border === "none"
        ? "none"
        : {
            color: normalizeColor(parsed.data.border.color),
            width: parsed.data.border.width,
          },
  };

  const compact = compactAppearanceForStorage(normalized);
  if (JSON.stringify(compact).length > MAX_APPEARANCE_BYTES) {
    return {
      ok: false,
      error: `Ukuran appearance melebihi batas ${MAX_APPEARANCE_BYTES} byte.`,
    };
  }

  const warnings: string[] = [];
  if (normalized.background !== "none") {
    const fg = pickSafeForeground(resolveHexForContrast(normalized.background));
    if (fg.contrast < MIN_TEXT_CONTRAST_AA) {
      return {
        ok: false,
        error: `Kontras background ${normalized.background} terlalu rendah (${fg.contrast.toFixed(2)}:1).`,
      };
    }
  }

  if (normalized.border !== "none") {
    const borderRatio = contrastRatio(
      resolveHexForContrast(normalized.border.color),
      FRAME_REFERENCE_HEX,
    );
    if (borderRatio < MIN_BORDER_CONTRAST) {
      warnings.push(
        `Border ${normalized.border.color} sangat dekat dengan warna frame.`,
      );
    }
  }

  return { ok: true, data: normalized, warnings };
}

function toCssColor(value: ColorValue): string {
  if (value === "hitam" || value === "putih" || value === "biru") {
    return TOKEN_CSS_VAR_MAP[value];
  }
  return value;
}

export function resolveAppearanceStyles(
  raw?: ComponentAppearance | null,
): {
  style: CSSProperties;
  isTransparent: boolean;
  hasCustomBackground: boolean;
  foregroundHex: string | null;
  contrastRatioValue: number | null;
} {
  const appearance = raw ? normalizeAppearance(raw) : DEFAULT_COMPONENT_APPEARANCE;
  const style: Record<string, string> = {
    backgroundColor: "transparent",
    borderStyle: "none",
    borderWidth: "0px",
  };

  let foregroundHex: string | null = null;
  let contrastRatioValue: number | null = null;
  const hasCustomBackground = appearance.background !== "none";

  if (appearance.background !== "none") {
    style.backgroundColor = toCssColor(appearance.background);
    const bgHex = resolveHexForContrast(appearance.background);
    const fg = pickSafeForeground(bgHex);
    foregroundHex = fg.ink;
    contrastRatioValue = fg.contrast;
    style.color = fg.ink;
    style["--ink"] = fg.ink;
    style["--ink-secondary"] = fg.inkSecondary;
    style["--ink-muted"] = fg.inkMuted;
    if (fg.ink === "#FFFFFF") {
      style["--line"] = "rgba(255, 255, 255, 0.22)";
      style["--line-strong"] = "rgba(255, 255, 255, 0.36)";
      style["--surface-sunken"] = "rgba(255, 255, 255, 0.14)";
      style["--surface-warm"] = "rgba(255, 255, 255, 0.08)";
    }
  }

  if (appearance.border !== "none") {
    style.borderStyle = "solid";
    style.borderColor = toCssColor(appearance.border.color);
    style.borderWidth = appearance.border.width === "tebal" ? "2px" : "1px";
  }

  return {
    style: style as CSSProperties,
    isTransparent: appearance.background === "none",
    hasCustomBackground,
    foregroundHex,
    contrastRatioValue,
  };
}
