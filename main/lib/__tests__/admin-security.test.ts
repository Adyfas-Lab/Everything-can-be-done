import { beforeEach, expect, it, vi } from "vitest";
import { ownerSession, confirmOwnerAction } from "@/lib/auth/owner";
import { resetAction } from "@/app/admin/database/actions";
import { APP_NAME } from "@/lib/brand";

const mock = vi.hoisted(() => ({
  getUser: vi.fn(),
  getClaims: vi.fn(),
  verify: vi.fn(),
  query: vi.fn(),
  headers: vi.fn(),
  reset: vi.fn(),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      getUser: mock.getUser,
      getClaims: mock.getClaims,
      mfa: { challengeAndVerify: mock.verify },
    },
  }),
}));
vi.mock("@/lib/db/client", () => ({ getSqlClient: () => mock.query }));
vi.mock("next/headers", () => ({ headers: mock.headers }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/db/services/user-cleanup", () => ({
  runDatabaseReset: mock.reset,
}));
const user = {
  id: "owner",
  email: "owner@example.org",
  app_metadata: { athena_owner: true },
  factors: [{ id: "key", factor_type: "totp", status: "verified" }],
};
const claims = {
  sub: user.id,
  session_id: "session",
  aal: "aal2",
  amr: ["password", "totp"],
};
beforeEach(() => {
  vi.resetAllMocks();
  mock.getUser.mockResolvedValue({ data: { user } });
  mock.getClaims.mockResolvedValue({ data: { claims } });
  mock.query.mockReturnValue([{ fresh: true }]);
  mock.headers.mockReturnValue(
    new Headers({
      host: "example.org",
      origin: "https://example.org",
      "x-forwarded-proto": "https",
    }),
  );
  mock.verify.mockResolvedValue({ error: null });
});
it("rejects a regular user before querying owner data", async () => {
  mock.getUser.mockResolvedValue({
    data: { user: { ...user, app_metadata: {} } },
  });
  expect((await ownerSession()).status).toBe("not_admin");
  expect(mock.query).not.toHaveBeenCalled();
});
it.each([
  [{ sub: "other" }, "not_admin"],
  [{ session_id: null }, "not_admin"],
  [{ amr: ["oauth", "totp"] }, "not_admin"],
  [{ amr: ["password"] }, "mfa"],
  [{ aal: "aal1" }, "mfa"],
] as const)("checks claims %o", async (patch, status) => {
  mock.getClaims.mockResolvedValue({
    data: { claims: { ...claims, ...patch } },
  });
  expect((await ownerSession()).status).toBe(status);
});
it("denies an expired session", async () => {
  mock.query.mockReturnValue([{ fresh: false }]);
  const session = await ownerSession();
  expect(session.status).toBe("expired");
  expect(await confirmOwnerAction(session, "123456")).toBeTruthy();
  expect(mock.verify).not.toHaveBeenCalled();
});
it("honors the MFA attempt limit", async () => {
  const session = await ownerSession();
  mock.query.mockReturnValue([]);
  expect(await confirmOwnerAction(session, "123456")).toContain("Batas");
  expect(mock.verify).not.toHaveBeenCalled();
});
const form = () => {
  const f = new FormData();
  f.set("revision", "a".repeat(32));
  f.set("phrase", "RESET DATA " + APP_NAME.toUpperCase());
  f.set("reason", "privacy");
  f.set("code", "123456");
  return f;
};
it("rejects a mismatched origin and invalid confirmation", async () => {
  mock.headers.mockReturnValueOnce(
    new Headers({ host: "example.org", origin: "https://other.example.org" }),
  );
  expect(await resetAction("", form())).toContain("Asal");
  const invalid = form();
  invalid.set("phrase", "wrong");
  expect(await resetAction("", invalid)).toContain("frasa");
  expect(mock.reset).not.toHaveBeenCalled();
  expect(mock.verify).not.toHaveBeenCalled();
});
it("requires fresh verification and never persists the code", async () => {
  mock.verify.mockResolvedValueOnce({ error: { message: "invalid" } });
  expect(await resetAction("", form())).toContain("Kode salah");
  expect(mock.reset).not.toHaveBeenCalled();
  expect(await resetAction("", form())).toContain("berhasil");
  expect(mock.verify).toHaveBeenCalledTimes(2);
  expect(mock.reset).toHaveBeenCalledTimes(1);
  expect(
    JSON.stringify([mock.reset.mock.calls, mock.query.mock.calls]),
  ).not.toContain("123456");
});
