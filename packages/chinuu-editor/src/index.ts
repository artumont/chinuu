/**
 * Public surface of `@chinuu/editor`.
 *
 * Internal modules are importable directly if you need them, but everything
 * needed to embed the editor, theme it, or author a feature is re-exported here.
 */

export { initEditor } from "./editor/initEditor.ts";
export type { EditorHandle } from "./editor/initEditor.ts";
export type { ClipboardAdapter, EditorOptions } from "./editor/options.ts";
export type {
  EditorPendingKeys,
  PendingKeyOption,
  VimPendingMode,
} from "./editor/vimPending.ts";

export { builtinFeatures, defaultFeatures } from "./features/index.ts";
export {
  imageOpener,
  imageResolver,
  type ImageOpener,
  type ImageResolver,
} from "./features/images.ts";
export {
  tauriImageResolver,
  type TauriImageResolverOptions,
} from "./features/tauriImages.ts";
export {
  fileLinkOpener,
  fileLinkResolver,
  webLinkOpener,
  type FileLinkOpener,
  type FileLinkResolver,
  type WebLinkOpener,
} from "./features/links.ts";
export {
  wikiLinkOpener,
  wikiLinkResolver,
  type WikiLinkOpener,
  type WikiLinkResolver,
} from "./features/wikiLinks.ts";
export type { EditorFeature } from "./features/types.ts";
export type { FrontmatterFieldSuggestion } from "./features/frontmatterCompletion.ts";
export {
  findFrontmatter,
  parseFrontmatter,
  type FrontmatterBlock,
  type FrontmatterEntry,
  type FrontmatterValue,
} from "./core/frontmatter.ts";

// Feature authors need these: a rule plus the decoration helpers to build one.
export { hidden, lineClass, markClass } from "./livePreview/decorations.ts";
export type { DecorationRule, RuleContext } from "./livePreview/types.ts";
export { CLASS, HEADING_CLASSES } from "./core/classes.ts";

// Menu pieces, for adding your own items alongside the built-in format ones.
export { contextMenu } from "./menu/contextMenu.ts";
export type { MenuContext, MenuItem, MenuSection } from "./menu/types.ts";
export {
  applyLinePrefix,
  insertHorizontalRule,
  insertLink,
  insertTable,
  splitLine,
  targetOf,
  toggleComment,
  toggleFence,
  toggleWrap,
} from "./features/format/commands.ts";

export {
  builtinThemes,
  chinuuLight,
  chinuuDark,
  tokyoNight,
  tokyoNightLight,
  tokyoNightStorm,
  tokyoNightVariants,
  themeVariables,
  TOKEN_NAMES,
  type ChinuuTheme,
  type MermaidPalette,
  type ThemeTokens,
} from "./theme/index.ts";
