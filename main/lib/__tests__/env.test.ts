import { afterEach, describe, expect, it } from "vitest";
import { checkDbHealth } from "@/lib/db/client";
import { getDatabaseUrl, getPublicEnv } from "@/lib/env";

const ORIGINAL_ENV = { ...process.env };

afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
});

describe("env helpers", () => {
  it("throws error naming DATABASE_URL when unset", () => {
    delete process.env.DATABASE_URL;
    expect(() => getDatabaseUrl()).toThrow(/DATABASE_URL/);
  });

  it("does not echo malformed DATABASE_URL secret value", () => {
    const fakeSecret = "super-secret-password-value";
    process.env.DATABASE_URL = fakeSecret;
    let message = "";
    try {
      getDatabaseUrl();
    } catch (err) {
      message = err instanceof Error ? err.message : String(err);
    }
    expect(message).toContain("DATABASE_URL");
    expect(message).not.toContain(fakeSecret);
  });

  it("accepts publishable key or anon key for public env", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_pub_test";
    expect(getPublicEnv()).toEqual({
      url: "https://example.supabase.co",
      publishableKey: "sb_pub_test",
    });

    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon_test";
    expect(getPublicEnv()).toEqual({
      url: "https://example.supabase.co",
      publishableKey: "anon_test",
    });
  });

  it("returns false from checkDbHealth when DATABASE_URL is unset", async () => {
    delete process.env.DATABASE_URL;
    await expect(checkDbHealth()).resolves.toBe(false);
  });
});
