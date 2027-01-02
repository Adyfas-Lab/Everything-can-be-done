import { expect, it, vi } from "vitest";
import { controlAccount } from "@/app/admin/users/[userId]/controls";

const mock = vi.hoisted(() => ({
  query: vi.fn(),
  updateUserById: vi.fn(),
  recordAdminEvent: vi.fn(),
}));
vi.mock("@/lib/auth/admin-origin", () => ({
  validAdminOrigin: async () => true,
}));
vi.mock("@/lib/auth/owner", () => ({
  ownerSession: async () => ({
    status: "ready",
    factor: { id: "factor" },
    admin: { id: "owner" },
  }),
  confirmOwnerAction: async () => null,
  recordAdminEvent: mock.recordAdminEvent,
}));
vi.mock("@/lib/db/client", () => ({
  getSqlClient: () => ({
    begin: (work: (tx: typeof mock.query) => Promise<void>) => work(mock.query),
  }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    auth: { admin: { updateUserById: mock.updateUserById } },
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

it.each([
  ["logout", "Keluar semua sesi"],
  ["ban", "Blokir login"],
  ["unban", "Buka blokir login"],
  ["reset", "Reset kuota"],
])(
  "audits %s using only scalar parameters on the shared client",
  async (action, label) => {
    vi.clearAllMocks();
    const id = "27cd4a61-e4c4-4c33-a5e4-daca2b60f5ce";
    const form = new FormData();
    for (const [key, value] of Object.entries({
      id,
      action,
      reason: "Uji",
      code: "123456",
    }))
      form.set(key, value);
    mock.query.mockResolvedValue([{ user_id: id, banned: action === "unban" }]);
    mock.updateUserById.mockResolvedValue({ error: null });
    expect(await controlAccount("", form)).toBe(label + " berhasil.");
    const audit = mock.query.mock.calls.at(-1)!;
    expect(audit[0].join("")).toContain("insert into limit_audit_log");
    expect(audit.slice(1)).toEqual([id, "owner", label, "Uji"]);
    if (action === "logout") {
      expect(mock.query.mock.calls.at(-2)?.[0].join("")).toContain(
        "sessions_revoked_at=clock_timestamp()",
      );
      expect(mock.updateUserById).not.toHaveBeenCalled();
    }
  },
);
