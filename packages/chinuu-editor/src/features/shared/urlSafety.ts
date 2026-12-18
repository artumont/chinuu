import { hasControlChars, schemeOf } from "./media.ts";

/** Schemes the browser opens on its own, so a press never needs the host. */
const WEB_SCHEMES = new Set(["http:", "https:", "mailto:", "tel:"]);

/**
 * Schemes a webview can already fetch by itself, so they never need the asset
 * protocol. `asset:` is included because a host may resolve some paths itself
 * and leave the result in the document.
 */
const WEBVIEW_SCHEMES = new Set([
  "http:",
  "https:",
  "data:",
  "blob:",
  "asset:",
]);

/** Schemes an `src` may carry. A path with no scheme is relative, and allowed. */
const SAFE_SRC_SCHEMES = new Set(["http:", "https:", "asset:", "blob:"]);

/**
 * Schemes a *host-resolved* `href` may carry.
 *
 * Unlike a destination written in a note, this URL came from the app's own code,
 * so a relative one is fine and an app's own scheme is expected. The check still
 * exists because the resolver's *input* is document text: a note containing
 * `[[javascript:...]]` or `[x](javascript:...)` must not be able to steer a
 * trusted resolver into handing back a live script URL.
 */
const RESOLVED_SCHEMES = new Set([
  "http:",
  "https:",
  "mailto:",
  "chinuu:",
  "asset:",
  "file:",
]);

/** Whether a destination is one the browser can navigate to for real. */
export const isWebDestination = (url: string): boolean => {
  if (hasControlChars(url)) return false;
  const scheme = schemeOf(url);
  return scheme !== null && WEB_SCHEMES.has(scheme);
};

/** A file in the vault: a relative destination, or an explicit `file:` URL. */
export const isFileDestination = (url: string): boolean => {
  if (hasControlChars(url)) return false;
  const scheme = schemeOf(url);
  return scheme === null || scheme === "file:";
};

/** Whether a scheme is one a webview can fetch without host help. */
export const isWebviewScheme = (scheme: string): boolean =>
  WEBVIEW_SCHEMES.has(scheme);

/**
 * Whether a destination may become an `src`.
 *
 * The destination is document text, so a note can contain anything at all.
 * `data:` is admitted only for images: an SVG loaded through `<img>` cannot run
 * script, but keeping the media type narrow costs nothing.
 */
export const isSafeSrc = (src: string): boolean => {
  const trimmed = src.trim();
  if (trimmed.length === 0) return false;
  if (hasControlChars(trimmed)) return false;

  const scheme = schemeOf(trimmed);
  if (!scheme) return true;
  if (scheme === "data:") return /^data:image\//i.test(trimmed);
  return SAFE_SRC_SCHEMES.has(scheme);
};

export const isSafeResolvedHref = (href: string): boolean => {
  const trimmed = href.trim();
  if (trimmed.length === 0) return false;
  if (hasControlChars(trimmed)) return false;

  const scheme = schemeOf(trimmed);
  return scheme === null || RESOLVED_SCHEMES.has(scheme);
};
