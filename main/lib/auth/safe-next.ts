export function sanitizeNextPath(raw?: string | null): string {
  if (!raw) return "/workspace";
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/")) return "/workspace";
  if (trimmed.startsWith("//")) return "/workspace";
  if (trimmed.includes("\\")) return "/workspace";
  if (trimmed === "/auth" || trimmed.startsWith("/auth/")) return "/workspace";
  return trimmed;
}
