import { expect, it, vi, beforeEach } from "vitest";
import { registerAction } from "@/app/auth/actions";
const mocks = vi.hoisted(() => ({
  signUp: vi.fn(),
  signOut: vi.fn(),
  provision: vi.fn(),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: mocks }),
}));
vi.mock("@/lib/db/services/account", () => ({
  resolveAccountContext: mocks.provision,
}));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw Error(path);
  },
}));
const user = { id: "new", email: "test@example.com" };
function register(password = "test-password") {
  const form = new FormData();
  form.set("email", user.email);
  form.set("password", password);
  form.set("confirmPassword", password);
  return registerAction(null, form);
}
beforeEach(() => vi.resetAllMocks());
it("opens the workspace with a new session", async () => {
  mocks.signUp.mockResolvedValue({ data: { user, session: { user } } });
  await expect(register()).rejects.toThrow("/workspace");
  expect(mocks.provision).toHaveBeenCalledWith(user);
});
it.each(["email_exists", "user_already_exists"])("rejects %s", async (code) => {
  mocks.signUp.mockResolvedValue({ error: { code } });
  expect((await register())?.error).toContain("sudah terdaftar");
  expect(mocks.provision).not.toHaveBeenCalled();
});
it("does not provision without a session", async () => {
  mocks.signUp.mockResolvedValue({ data: { user, session: null } });
  expect((await register())?.message).toContain("verifikasi");
  expect(mocks.provision).not.toHaveBeenCalled();
});
it("rejects short passwords before signup", async () => {
  expect((await register("abc"))?.fieldErrors?.password).toBeTruthy();
  expect(mocks.signUp).not.toHaveBeenCalled();
});
it("clears local session on provisioning failure", async () => {
  mocks.signUp.mockResolvedValue({ data: { user, session: { user } } });
  mocks.provision.mockRejectedValue(Error());
  expect((await register())?.error).toBeTruthy();
  expect(mocks.signOut).toHaveBeenCalledWith({ scope: "local" });
});
