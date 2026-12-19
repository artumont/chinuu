import type { ChinuuTheme, MermaidPalette } from "../../theme/tokens.ts";

/**
 * Mermaid theme name and `themeVariables` for a Chinuu theme.
 *
 * Builtin themes carry a curated palette in their `mermaid` key, authored next
 * to their editor tokens. With Mermaid's `base` theme the curated values drive
 * the diagram surfaces: `primaryColor` is a quiet tint of the raised background
 * rather than the raw accent, `primaryTextColor` is the theme text token, and
 * `secondaryColor`/`tertiaryColor` stay in the muted surface range so clusters
 * and nodes read calmly.
 *
 * Host-defined themes may omit the palette. Those fall back to Mermaid's own
 * `dark` or `default` base and override only the colours that must match the
 * document, instead of deriving a saturated fill from the link colour.
 */
export const mermaidConfigFor = (theme: ChinuuTheme) => {
  const palette: MermaidPalette = theme.mermaid ?? {
    base: theme.dark ? "dark" : "default",
    variables: {
      background: theme.background,
      textColor: theme.foreground,
      lineColor: theme.headingMuted,
    },
  };

  return {
    theme: palette.base,
    themeVariables: {
      darkMode: theme.dark,
      ...palette.variables,
    } satisfies Record<string, string | boolean>,
  };
};
