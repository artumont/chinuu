export interface RecentFolder {
  path: string;
  name: string;
  openedAt: number;
}

const STORAGE_KEY = "chinuu.recentFolders.v1";
const MAX_RECENT_FOLDERS = 8;

function folderName(path: string): string {
  const trimmed = path.replace(/[\\/]+$/, "");
  const separator = Math.max(
    trimmed.lastIndexOf("/"),
    trimmed.lastIndexOf("\\"),
  );
  return (separator >= 0 ? trimmed.slice(separator + 1) : trimmed) || path;
}

function readStored(): RecentFolder[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const folders: RecentFolder[] = [];
    for (const item of parsed) {
      if (
        typeof item !== "object" ||
        item === null ||
        typeof (item as { path?: unknown }).path !== "string"
      ) {
        continue;
      }
      const path = (item as { path: string }).path;
      if (!path) continue;
      const name =
        typeof (item as { name?: unknown }).name === "string" &&
        (item as { name: string }).name
          ? (item as { name: string }).name
          : folderName(path);
      const openedAt =
        typeof (item as { openedAt?: unknown }).openedAt === "number"
          ? (item as { openedAt: number }).openedAt
          : 0;
      folders.push({ path, name, openedAt });
    }
    return folders;
  } catch {
    return [];
  }
}

function writeStored(folders: readonly RecentFolder[]): RecentFolder[] {
  const next = [...folders];
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // localStorage unavailable; keep the list in memory for the session.
  }
  return next;
}

export function loadRecentFolders(): RecentFolder[] {
  return readStored().sort((a, b) => b.openedAt - a.openedAt);
}

export function addRecentFolder(path: string): RecentFolder[] {
  const next = [
    { path, name: folderName(path), openedAt: Date.now() },
    ...readStored().filter((folder) => folder.path !== path),
  ].slice(0, MAX_RECENT_FOLDERS);
  return writeStored(next);
}

export function removeRecentFolder(path: string): RecentFolder[] {
  return writeStored(readStored().filter((folder) => folder.path !== path));
}

export function saveRecentFolders(
  folders: readonly RecentFolder[],
): RecentFolder[] {
  return writeStored(folders);
}
