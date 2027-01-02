import { expect, it, vi } from "vitest";
import { getImageProps } from "next/image";
import { verifyOwner } from "@/app/auth/admin-mfa/actions";

const enroll = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/owner", () => ({
  ownerSession: async () => ({
    status: "mfa",
    client: { auth: { mfa: { enroll } } },
  }),
  allowAttempt: async () => true,
}));

it("renders multiline Supabase SVG without changing its contents", async () => {
  const svg = '<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg"/>\n';
  enroll.mockResolvedValue({
    data: { id: "test", totp: { qr_code: "data:image/svg+xml;utf-8," + svg } },
  });
  const state = await verifyOwner({}, new FormData());
  const { props } = getImageProps({
    src: state.qr!,
    alt: "QR",
    width: 207,
    height: 207,
    unoptimized: true,
  });
  expect(props.src).toBe("data:image/svg+xml;base64," + Buffer.from(svg.trim()).toString("base64"));
  const retry = await verifyOwner(state, new FormData());
  expect(retry).toMatchObject({ ...state, error: "Masukkan enam angka." });
  expect(enroll).toHaveBeenCalledTimes(1);
});
