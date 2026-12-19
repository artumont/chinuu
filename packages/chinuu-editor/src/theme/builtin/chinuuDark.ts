import { defaultFonts, type ChinuuTheme } from "../tokens.ts";

export const chinuuDark: ChinuuTheme = {
  name: "Chinuu Dark",
  dark: true,
  ...defaultFonts,
  background: "#14141a",
  foreground: "#e1e2e8",
  caret: "#7c5cff",
  selection: "rgba(124, 92, 255, 0.3)",
  activeLine: "rgba(124, 92, 255, 0.055)",
  mark: "#6e7681",
  heading1: "#c678dd", // codeKeyword purple family
  heading2: "#61afef", // codeFunction blue family
  heading3: "#e5c07b", // codeType gold family
  headingMuted: "#8b949e",
  link: "#58a6ff",
  strikethrough: "#8b949e",
  quoteText: "#8b949e",
  quoteBorder: "#30363d",
  taskTodo: "#58a6ff", // link blue
  taskDone: "#98c379", // codeString green
  codeBackground: "#1f1f28",
  codeForeground: "#ebebf2",
  inlineCodeForeground: "#56d4dd",
  inlineCodeBackground: "#1f1f28",
  inlineCodeBorder: "#30363d",
  tableBackground: "#16161d",
  tableForeground: "#c9d1d9",
  rule: "#30363d",
  codeKeyword: "#c678dd",
  codeString: "#98c379",
  codeNumber: "#d19a66",
  codeComment: "#5c6370",
  codeFunction: "#61afef",
  codeType: "#e5c07b",
  menuBackground: "#1f1f28",
  menuBorder: "#30363d",
  menuHighlight: "rgba(124, 92, 255, 0.15)",
  mermaid: {
    base: "base",
    variables: {
      background: "#14141a",
      // 10% of the link blue over the raised code surface, not the raw accent.
      primaryColor: "#252d3e",
      primaryTextColor: "#e1e2e8",
      primaryBorderColor: "#6189b8", // desaturated link hue at 55% lightness
      lineColor: "#8b949e", // headingMuted
      secondaryColor: "#1e1e25", // muted foreground at 8% over background
      tertiaryColor: "#22232a", // muted foreground at 12% over background
      noteBkgColor: "#16161d", // tableBackground
      noteTextColor: "#c9d1d9", // tableForeground
      noteBorderColor: "#30363d", // menuBorder
    },
  },
};
