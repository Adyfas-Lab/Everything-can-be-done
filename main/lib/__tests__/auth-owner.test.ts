import { beforeEach, expect, it, vi } from "vitest";
import { getAdminContext, requireAdmin } from "../auth/admin";
const m = vi.hoisted(() => ({
  sql: vi.fn(),
  getUser: vi.fn(),
  getClaims: vi.fn(),
}));
vi.mock("@/lib/db/client", () => ({ getSqlClient: () => m.sql }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: m }),
}));
const user = {
  id: "owner",
  email: "owner@example.test",
  app_metadata: { athena_owner: true },
  factors: [{ factor_type: "totp", status: "verified" }],
};
function claims(aal = "aal2", methods = ["password", "totp"]) {
  m.getClaims.mockResolvedValue({
    data: {
      claims: {
        sub: user.id,
        session_id: "test",
        aal,
        amr: methods.map((method) => ({ method })),
      },
    },
  });
}
beforeEach(() => {
  vi.resetAllMocks();
  m.getUser.mockResolvedValue({ data: { user } });
  claims();
  m.sql.mockResolvedValue([{ fresh: true }]);
});
it("requires an authenticated user", async () => {
  m.getUser.mockResolvedValue({ data: { user: null } });
  await expect(requireAdmin()).rejects.toMatchObject({ status: 401 });
});
it("denies a non-owner", async () => {
  m.sql.mockResolvedValue([]);
  expect((await getAdminContext()).ok).toBe(false);
});
it("blocks Google sessions even with MFA", async () => {
  claims("aal2", ["oauth", "totp"]);
  expect((await getAdminContext()).ok).toBe(false);
});
it("requires MFA for actions", async () => {
  claims("aal1", ["password"]);
  await expect(requireAdmin()).rejects.toThrow();
});
it("rejects an expired session", async () => {
  m.sql.mockResolvedValue([{ fresh: false }]);
  expect(await getAdminContext()).toEqual({ ok: false, reason: "expired" });
});
it("rejects a removed factor", async () => {
  m.getUser.mockResolvedValue({ data: { user: { ...user, factors: [] } } });
  expect((await getAdminContext()).ok).toBe(false);
});
it("allows the active owner after password and TOTP", async () => {
  expect((await requireAdmin()).id).toBe(user.id);
});
