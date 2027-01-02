import { headers } from "next/headers";

export async function validAdminOrigin() {
  const h = await headers();
  const host = h.get("host");
  const origin = h.get("origin");
  const protocol = h.get("x-forwarded-proto");
  if (!host || !origin) return false;
  if (protocol === "https" || protocol === "http")
    return origin === protocol + "://" + host;
  return origin === "https://" + host || origin === "http://" + host;
}
