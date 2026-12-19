/**
 * Resolving markdown image destinations against the open note.
 *
 * A note's image paths are relative to the note, not to the webview. This
 * module produces the absolute filesystem path that `tauriImageResolver`
 * converts into an `asset:` URL. The join is synchronous because a decoration
 * widget builds its `<img>` during a render pass.
 */

const WINDOWS_DRIVE = /^[A-Za-z]:[\\/]/;
const MEDIA_FOLDER = "media";

/** Whether a destination written in a note is already an absolute path. */
function isAbsolutePath(destination: string): boolean {
  return (
    destination.startsWith("/") ||
    destination.startsWith("\\\\") ||
    WINDOWS_DRIVE.test(destination)
  );
}

/** The directory holding `notePath`, keeping the path's own separator. */
export function noteDirectory(notePath: string): string {
  const trimmed = notePath.replace(/[\\/]+$/, "");
  const index = Math.max(trimmed.lastIndexOf("/"), trimmed.lastIndexOf("\\"));
  if (index < 0) return "";
  if (index === 0) return trimmed.slice(0, 1);
  // `C:\note.md` must become `C:\`, not `C:`.
  if (index === 2 && /^[A-Za-z]:/.test(trimmed)) return trimmed.slice(0, 3);
  return trimmed.slice(0, index);
}

/**
 * Collapses `.` and `..` segments so the asset protocol receives a clean path.
 *
 * Tauri rejects any URL path containing `..` outright, so `../img.png` has to
 * be resolved here rather than left for the operating system to interpret.
 */
export function normalizePath(path: string): string {
  const separator = path.includes("\\") && !path.includes("/") ? "\\" : "/";
  let prefix = "";
  let rest = path;
  if (/^[A-Za-z]:[\\/]/.test(path)) {
    prefix = `${path.slice(0, 2)}${separator}`;
    rest = path.slice(3);
  } else if (path.startsWith("\\\\")) {
    prefix = "\\\\";
    rest = path.slice(2);
  } else if (path.startsWith("/")) {
    prefix = "/";
    rest = path.slice(1);
  }

  const segments: string[] = [];
  for (const segment of rest.split(/[\\/]+/)) {
    if (segment === "" || segment === ".") continue;
    if (segment === "..") {
      if (segments.length > 0 && segments[segments.length - 1] !== "..") {
        segments.pop();
      } else if (prefix === "") {
        segments.push("..");
      }
      continue;
    }
    segments.push(segment);
  }

  const body = segments.join(separator);
  if (prefix === "" || prefix === "/" || prefix === "\\") {
    return `${prefix}${body}`;
  }
  return body.length > 0 ? `${prefix}${body}` : prefix;
}

export interface NoteImagePathOptions {
  /** Whether an absolute path exists, used to prefer the media folder fallback. */
  readonly exists?: (path: string) => boolean;
}

const joinPath = (
  base: string,
  relative: string,
  separator: string,
): string => {
  const joined = base.endsWith(separator)
    ? `${base}${relative}`
    : `${base}${separator}${relative}`;
  return normalizePath(joined);
};

/**
 * Maps a destination as written in the note onto an absolute path, or `null`
 * when there is no open note to anchor a relative destination to.
 *
 * A destination is looked for beside the note first, then in the note's
 * `media` folder. The fallback needs `exists` to tell the two apart; without
 * it the note-relative path is returned unchanged.
 */
export function resolveNoteImagePath(
  notePath: string | null,
  src: string,
  options: NoteImagePathOptions = {},
): string | null {
  const destination = src.trim();
  if (destination.length === 0) return null;
  if (isAbsolutePath(destination)) return normalizePath(destination);
  if (notePath === null) return null;

  const directory = noteDirectory(notePath);
  if (directory.length === 0) return null;
  const separator =
    directory.includes("\\") && !directory.includes("/") ? "\\" : "/";
  const relative = destination.replace(/[\\/]+/g, separator);
  const direct = joinPath(directory, relative, separator);
  const exists = options.exists;
  if (!exists || exists(direct)) return direct;

  const mediaRelative = `${MEDIA_FOLDER}${separator}${relative}`;
  const media = joinPath(directory, mediaRelative, separator);
  return exists(media) ? media : direct;
}
