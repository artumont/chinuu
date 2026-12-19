import type { EditorView } from "@codemirror/view";
import { getCM } from "@replit/codemirror-vim";

export interface VimState {
  readonly mode?: string;
  readonly insertMode?: boolean;
  readonly visualMode?: boolean;
}

/**
 * Vim's own state object, or `undefined` when vim is not installed.
 *
 * `@replit/codemirror-vim` keeps this on its CM5 compatibility object rather than
 * in CM6 state, so every consumer reads it through this shape and supplies its
 * own fallback.
 */
export const vimStateOf = (view: EditorView): VimState | undefined =>
  getCM(view)?.state?.vim as VimState | undefined;
