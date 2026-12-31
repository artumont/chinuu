import type { EditorView } from "@codemirror/view";
import { getCM } from "@replit/codemirror-vim";
import type { EditorOptions } from "./options.ts";
import { readVimPendingState } from "./vimPending.ts";

export interface VimPendingBridge {
  detach: () => void;
  refresh: () => void;
}

/**
 * Report Vim's pending key buffer and matching next-key hints to the host.
 *
 * Vim handles keys in a CodeMirror keymap inside the editor DOM, so the
 * listener schedules a microtask after keydown dispatch and then reads Vim's
 * input state. This keeps the overlay observational: it never consumes keys.
 */
export function attachVimPendingBridge(
  view: EditorView,
  callback: EditorOptions["vimPendingCallback"],
): VimPendingBridge {
  let disposed = false;
  let hadPending = false;

  const emit = (): void => {
    if (disposed) return;
    const pending = readVimPendingState(view);
    if (pending === null) {
      if (!hadPending) return;
      hadPending = false;
      callback?.(null);
      return;
    }
    hadPending = true;
    callback?.(pending);
  };

  const schedule = (): void => {
    queueMicrotask(emit);
  };

  const clear = (): void => {
    if (disposed) return;
    if (!hadPending) return;
    hadPending = false;
    callback?.(null);
  };

  view.dom.addEventListener("keydown", schedule, true);
  view.dom.addEventListener("pointerdown", clear, true);
  view.dom.addEventListener("focusout", clear);

  const cm = getCM(view);
  cm?.on("vim-mode-change", schedule);
  cm?.on("vim-command-done", schedule);

  return {
    detach: () => {
      if (disposed) return;
      disposed = true;
      view.dom.removeEventListener("keydown", schedule, true);
      view.dom.removeEventListener("pointerdown", clear, true);
      view.dom.removeEventListener("focusout", clear);
      cm?.off("vim-mode-change", schedule);
      cm?.off("vim-command-done", schedule);
    },
    refresh: () => {
      emit();
    },
  };
}
