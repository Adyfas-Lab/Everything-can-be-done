const AUTH_PATHS = new Set(["/auth", "/login", "/register"]);

function isAuthPath(pathname: string): boolean {
  return (
    AUTH_PATHS.has(pathname) ||
    pathname.startsWith("/auth/")
  );
}

export function sanitizeNextPath(raw?: string | null): string {
  if (!raw) return "/workspace";
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/")) return "/workspace";
  if (trimmed.startsWith("//")) return "/workspace";
  if (trimmed.includes("\\")) return "/workspace";
  const pathname = trimmed.split(/[?#]/, 1)[0];
  if (isAuthPath(pathname)) return "/workspace";
  return trimmed;
}

export function buildPathWithSearch(
  pathname: string,
  params: Record<string, string | string[] | undefined>,
): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (Array.isArray(value)) {
      for (const item of value) search.append(key, item);
    } else if (typeof value === "string") {
      search.set(key, value);
    }
  }
  const query = search.toString();
  return query ? `${pathname}?${query}` : pathname;
}
