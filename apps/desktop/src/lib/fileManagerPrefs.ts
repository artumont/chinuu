const STORAGE_PREFIX = "chinuu.fm.";
const RECENT_KEY = `${STORAGE_PREFIX}recent:`;
const EXPANDED_KEY = `${STORAGE_PREFIX}expanded:`;
const DEFAULT_RECENT_LIMIT = 8;

type StoredJson =
  | string
  | number
  | boolean
  | null
  | StoredJson[]
  | { [key: string]: StoredJson };

function recentKey(root: string): string {
  return `${RECENT_KEY}${root}`;
}

function expandedKey(root: string): string {
  return `${EXPANDED_KEY}${root}`;
}

function readStored(key: string): StoredJson {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return null;
    return JSON.parse(raw) as StoredJson;
  } catch {
    return null;
  }
}

function writeStored(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // localStorage unavailable; preferences remain in memory for the session.
  }
}

function normalizeStringList(parsed: StoredJson): string[] {
  if (!Array.isArray(parsed)) return [];
  const items: string[] = [];
  const seen = new Set<string>();
  for (const item of parsed) {
    if (typeof item !== "string" || item.length === 0) continue;
    if (seen.has(item)) continue;
    seen.add(item);
    items.push(item);
  }
  return items;
}

export function loadRecentNotes(root: string): string[] {
  try {
    return normalizeStringList(readStored(recentKey(root)));
  } catch {
    return [];
  }
}

export function recordRecentNote(
  root: string,
  path: string,
  max?: number,
): string[] {
  try {
    const current = loadRecentNotes(root);
    if (typeof path !== "string" || path.length === 0) return current;
    const limit =
      typeof max === "number" && Number.isFinite(max) && max >= 1
        ? Math.floor(max)
        : DEFAULT_RECENT_LIMIT;
    const next = [path, ...current.filter((item) => item !== path)].slice(
      0,
      limit,
    );
    writeStored(recentKey(root), next);
    return next;
  } catch {
    return [];
  }
}

export function loadExpandedFolders(root: string): string[] {
  try {
    return normalizeStringList(readStored(expandedKey(root)));
  } catch {
    return [];
  }
}

export function saveExpandedFolders(root: string, paths: string[]): void {
  try {
    if (!Array.isArray(paths)) return;
    writeStored(expandedKey(root), normalizeStringList(paths));
  } catch {
    // Ignore malformed input.
  }
}
