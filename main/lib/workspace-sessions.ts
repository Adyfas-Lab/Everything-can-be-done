export type RecentWorkspaceSession = {
  id: string;
  title: string;
  project: string;
  updatedAt: string;
};

const STORAGE_KEY = "athena:recent-sessions";
const PENDING_PREFIX = "athena:pending-prompt:";
const MAX_RECENT = 8;

export const DEMO_SESSIONS: RecentWorkspaceSession[] = [
  {
    id: "chat-demo-profit",
    title: "Analisis profit & rekonsiliasi",
    project: "analisis-profit",
    updatedAt: "09:00",
  },
  {
    id: "chat-demo-harga",
    title: "Strategi harga produk",
    project: "strategi-harga",
    updatedAt: "Kemarin",
  },
];

function hasBrowserStorage(): boolean {
  return typeof window !== "undefined";
}

function readStoredSessions(): RecentWorkspaceSession[] {
  if (!hasBrowserStorage()) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is RecentWorkspaceSession =>
        typeof item === "object" &&
        item !== null &&
        typeof (item as Record<string, unknown>).id === "string" &&
        typeof (item as Record<string, unknown>).title === "string" &&
        typeof (item as Record<string, unknown>).project === "string" &&
        typeof (item as Record<string, unknown>).updatedAt === "string",
    );
  } catch {
    return [];
  }
}

function writeStoredSessions(sessions: RecentWorkspaceSession[]): void {
  if (!hasBrowserStorage()) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
  } catch {
    // Storage bisa tidak tersedia (private mode); abaikan.
  }
}

function randomHex(length: number): string {
  const bytes = new Uint8Array(Math.ceil(length / 2));
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, length);
}

function timeLabel(): string {
  return new Date().toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function slugifyProjectName(text: string): string {
  const slug = text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32)
    .replace(/-+$/g, "");
  return slug || "proyek-baru";
}

export function listRecentSessions(): RecentWorkspaceSession[] {
  const stored = readStoredSessions();
  const seen = new Set(stored.map((session) => session.id));
  const demos = DEMO_SESSIONS.filter((session) => !seen.has(session.id));
  return [...stored, ...demos].slice(0, MAX_RECENT);
}

export function createWorkspaceSession(prompt: string): RecentWorkspaceSession {
  const clean = prompt.trim().replace(/\s+/g, " ");
  const title =
    clean.length > 42 ? `${clean.slice(0, 42).trimEnd()}…` : clean || "Proyek baru";
  const session: RecentWorkspaceSession = {
    id: `chat-${randomHex(10)}`,
    title,
    project: slugifyProjectName(clean),
    updatedAt: timeLabel(),
  };

  if (hasBrowserStorage()) {
    const stored = readStoredSessions().filter((item) => item.id !== session.id);
    writeStoredSessions([session, ...stored].slice(0, MAX_RECENT));
    try {
      window.sessionStorage.setItem(PENDING_PREFIX + session.id, clean);
    } catch {
      // Abaikan jika sessionStorage tidak tersedia.
    }
  }

  return session;
}

export function takePendingPrompt(sessionId: string): string | null {
  if (!hasBrowserStorage()) return null;
  try {
    const key = PENDING_PREFIX + sessionId;
    const value = window.sessionStorage.getItem(key);
    if (value) window.sessionStorage.removeItem(key);
    return value;
  } catch {
    return null;
  }
}
