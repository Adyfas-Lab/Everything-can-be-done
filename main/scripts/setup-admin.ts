import { loadEnvConfig } from "@next/env";
import { getSqlClient } from "@/lib/db/client";
import { createAdminClient } from "@/lib/supabase/admin";
import { provisionAccount } from "@/lib/db/services/account";
import { z } from "zod";
loadEnvConfig(process.cwd(), true);

async function setup() {
  const email = z
    .string()
    .trim()
    .email()
    .parse(process.env.SEED_ADMIN_EMAIL)
    .toLowerCase();
  const password = z.string().min(8).parse(process.env.SEED_ADMIN_PASSWORD);
  const auth = createAdminClient().auth.admin;
  const db = getSqlClient();
  const [owner] = await db`select user_id from admin_owner`;
  const [existing] =
    await db`select id from auth.users where lower(email)=${email}`;
  const [other] =
    await db`select id from profiles where role='admin' and lower(email)<>${email}`;
  if (other || (owner && owner.user_id !== existing?.id)) throw Error();
  const result = existing
    ? await auth.getUserById(existing.id)
    : await auth.createUser({
        email,
        password,
        email_confirm: true,
        app_metadata: { athena_owner: true },
      });
  const user = result.data.user;
  if (
    result.error ||
    !user ||
    user.app_metadata.athena_owner !== true ||
    user.email?.toLowerCase() !== email
  )
    throw Error();
  const ctx = await provisionAccount({ userId: user.id, email, role: "admin" });
  if (ctx.profile.role !== "admin") throw Error();
  await db`insert into admin_owner(user_id) values(${user.id}) on conflict(user_id) do nothing`;
  console.log("Pemilik terdaftar. Password akun lama tidak diubah.");
}
setup()
  .catch(() => {
    console.error(
      "Setup gagal. Periksa konfigurasi, migrasi dan konflik pemilik. Akun biasa tidak dapat dipromosikan.",
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    if (process.env.DATABASE_URL) await getSqlClient().end();
  });
