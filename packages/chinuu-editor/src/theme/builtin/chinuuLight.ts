import { defaultFonts, type ChinuuTheme } from "../tokens.ts";

export const chinuuLight: ChinuuTheme = {
  name: "Chinuu Light",
  dark: false,
  ...defaultFonts,
  background: "#ffffff",
  foreground: "#1f2328",
  caret: "#7c5cff",
  selection: "#d7d4f0",
  activeLine: "rgba(124, 92, 255, 0.055)",
  mark: "#9198a1",
  heading1: "#6a4ce0", // darker caret violet for light surface contrast
  heading2: "#0969da", // link blue
  heading3: "#008855", // codeType green
  headingMuted: "#57606a",
  link: "#0969da",
  strikethrough: "#57606a",
  quoteText: "#57606a",
  quoteBorder: "#d0d7de",
  taskTodo: "#0969da", // link blue
  taskDone: "#1a7f37",
  codeBackground: "#f6f8fa",
  codeForeground: "#1f2328",
  inlineCodeForeground: "#0e7490",
  inlineCodeBackground: "#f6f8fa",
  inlineCodeBorder: "#e4e8ee",
  tableBackground: "#fafbfc",
  tableForeground: "#444c56",
  rule: "#b9c0c8",
  codeKeyword: "#770088", // #708
  codeString: "#aa1111", // #a11
  codeNumber: "#221199", // #219
  codeComment: "#994400", // #940
  codeFunction: "#0000ff", // #00f
  codeType: "#008855", // #085
  menuBackground: "#ffffff",
  menuBorder: "#d0d7de", // quoteBorder
  menuHighlight: "rgba(124, 92, 255, 0.10)",
  mermaid: {
    base: "base",
    variables: {
      background: "#ffffff",
      // 10% of the link blue over the raised code surface, not the raw accent.
      primaryColor: "#deeaf7",
      primaryTextColor: "#1f2328",
      primaryBorderColor: "#4c77a9", // desaturated link hue at 48% lightness
      lineColor: "#57606a", // headingMuted
      secondaryColor: "#f2f2f3", // muted foreground at 8% over background
      tertiaryColor: "#ebeced", // muted foreground at 12% over background
      noteBkgColor: "#fafbfc", // tableBackground
      noteTextColor: "#444c56", // tableForeground
      noteBorderColor: "#d0d7de", // menuBorder
    },
  },
};
