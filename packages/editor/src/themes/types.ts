export interface Theme {
  bg: string;
  surface: string;
  border: string;
  borderSubtle: string;
  shadow: string;
  text: string;
  textStrong: string;
  textMuted: string;
  textDim: string;
  icon: string;
  iconStrong: string;
  hover: string;
  activeBg: string;
  activeText: string;
  accent: string;
  accentText: string;
  accentTextSoft: string;
  badge: string;
  selection: string;
  link: string;
  caret: string;
  codeBg: string;
  codeText: string;
  codeBlockBg: string;
  blockquote: string;
  drop: string;
  dropGlow: string;
  topbarBg: string;
  gutter: string;
  gutterHoverBg: string;
  shortcut: string;
  chart1: string;
  chart2: string;
  chart3: string;
  chart4: string;
  chart5: string;
  chart6: string;
}

export function themeToStyle(theme: Partial<Theme>): string {
  return Object.entries(theme)
    .filter(([, value]) => typeof value === "string" && value.length > 0)
    .map(([key, value]) => `--chinuu-${key.replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`)}: ${value};`)
    .join(" ");
}
