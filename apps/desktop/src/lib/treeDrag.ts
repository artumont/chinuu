import { noteDirectory, normalizePath } from "./noteImages.ts";
import { isPathInside, samePath } from "./noteDrop.ts";

export const TREE_DRAG_MIME = "application/x-chinuu-tree-path";

export interface TreeDragEntry {
  readonly path: string;
  readonly name: string;
  readonly isFolder: boolean;
}

export type TreeDropReason =
  "root" | "outside-root" | "same-parent" | "self" | "descendant";

export type TreeDropValidation =
  | { ok: true; destinationPath: string }
  | { ok: false; reason: TreeDropReason; message: string };

export function treeDragEntry(
  path: string,
  isFolder: boolean,
  name?: string,
): TreeDragEntry {
  return {
    path,
    isFolder,
    name: name && name.length > 0 ? name : pathName(path),
  };
}

export function encodeTreeDrag(entry: TreeDragEntry): string {
  return JSON.stringify({
    path: entry.path,
    name: entry.name,
    isFolder: entry.isFolder,
  });
}

export function parseTreeDrag(
  raw: string | null | undefined,
): TreeDragEntry | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return null;
    const record = parsed as Record<string, unknown>;
    if (typeof record.path !== "string" || record.path.length === 0) {
      return null;
    }
    if (typeof record.name !== "string" || record.name.length === 0) {
      return null;
    }
    if (typeof record.isFolder !== "boolean") return null;
    return {
      path: record.path,
      name: record.name,
      isFolder: record.isFolder,
    };
  } catch {
    return null;
  }
}

function pathName(path: string): string {
  const trimmed = normalizePath(path).replace(/[\\/]+$/, "");
  const index = Math.max(trimmed.lastIndexOf("/"), trimmed.lastIndexOf("\\"));
  return index >= 0 ? trimmed.slice(index + 1) : trimmed;
}

export function validateTreeDrop(
  entry: TreeDragEntry,
  destDir: string,
  rootPath: string,
): TreeDropValidation {
  if (samePath(entry.path, rootPath)) {
    return {
      ok: false,
      reason: "root",
      message: "The workspace root cannot be moved",
    };
  }
  if (!samePath(destDir, rootPath) && !isPathInside(rootPath, destDir)) {
    return {
      ok: false,
      reason: "outside-root",
      message: "Items can only move inside the workspace",
    };
  }
  if (samePath(entry.path, destDir)) {
    return {
      ok: false,
      reason: "self",
      message: entry.isFolder
        ? "Cannot move a folder into itself"
        : "Cannot move a file into itself",
    };
  }
  if (entry.isFolder && isPathInside(entry.path, destDir)) {
    return {
      ok: false,
      reason: "descendant",
      message: "Cannot move a folder into its own subfolder",
    };
  }
  if (samePath(noteDirectory(entry.path), destDir)) {
    return {
      ok: false,
      reason: "same-parent",
      message: "Already in this folder",
    };
  }
  const separator =
    destDir.includes("\\") && !destDir.includes("/") ? "\\" : "/";
  const trimmedDest = destDir.replace(/[\\/]+$/, "");
  return {
    ok: true,
    destinationPath: `${trimmedDest}${separator}${pathName(entry.path)}`,
  };
}
