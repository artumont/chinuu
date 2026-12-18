import type { EditorView } from "@codemirror/view";
import { getCM } from "@replit/codemirror-vim";
import { vimStateOf } from "../core/vim.ts";
import type { EditorOptions } from "./options.ts";

/**
 * Vim's status-bar hook.
 *
 * The event is emitted on the CM5 compatibility object, not through CM6 state,
 * so there is nothing to read from a facet. `getCM` returns null when the vim
 * extension is not installed, hence the optional subscription.
 *
 * The payload is `{ mode, subMode }`, which is not vim's internal state, so it
 * gets its own type rather than borrowing `vimState` for something it does not
 * describe. `mode` is always present in the emissions this library makes.
 *
 * Returns the detach function for `destroy`.
 */
export const attachVimBridge = (
  view: EditorView,
  callback: EditorOptions["vimModeCallback"],
): (() => void) => {
  const onVimModeChange = (event: { mode: string }): void => {
    callback?.(event.mode);
  };
  const cm = getCM(view);
  cm?.on("vim-mode-change", onVimModeChange);

  // Vim emits its opening mode while the editor is still being constructed, before
  // this subscription exists, so without this a status bar would sit empty until the
  // first mode change.
  //
  // Measured: `state.vim.mode` is undefined even once construction has finished, so it
  // cannot be read back. `insertMode` is populated, so the answer is derived from that.
  // Only normal and insert are reachable here, since visual and replace both need a
  // keystroke, so they always arrive through the event instead.
  const vimAtStart = vimStateOf(view);
  if (vimAtStart) {
    const mode =
      vimAtStart.mode ?? (vimAtStart.insertMode ? "insert" : "normal");
    onVimModeChange({ mode });
  }

  return () => {
    cm?.off("vim-mode-change", onVimModeChange);
  };
};
