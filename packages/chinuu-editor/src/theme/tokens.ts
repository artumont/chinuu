/**
 * A theme is a flat bag of semantic tokens.
 *
 * Tokens are published as CSS custom properties (`--chinuu-*`) on the editor
 * root rather than being interpolated into the CM6 spec. That is the whole
 * trick: `documentTheme` and `syntaxHighlightingStyle` are *constants* that
 * read `var(--chinuu-*)`, so switching theme swaps one small
 * variable block instead of rebuilding the highlight style and every generated
 * class name.
 *
 * It also means a theme can ship as plain CSS redeclare these variables on
 * `.cm-editor` and nothing in TypeScript has to change.
 */
export interface ThemeTokens {
  /** Body font stack for prose. */
  readonly fontBody: string;
  /** Font stack for code, tables and inline code. */
  readonly fontMono: string;
  readonly background: string;
  readonly foreground: string;
  readonly caret: string;
  /** Colour of a text selection while the editor has focus. */
  readonly selection: string;
  /** Background of the line holding the caret. */
  readonly activeLine: string;
  /** Revealed syntax marks (`**`, `#`, backticks). Muted on purpose. */
  readonly mark: string;
  /** Colour for level-1 headings. */
  readonly heading1: string;
  /** Colour for level-2 headings. */
  readonly heading2: string;
  /** Colour for level-3 headings. */
  readonly heading3: string;
  /** Shared colour for h4–h6, the levels that read as labels rather than titles. */
  readonly headingMuted: string;
  readonly link: string;
  readonly strikethrough: string;
  readonly quoteText: string;
  readonly quoteBorder: string;
  /** Colour of an incomplete task's checkbox. */
  readonly taskTodo: string;
  /** Colour of a completed task's text and checkbox. */
  readonly taskDone: string;
  readonly codeBackground: string;
  readonly codeForeground: string;
  readonly inlineCodeForeground: string;
  readonly inlineCodeBackground: string;
  readonly inlineCodeBorder: string;
  readonly tableBackground: string;
  readonly tableForeground: string;
  /** The rule drawn in place of `---`. */
  readonly rule: string;
  /**
   * Code-block syntax colours.
   *
   * These exist because fenced code is parsed by the nested language, so the
   * tags below the markdown tree need colours of their own otherwise the
   * highlighting is invisible and all code reads as one flat colour.
   */
  readonly codeKeyword: string;
  readonly codeString: string;
  readonly codeNumber: string;
  readonly codeComment: string;
  readonly codeFunction: string;
  readonly codeType: string;
  /**
   * Context menu surface. The menu is appended to the editor root, so it
   * inherits these variables along with the rest of the theme.
   */
  readonly menuBackground: string;
  readonly menuBorder: string;
  /** Menu item hover fill. */
  readonly menuHighlight: string;
}

/**
 * Curated Mermaid palette carried by a theme.
 *
 * `base` names the Mermaid built-in theme the variables are layered over, and
 * `variables` are the hand-tuned `themeVariables` for that theme.
 */
export interface MermaidPalette {
  readonly base: "base" | "dark" | "default";
  readonly variables: Readonly<Record<string, string>>;
}

export interface ChinuuTheme extends ThemeTokens {
  readonly name: string;
  /** Drives `EditorView.darkTheme`, which CM6's own built-in colours key off. */
  readonly dark: boolean;
  /**
   * Curated Mermaid diagram palette.
   *
   * Optional so host-defined themes keep compiling; diagrams fall back to
   * Mermaid's built-in dark/default theme when it is omitted.
   */
  readonly mermaid?: MermaidPalette;
}

/**
 * Every token, listed once.
 *
 * `satisfies` makes this fail to compile if a token is added to `ThemeTokens`
 * and forgotten here, so the interface and the generated CSS variables cannot
 * drift apart.
 */
export const TOKEN_NAMES = [
  "fontBody",
  "fontMono",
  "background",
  "foreground",
  "caret",
  "selection",
  "activeLine",
  "mark",
  "heading1",
  "heading2",
  "heading3",
  "headingMuted",
  "link",
  "strikethrough",
  "quoteText",
  "quoteBorder",
  "taskTodo",
  "taskDone",
  "codeBackground",
  "codeForeground",
  "inlineCodeForeground",
  "inlineCodeBackground",
  "inlineCodeBorder",
  "tableBackground",
  "tableForeground",
  "rule",
  "codeKeyword",
  "codeString",
  "codeNumber",
  "codeComment",
  "codeFunction",
  "codeType",
  "menuBackground",
  "menuBorder",
  "menuHighlight",
] as const satisfies readonly (keyof ThemeTokens)[];

export const FONT_SANS =
  "ui-sans-serif, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, system-ui, sans-serif";

export const FONT_MONO =
  "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace";

/** Font stacks shared by the built-in themes; a theme may override either. */
export const defaultFonts = {
  fontBody: FONT_SANS,
  fontMono: FONT_MONO,
} as const;

const kebab = (name: string) =>
  name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/** `fontMono` → `--chinuu-font-mono`. */
export const variableName = (token: keyof ThemeTokens): string =>
  `--chinuu-${kebab(token)}`;

export const v = (token: keyof ThemeTokens): string =>
  `var(${variableName(token)})`;
