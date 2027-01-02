import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import {
  oauthNext,
  buildOAuthCallbackUrl,
  resolveSiteOrigin,
  mapOAuthError,
} from "../auth/oauth";
import { GET } from "@/app/auth/callback/route";
const mocks = vi.hoisted(() => ({
  exchange: vi.fn(),
  signOut: vi.fn(),
  resolve: vi.fn(),
  set: vi.fn(),
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => ({ value: "/workspace?prompt=test" }),
    set: mocks.set,
  }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { exchangeCodeForSession: mocks.exchange, signOut: mocks.signOut },
  }),
}));
vi.mock("@/lib/db/services/account", () => ({
  resolveAccountContext: mocks.resolve,
}));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw Error(path);
  },
}));
describe("Google OAuth", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://app.example.org/");
    mocks.exchange.mockResolvedValue({
      data: { user: { id: "id", email: "test@example.org" } },
    });
  });
  it("uses a fixed callback and rejects untrusted hosts", () => {
    expect(buildOAuthCallbackUrl(resolveSiteOrigin(new Headers()))).toBe(
      "https://app.example.org/auth/callback",
    );
    expect(() =>
      resolveSiteOrigin(new Headers({ host: "bad.example" }), ""),
    ).toThrow();
    expect(resolveSiteOrigin(new Headers({ host: "localhost:3000" }), "")).toBe(
      "http://localhost:3000",
    );
    expect(mapOAuthError("constructor")).toBeUndefined();
  });
  it.each([
    "//example.org",
    "/auth/login",
    "/a/..//evil.test",
    "/\\bad",
    "https://evil.test",
  ])("blocks %s", (path) => expect(oauthNext(path)).toBe("/workspace"));
  const callback = () =>
    GET(new NextRequest("https://app.example.org/auth/callback?code=mock"));
  it("provisions and returns to workspace", async () => {
    mocks.resolve.mockResolvedValue({
      limits: { isActive: true },
      profile: { role: "user" },
    });
    await expect(callback()).rejects.toThrow(
      "https://app.example.org/workspace?prompt=test",
    );
    expect(mocks.set).toHaveBeenCalledWith(
      "athena_oauth_next",
      "",
      expect.objectContaining({ maxAge: 0 }),
    );
    expect(mocks.signOut).not.toHaveBeenCalled();
  });
  it.each(["admin_google_not_allowed", "provisioning_failed"])(
    "clears session on %s",
    async (reason) => {
      if (reason === "provisioning_failed")
        mocks.resolve.mockRejectedValue(Error("database"));
      else
        mocks.resolve.mockResolvedValue({
          limits: { isActive: true },
          profile: { role: "admin" },
        });
      await expect(callback()).rejects.toThrow("error=" + reason);
      expect(mocks.signOut).toHaveBeenCalledWith({ scope: "local" });
    },
  );
  it("signs inactive accounts out", async () => {
    mocks.resolve.mockResolvedValue({
      limits: { isActive: false },
      profile: { role: "user" },
    });
    await expect(callback()).rejects.toThrow("error=account_inactive");
    expect(mocks.signOut).toHaveBeenCalledWith({ scope: "local" });
  });
  it("rejects invalid codes", async () => {
    mocks.exchange.mockResolvedValue({ error: Error("invalid") });
    await expect(callback()).rejects.toThrow("error=oauth_failed");
    expect(mocks.resolve).not.toHaveBeenCalled();
  });
});
