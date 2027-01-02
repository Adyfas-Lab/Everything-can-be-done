import { expect, it, vi } from "vitest";
import { logoutAction } from "@/app/auth/actions";
import { getSessionUser } from "@/lib/auth/server";

const mocks = vi.hoisted(() => ({
  io: vi.fn(),
  signOut: vi.fn(),
  getUser: vi.fn(),
  getSqlClient: vi.fn(),
}));
vi.mock("next/cache", () => ({ io: mocks.io }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => { throw Error(path); },
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: mocks }),
}));
vi.mock("@/lib/db/client", () => ({ getSqlClient: mocks.getSqlClient }));

it("redirects after logout and waits for request time before checking the anonymous session", async () => {
  mocks.signOut.mockResolvedValue({ error: null });
  await expect(logoutAction()).rejects.toThrow("/auth/login");
  expect(mocks.signOut).toHaveBeenCalledOnce();

  const request = Promise.withResolvers<void>();
  mocks.io.mockReturnValue(request.promise);
  mocks.getUser.mockResolvedValue({ data: { user: null } });
  const session = getSessionUser();
  await Promise.resolve();
  expect(mocks.getUser).not.toHaveBeenCalled();
  request.resolve();
  expect(await session).toBeNull();
  expect(mocks.getUser).toHaveBeenCalledOnce();
  expect(mocks.getSqlClient).not.toHaveBeenCalled();
});
