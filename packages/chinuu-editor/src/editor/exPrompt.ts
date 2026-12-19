import { ViewPlugin, type EditorView } from "@codemirror/view";
import { vimStateOf } from "../core/vim.ts";
import type { EditorOptions } from "./options.ts";

/**
 * Replaces vim's built-in `:` ex prompt with a host callback.
 *
 * `@replit/codemirror-vim` hardcodes `{ keys: ':', type: 'ex' }` in its default
 * normal-mode keymap, so there is no option to turn the prompt off. Its keymap
 * is also `Prec.highest`, the same reason `insertArrowKeys` listens in the
 * capture phase on the editor root: that catches the event before CM6 can hand
 * it to vim. Insert mode still types a literal colon; visual mode is swallowed
 * so the old prompt can never appear. When the host supplies `onExPrompt`, a
 * normal-mode `:` invokes it; without one the key is simply consumed.
 */
export const interceptExPrompt = (
  callback: EditorOptions["onExPrompt"],
): ViewPlugin<{
  destroy(): void;
}> => {
  return ViewPlugin.fromClass(
    class {
      private readonly onKeyDown = (event: KeyboardEvent): void => {
        if (event.key !== ":") return;
        if (event.ctrlKey || event.metaKey || event.altKey) return;

        const vimState = vimStateOf(this.view);
        if (!vimState || vimState.insertMode) return;

        event.preventDefault();
        event.stopImmediatePropagation();
        if (vimState.visualMode) return;
        callback?.();
      };

      constructor(readonly view: EditorView) {
        this.view.dom.addEventListener("keydown", this.onKeyDown, true);
      }

      destroy() {
        this.view.dom.removeEventListener("keydown", this.onKeyDown, true);
      }
    },
  );
};
