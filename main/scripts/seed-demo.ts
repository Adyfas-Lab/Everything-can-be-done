import { config as loadEnv } from "dotenv";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { profiles, workspaces } from "@/lib/db/schema";
import { isWorkspaceEmpty, seedDemoWorkspaceDb } from "@/lib/db/services/seed";

loadEnv({ path: ".env.local" });
loadEnv();

async function main() {
  const demoEmail = process.env.SEED_DEMO_EMAIL?.trim();
  if (!demoEmail) {
    throw new Error("Env wajib belum diset: SEED_DEMO_EMAIL");
  }

  const db = getDb();
  const [profile] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.email, demoEmail))
    .limit(1);

  if (!profile) {
    throw new Error(
      `Profil untuk ${demoEmail} belum ada. Jalankan npm run db:seed-accounts terlebih dahulu.`,
    );
  }

  const [workspace] = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.ownerId, profile.id))
    .limit(1);

  if (!workspace) {
    throw new Error(
      `Workspace untuk ${demoEmail} belum ada. Jalankan npm run db:seed-accounts terlebih dahulu.`,
    );
  }

  const result = await db.transaction(async (tx) => {
    const empty = await isWorkspaceEmpty(tx, workspace.id);
    if (!empty) {
      return { skipped: true };
    }
    return seedDemoWorkspaceDb(tx, {
      workspaceId: workspace.id,
      uploadedBy: profile.id,
    });
  });

  if (result.skipped) {
    console.log(
      `Seed demo dilewati: workspace ${workspace.id} sudah berisi data.`,
    );
  } else {
    console.log(`Seed demo selesai untuk workspace ${workspace.id}.`);
  }

  process.exit(0);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
