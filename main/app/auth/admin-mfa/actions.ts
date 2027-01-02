"use server";
import { redirect } from "next/navigation";
import { APP_NAME } from "@/lib/brand";
import { ownerSession, recordAdminEvent, allowAttempt } from "@/lib/auth/owner";

type State = { qr?: string; id?: string; error?: string };
export async function verifyOwner(prev: State, form: FormData): Promise<State> {
  const session = await ownerSession();
  if (session.status !== "mfa") redirect("/admin");
  const { client, factor } = session;
  if (!(await allowAttempt("mfa")))
    return {
      ...prev,
      error: "Batas percobaan tercapai. Coba lagi dalam lima menit.",
    };
  if (!factor && !prev.id) {
    const { data, error } = await client.auth.mfa.enroll({
      factorType: "totp",
      issuer: APP_NAME,
      friendlyName: APP_NAME + " " + crypto.randomUUID(),
    });
    if (error)
      return { error: "QR gagal dibuat. Periksa pengaturan TOTP di Supabase." };
    // Supabase wraps raw, multiline XML in a data URL.
    const prefix = "data:image/svg+xml;utf-8,";
    const source = data.totp.qr_code.trim();
    const qr = source.startsWith(prefix)
      ? "data:image/svg+xml;base64," +
        Buffer.from(source.slice(prefix.length), "utf8").toString("base64")
      : source;
    return { qr, id: data.id };
  }
  const factorId = factor?.id ?? prev.id;
  const code = String(form.get("code") ?? "");
  if (!factorId || !/^\d{6}$/.test(code))
    return { ...prev, error: "Masukkan enam angka." };
  const { error } = await client.auth.mfa.challengeAndVerify({
    factorId,
    code,
  });
  await recordAdminEvent(session.admin.id, "mfa", !error);
  if (error)
    return {
      ...prev,
      error: "Kode salah atau kedaluwarsa. Coba kode terbaru.",
    };
  redirect("/admin");
}
