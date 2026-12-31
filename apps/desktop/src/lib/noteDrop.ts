import { normalizePath, noteDirectory } from "./noteImages.ts";

/** A point in the webview's CSS pixel coordinate space. */
export interface DropPoint {
  readonly x: number;
  readonly y: number;
}

/** Converts Tauri's physical drop coordinates into CSS pixels. */
export function dropPointToCss(
  position: DropPoint,
  devicePixelRatio = 1,
): DropPoint {
  const scale =
    Number.isFinite(devicePixelRatio) && devicePixelRatio > 0
      ? devicePixelRatio
      : 1;
  return { x: position.x / scale, y: position.y / scale };
}

interface PathParts {
  readonly root: string;
  readonly segments: string[];
  readonly windows: boolean;
}

function pathParts(path: string): PathParts {
  const normalized = normalizePath(path);
  const drive = /^([A-Za-z]:)[\\/]/.exec(normalized);
  if (drive) {
    return {
      root: `${drive[1].toLowerCase()}/`,
      segments: normalized
        .slice(3)
        .split(/[\\/]+/)
        .filter((segment) => segment.length > 0),
      windows: true,
    };
  }
  if (normalized.startsWith("\\\\")) {
    return {
      root: "//",
      segments: normalized
        .slice(2)
        .split(/[\\/]+/)
        .filter((segment) => segment.length > 0),
      windows: true,
    };
  }
  if (normalized.startsWith("/")) {
    return {
      root: "/",
      segments: normalized
        .slice(1)
        .split(/[\\/]+/)
        .filter((segment) => segment.length > 0),
      windows: false,
    };
  }
  return {
    root: "",
    segments: normalized
      .split(/[\\/]+/)
      .filter((segment) => segment.length > 0),
    windows: false,
  };
}

const sameSegment = (left: string, right: string, windows: boolean): boolean =>
  windows ? left.toLowerCase() === right.toLowerCase() : left === right;

const sameRoot = (left: PathParts, right: PathParts): boolean =>
  left.windows === right.windows && left.root === right.root;

/**
 * The path of `targetPath` seen from `fromDir`, using `/` separators so the
 * result works in Markdown on every platform. Returns `null` when the two paths
 * live on different roots, such as separate Windows drives.
 */
export function relativePathBetween(
  fromDir: string,
  targetPath: string,
): string | null {
  const from = pathParts(fromDir);
  const target = pathParts(targetPath);
  if (!sameRoot(from, target)) return null;

  let common = 0;
  while (
    common < from.segments.length &&
    common < target.segments.length &&
    sameSegment(from.segments[common], target.segments[common], from.windows)
  ) {
    common += 1;
  }

  const upward = Array.from(
    { length: from.segments.length - common },
    () => "..",
  );
  return [...upward, ...target.segments.slice(common)].join("/");
}

/** Whether two paths point to the same location. */
export function samePath(left: string, right: string): boolean {
  const first = pathParts(left);
  const second = pathParts(right);
  return (
    sameRoot(first, second) &&
    first.segments.length === second.segments.length &&
    first.segments.every((segment, index) =>
      sameSegment(segment, second.segments[index], first.windows),
    )
  );
}

/** Whether `targetPath` is strictly inside `rootDir`. */
export function isPathInside(rootDir: string, targetPath: string): boolean {
  const root = pathParts(rootDir);
  const target = pathParts(targetPath);
  if (!sameRoot(root, target)) return false;
  if (target.segments.length <= root.segments.length) return false;
  return root.segments.every((segment, index) =>
    sameSegment(segment, target.segments[index], root.windows),
  );
}

/**
 * Whether a dropped image needs copying into the note's media folder.
 *
 * A file already in the workspace is reachable by a relative reference and does
 * not need duplicating. Images outside it, or a note opened without a
 * workspace, are imported beside the note under `media/`.
 */
export function shouldImportImage(
  sourcePath: string,
  notePath: string,
  workspaceRoot: string | null,
): boolean {
  if (workspaceRoot !== null && isPathInside(workspaceRoot, sourcePath)) {
    return false;
  }
  const directory = noteDirectory(notePath);
  return !(directory.length > 0 && isPathInside(directory, sourcePath));
}

/**
 * The path a dropped file's reference should carry.
 *
 * A file inside the note's workspace or directory gets a relative path from
 * the note. Anything outside stays absolute rather than spelling a long chain
 * of `..` segments that breaks as soon as the note moves.
 */
export function noteReferencePath(
  notePath: string,
  targetPath: string,
  workspaceRoot: string | null,
): string {
  const directory = noteDirectory(notePath);
  if (directory.length > 0) {
    const reachable =
      isPathInside(directory, targetPath) ||
      (workspaceRoot !== null && isPathInside(workspaceRoot, targetPath));
    if (reachable) {
      const relative = relativePathBetween(directory, targetPath);
      if (relative !== null && relative.length > 0) return relative;
    }
  }
  return normalizePath(targetPath);
}

const MARKDOWN_SAFE_SEGMENT = /^[A-Za-z0-9._~-]+$/;

/**
 * Encodes a destination for a Markdown `(...)` link.
 *
 * Slashes stay slashes, and every segment is percent-encoded, so spaces,
 * parentheses and Windows drive colons cannot end the destination early.
 * Resolvers call `decodeMarkdownPath` before touching the filesystem.
 */
export function encodeMarkdownPath(path: string): string {
  const normalized = path.replace(/\\/g, "/");
  return normalized
    .split("/")
    .map((segment) => {
      if (MARKDOWN_SAFE_SEGMENT.test(segment)) return segment;
      return encodeURIComponent(segment)
        .replace(/\(/g, "%28")
        .replace(/\)/g, "%29");
    })
    .join("/");
}

/**
 * Reverses `encodeMarkdownPath` segment by segment.
 *
 * A destination with a stray `%` is returned as written rather than throwing
 * inside a resolver, since a filename can legitimately contain one.
 */
export function decodeMarkdownPath(path: string): string {
  return path
    .split("/")
    .map((segment) => {
      try {
        return decodeURIComponent(segment);
      } catch {
        return segment;
      }
    })
    .join("/");
}

const isWikiEmbedUnsafe = (path: string): boolean =>
  ["|", "[", "]", "\r", "\n"].some((character) => path.includes(character));

/**
 * Builds the image embed syntax for a dropped image.
 *
 * Wiki embeds carry spaces and most punctuation without escaping and are what
 * the app's notes already use. A name the wiki parser cannot hold falls back
 * to a Markdown image link with an encoded destination instead of being left
 * as a dead plain path.
 */
export function formatImageEmbed(destination: string): string {
  const path = destination.replace(/\\/g, "/");
  if (!isWikiEmbedUnsafe(path)) return `![[${path}]]`;
  const name = path.split("/").pop() ?? "";
  const label = [...name]
    .filter((character) => !["|", "[", "]", "\r", "\n"].includes(character))
    .join("");
  return `![${label}](${encodeMarkdownPath(path)})`;
}

const escapeLinkLabel = (label: string): string =>
  label.replace(/[\\[\]]/g, "\\$&");

/** Builds a Markdown reference link for a dropped non-image file. */
export function formatFileReference(
  label: string,
  destination: string,
): string {
  return `[${escapeLinkLabel(label)}](${encodeMarkdownPath(destination)})`;
}
