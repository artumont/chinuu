import { Facet } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { chinuuLight } from "./builtin/chinuuLight.ts";
import type { ChinuuTheme } from "./tokens.ts";

/**
 * The theme active for this state, published alongside the CSS variables.
 *
 * Document styling reads `--chinuu-*` variables, but widgets that draw their own
 * markup or SVG cannot inherit those. Reading the same theme from state keeps
 * the theme compartment swap atomic: variables and theme identity change in one
 * transaction.
 */
export const editorTheme = Facet.define<ChinuuTheme, ChinuuTheme>({
  combine: (values) => values[values.length - 1] ?? chinuuLight,
});

/** The active theme for a view's state; falls back to Chinuu Light outside one. */
export const themeOf = (view: EditorView): ChinuuTheme =>
  view.state.facet(editorTheme);
