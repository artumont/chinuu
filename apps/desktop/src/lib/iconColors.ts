import type { ChinuuTheme } from "@chinuu/editor";

/**
 * File-icon colour categories, following mini.icons.
 *
 * A file type maps to a category, and the active theme paints every category
 * through these CSS variables. Switching theme swaps the variables and every
 * icon recolours without touching the DOM or reloading.
 */
export type IconColorName =
  | "azure"
  | "blue"
  | "cyan"
  | "green"
  | "grey"
  | "orange"
  | "purple"
  | "red"
  | "yellow"
  | "default";

export type IconPalette = Record<IconColorName, string>;

export const ICON_COLOR_NAMES = [
  "azure",
  "blue",
  "cyan",
  "green",
  "grey",
  "orange",
  "purple",
  "red",
  "yellow",
  "default",
] as const satisfies readonly IconColorName[];

/**
 * Tokyo Night storm palette (`folke/tokyonight.nvim` `colors/storm.lua`).
 * The dark Tokyo Night variants use it; Tokyo Night Light is a light theme
 * and uses the light palette, matching the decision in `docs/decisions/ui.md`.
 */
const tokyoNightIcons: IconPalette = {
  azure: "#2ac3de",
  blue: "#7aa2f7",
  cyan: "#7dcfff",
  green: "#9ece6a",
  grey: "#a9b1d6", // storm fg_dark
  orange: "#ff9e64",
  purple: "#bb9af7",
  red: "#f7768e",
  yellow: "#e0af68",
  default: "#c0caf5", // storm foreground
};

/**
 * Chinuu Dark is a One Dark-style palette. Most categories come straight from
 * its code tokens; cyan is the matching One Dark hue where no token exists.
 */
const chinuuDarkIcons: IconPalette = {
  azure: "#61afef", // codeFunction
  blue: "#58a6ff", // link
  cyan: "#56b6c2", // One Dark cyan, no cyan token in the theme
  green: "#98c379", // codeString
  grey: "#8b949e", // headingMuted
  orange: "#d19a66", // codeNumber
  purple: "#c678dd", // codeKeyword
  red: "#f7768e", // --danger, dark theme
  yellow: "#e5c07b", // codeType
  default: "#e1e2e8", // foreground
};

/**
 * Chinuu Light is a GitHub Light-style palette. Categories use its code tokens
 * and accent hues; cyan, azure and yellow use analogous GitHub Light hues where
 * the theme has no matching token.
 */
const chinuuLightIcons: IconPalette = {
  azure: "#0550ae",
  blue: "#0969da", // link
  cyan: "#1b7c83",
  green: "#008855", // codeType
  grey: "#57606a", // headingMuted
  orange: "#994400", // codeComment, the only warm orange token
  purple: "#770088", // codeKeyword
  red: "#cf222e", // --danger, light theme
  yellow: "#9a6700",
  default: "#1f2328", // foreground
};

export function iconPaletteFor(theme: ChinuuTheme): IconPalette {
  if (theme.dark && theme.name.startsWith("Tokyo Night")) {
    return tokyoNightIcons;
  }
  return theme.dark ? chinuuDarkIcons : chinuuLightIcons;
}
