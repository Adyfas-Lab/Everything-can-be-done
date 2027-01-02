import { sanitizeNextPath } from "./safe-next";

export const OAUTH_NEXT_COOKIE = "athena_oauth_next";
export const cookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/auth",
  maxAge: 600,
} as const;

export function resolveSiteOrigin(
  headers: Pick<Headers, "get">,
  site = process.env.NEXT_PUBLIC_SITE_URL,
) {
  if (site) {
    const url = new URL(site);
    if (!["https:", "http:"].includes(url.protocol))
      throw Error("Invalid site URL");
    return url.origin;
  }
  const host = headers.get("x-forwarded-host") || headers.get("host");
  if (!host || !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host))
    throw Error("Set NEXT_PUBLIC_SITE_URL");
  const protocol = headers.get("x-forwarded-proto") || "http";
  if (protocol !== "http" && protocol !== "https")
    throw Error("Invalid protocol");
  return new URL(protocol + "://" + host).origin;
}
export const buildOAuthCallbackUrl = (origin: string) =>
  origin + "/auth/callback";
export function oauthNext(raw?: string) {
  const path = sanitizeNextPath(raw);
  if (encodeURIComponent(path).length > 3600 || /[\r\n\t]/.test(path))
    return "/workspace";
  const url = new URL(path, "https://local.invalid");
  return sanitizeNextPath(url.pathname + url.search + url.hash);
}
const messages = {
  account_inactive: "Akun dinonaktifkan. Hubungi administrator.",
  access_denied: "Masuk dengan Google dibatalkan.",
  admin_google_not_allowed:
    "Akun admin harus masuk lewat email dan kata sandi.",
  provisioning_failed:
    "Layanan database sedang tidak tersedia. Silakan coba lagi nanti.",
  oauth_failed: "Masuk dengan Google gagal. Silakan coba lagi.",
};
export function mapOAuthError(raw?: string) {
  return raw && Object.hasOwn(messages, raw)
    ? messages[raw as keyof typeof messages]
    : undefined;
}
