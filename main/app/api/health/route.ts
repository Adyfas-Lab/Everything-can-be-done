import { checkDbHealth } from "@/lib/db/client";

export async function GET() {
  const ok = await checkDbHealth();
  if (!ok) {
    return Response.json({ ok: false, db: "down" }, { status: 503 });
  }
  return Response.json({ ok: true, db: "ok" }, { status: 200 });
}
