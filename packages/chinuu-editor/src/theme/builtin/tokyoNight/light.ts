import { defaultFonts, type ChinuuTheme } from "../../tokens.ts";

/**
 * Tokyo Night **Light**.
 *
 * Upstream divergence worth knowing about: `folke/tokyonight.nvim` has no
 * concrete light palette. `colors/day.lua` is a *function* that deepcopies the
 * active dark style and calls `Util.invert()`, so there are no fixed hex values
 * to copy. The concrete values therefore come from
 * `enkia/tokyo-night-vscode-theme` "Tokyo Night Light".
 *
 * Two deliberate departures from that file:
 *
 * 1. `dark: false`. The upstream JSON declares `"type": "dark"`, which looks
 *    like a mistake in a light theme. CM6 needs the real value here or it selects
 *    its dark built-in colours for selections.
 * 2. `link` is `#2959aa`, not `editorLink.activeForeground` (`#1f2335`). That
 *    key is near-identical to the body text colour, so links would be
 *    indistinguishable from prose. `#2959aa` is the theme's blue accent
 *    `charts.blue`, `button.background`, `progressBar.background`,
 *    `gitDecoration.stageModifiedResourceForeground`.
 *
 * Palette: MIT, (c) Enkia.
 */
export const tokyoNightLight: ChinuuTheme = {
  name: "Tokyo Night Light",
  dark: false,
  ...defaultFonts,
  background: "#e6e7ed", // editor.background
  foreground: "#343b59", // editor.foreground
  caret: "#363c4d", // editorCursor.foreground
  selection: "#acb0bf40", // editor.selectionBackground
  activeLine: "#dcdee3", // editor.lineHighlightBackground
  mark: "#888b94", // `comment` token colour
  // Same heading roles as Storm adapted to the light surface: blue, purple,
  // cyan-teal. h4–h6 are darkened from panelTitle.inactiveForeground so the
  // label-weight levels hold contrast on `background`.
  heading1: "#2959aa", // charts.blue
  heading2: "#7b43ba", // storage.modifier purple
  heading3: "#006c86", // support.function cyan-teal
  headingMuted: "#5f6273",
  link: "#2959aa", // charts.blue / button.background see note above
  strikethrough: "#707280", // panelTitle.inactiveForeground
  quoteText: "#707280",
  quoteBorder: "#c1c2c7", // panel.border
  taskTodo: "#2959aa", // charts.blue
  taskDone: "#33635c", // charts.green
  codeBackground: "#d6d8df", // editorWidget.background
  codeForeground: "#343b59", // editor.foreground
  inlineCodeForeground: "#005a70", // darker charts.cyan for the chip surface
  inlineCodeBackground: "#d6d8df",
  inlineCodeBorder: "#c1c2c7",
  tableBackground: "#d6d8df",
  tableForeground: "#363c4d", // editorWidget.foreground
  rule: "#c1c2c7", // panel.border
  // Code syntax. Keyword, number, comment and function are the colours this theme
  // assigns to `storage.modifier`, `constant.numeric`, `comment` and
  // `support.function`. String and type are my assignments from its verified
  // accents (`charts.green`, `charts.blue`), because the per-scope colours for
  // those two were not among the parts of the file I read.
  codeKeyword: "#7b43ba", // storage.modifier
  codeString: "#33635c", // charts.green
  codeNumber: "#965027", // constant.numeric
  codeComment: "#888b94", // comment
  codeFunction: "#006c86", // support.function
  codeType: "#2959aa", // charts.blue
  menuBackground: "#d6d8df", // editorWidget.background
  menuBorder: "#c1c2c7", // panel.border
  menuHighlight: "#c1c2c7", // panel.border
  mermaid: {
    base: "base",
    variables: {
      background: "#e6e7ed",
      // 10% of the storm blue over the raised surface, not the raw accent.
      primaryColor: "#c5cbda",
      primaryTextColor: "#343b59",
      primaryBorderColor: "#4c6fa9", // desaturated storm blue at 48% lightness
      lineColor: "#5f6273", // headingMuted
      secondaryColor: "#dbdce3", // muted foreground at 8% over background
      tertiaryColor: "#d6d7de", // muted foreground at 12% over background
      noteBkgColor: "#d6d8df", // tableBackground
      noteTextColor: "#363c4d", // tableForeground
      noteBorderColor: "#c1c2c7", // menuBorder
    },
  },
};
