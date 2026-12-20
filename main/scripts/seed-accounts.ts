import { config as loadEnv } from "dotenv";
import { createAdminClient } from "@/lib/supabase/admin";
import { provisionAccount } from "@/lib/db/services/account";

loadEnv({ path: ".env.local" });
loadEnv();

function readRequiredEnv(name: string): string {
  const val = process.env[name]?.trim();
  if (!val) {
    throw new Error(`Env wajib belum diset: ${name}`);
  }
  return val;
}

async function ensureAuthUser(params: {
  email: string;
  password: string;
  role: "admin" | "user";
}) {
  const supabase = createAdminClient();
  const { data: listed, error: listErr } =
    await supabase.auth.admin.listUsers({ perPage: 200 });
  if (listErr) {
    throw new Error(`Gagal memeriksa daftar user Auth: ${listErr.message}`);
  }

  let existing = listed.users.find(
    (u) => u.email?.toLowerCase() === params.email.toLowerCase(),
  );

  if (!existing) {
    const { data: created, error: createErr } =
      await supabase.auth.admin.createUser({
        email: params.email,
        password: params.password,
        email_confirm: true,
      });
    if (createErr || !created.user) {
      throw new Error(
        `Gagal membuat user Auth (${params.email}): ${createErr?.message ?? "unknown"}`,
      );
    }
    existing = created.user;
  }

  const context = await provisionAccount({
    userId: existing.id,
    email: existing.email ?? params.email,
    role: params.role,
    forceRole: params.role === "admin",
  });

  console.log(
    `Provisioned ${params.role}: ${context.profile.email} (workspace=${context.workspaceId})`,
  );
}

async function main() {
  const adminEmail = readRequiredEnv("SEED_ADMIN_EMAIL");
  const adminPassword = readRequiredEnv("SEED_ADMIN_PASSWORD");
  const demoEmail = readRequiredEnv("SEED_DEMO_EMAIL");
  const demoPassword = readRequiredEnv("SEED_DEMO_PASSWORD");

  await ensureAuthUser({
    email: adminEmail,
    password: adminPassword,
    role: "admin",
  });
  await ensureAuthUser({
    email: demoEmail,
    password: demoPassword,
    role: "user",
  });

  process.exit(0);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
