import { describe, expect, it } from "vitest";
import { buildPathWithSearch, sanitizeNextPath } from "@/lib/auth/safe-next";

describe("sanitizeNextPath redirect safety", () => {
  it("allows safe internal relative paths", () => {
    expect(sanitizeNextPath("/workspace")).toBe("/workspace");
    expect(sanitizeNextPath("/workspace/abc/proj?x=1")).toBe("/workspace/abc/proj?x=1");
    expect(sanitizeNextPath("/workspace?prompt=hitung%20laba")).toBe(
      "/workspace?prompt=hitung%20laba",
    );
    expect(sanitizeNextPath("/admin/users")).toBe("/admin/users");
    expect(sanitizeNextPath(" /admin ")).toBe("/admin");
  });

  it("rejects empty, external, protocol-relative, backslash, and auth paths", () => {
    expect(sanitizeNextPath(null)).toBe("/workspace");
    expect(sanitizeNextPath(undefined)).toBe("/workspace");
    expect(sanitizeNextPath("")).toBe("/workspace");
    expect(sanitizeNextPath("https://evil.com")).toBe("/workspace");
    expect(sanitizeNextPath("//evil.com")).toBe("/workspace");
    expect(sanitizeNextPath("/\\evil.com")).toBe("/workspace");
    expect(sanitizeNextPath("/auth")).toBe("/workspace");
    expect(sanitizeNextPath("/auth/login")).toBe("/workspace");
    expect(sanitizeNextPath("/auth/register?next=/workspace")).toBe("/workspace");
    expect(sanitizeNextPath("/login")).toBe("/workspace");
    expect(sanitizeNextPath("/login?next=/workspace")).toBe("/workspace");
    expect(sanitizeNextPath("/register")).toBe("/workspace");
  });
});

describe("buildPathWithSearch", () => {
  it("keeps query parameters for post-auth redirects", () => {
    expect(
      buildPathWithSearch("/workspace", {
        prompt: "hitung laba bulan ini",
      }),
    ).toBe("/workspace?prompt=hitung+laba+bulan+ini");
    expect(buildPathWithSearch("/workspace", {})).toBe("/workspace");
    expect(
      buildPathWithSearch("/workspace", {
        prompt: ["satu", "dua"],
        empty: undefined,
      }),
    ).toBe("/workspace?prompt=satu&prompt=dua");
  });
});
