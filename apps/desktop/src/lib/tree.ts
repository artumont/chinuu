import type { ChinuuFile, ChinuuFolder, ChinuuFsIndex } from "@chinuu/api";

export interface FolderTree {
  folder: ChinuuFolder;
  folders: FolderTree[];
  files: ChinuuFile[];
}

function byName(a: { name: string }, b: { name: string }): number {
  return a.name.localeCompare(b.name);
}

function parentPath(path: string): string {
  const trimmed = path.replace(/[\\/]+$/, "");
  const index = Math.max(trimmed.lastIndexOf("/"), trimmed.lastIndexOf("\\"));
  return index > 0 ? trimmed.slice(0, index) : trimmed;
}

export function buildFolderTree(index: ChinuuFsIndex): FolderTree | null {
  const folders = new Map<string, FolderTree>();
  let rootPath: string | null = null;

  for (const node of Object.values(index.flatIndex)) {
    if ("Folder" in node) {
      const { Folder } = node;
      folders.set(Folder.path, {
        folder: Folder,
        folders: [],
        files: [...Folder.children].sort(byName),
      });
      if (Folder.path === index.rootPath) {
        rootPath = Folder.path;
      }
    }
  }

  if (rootPath === null) {
    return null;
  }

  for (const [path, node] of folders) {
    if (path === rootPath) continue;
    folders.get(parentPath(path))?.folders.push(node);
  }

  for (const node of folders.values()) {
    node.folders.sort((a, b) => byName(a.folder, b.folder));
  }

  return folders.get(rootPath) ?? null;
}

export function findFileByPath(
  index: ChinuuFsIndex,
  path: string,
): ChinuuFile | null {
  for (const node of Object.values(index.flatIndex)) {
    if ("File" in node && node.File.path === path) {
      return node.File;
    }
  }
  return null;
}
