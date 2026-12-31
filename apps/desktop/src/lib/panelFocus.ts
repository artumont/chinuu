import { onDestroy, onMount } from "svelte";
import type { WhichKeyOption } from "./keybindingOverlay";

const PANEL_FOCUS_PREFIX_MS = 1000;

export const PANEL_FOCUS_PREFIX = "<C-w>";

/** Keys accepted after Ctrl+W in normal/visual mode and in shell panels. */
export const PANEL_FOCUS_OPTIONS: readonly WhichKeyOption[] = [
  {
    key: "h",
    command: "Focus panel left",
    description: "Focus the panel or editor to the left",
  },
  {
    key: "l",
    command: "Focus panel right",
    description: "Focus the panel or editor to the right",
  },
  {
    key: "w",
    command: "Cycle panel focus",
    description: "Move focus to the next panel or editor",
  },
];

export interface PanelFocusCallbacks {
  /** True while a modal surface owns the keyboard (context menu, palette). */
  isBlocked: () => boolean;
  /** True while vim insert/replace owns Ctrl+W as a text-editing command. */
  isEditorTyping: () => boolean;
  /** Called when the Ctrl+W prefix arms (true) or clears (false). */
  onPrefixChange: (armed: boolean) => void;
  focusLeft: () => void;
  focusRight: () => void;
  focusEditor: () => void;
  cyclePanelFocus: () => void | Promise<void>;
}

export interface PanelFocusController {
  clearPrefix: () => void;
  isArmed: () => boolean;
}

export function isPanelFocusChord(event: KeyboardEvent): boolean {
  return (
    event.ctrlKey &&
    !event.metaKey &&
    !event.altKey &&
    event.key.toLowerCase() === "w"
  );
}

function isTextEntryTarget(
  target: EventTarget | null,
  callbacks: PanelFocusCallbacks,
): boolean {
  if (!(target instanceof HTMLElement)) return false;
  // CodeMirror's content DOM is contenteditable and its hidden input/textarea
  // keeps DOM focus while typing. Normal/visual mode leave Ctrl+W to the panel
  // prefix; insert/replace leave it to vim's delete-word.
  if (target.closest(".cm-content, .cm-textfield") !== null) {
    return callbacks.isEditorTyping();
  }
  if (target.closest("a, input, textarea, select") !== null) return true;
  return target.closest("[contenteditable='true']") !== null;
}

/**
 * Panel focus chord (Ctrl+W then h/l/w) in the capture phase.
 *
 * CodeMirror and vim handle keydown on the editor root, and vim's keymap is
 * `Prec.highest`; a capture listener on `window` runs before both and stops the
 * follow-up key before the editor sees it. The same trick keeps the Svelte
 * bubble handler from being the only place the chord is recognized.
 */
export function installPanelFocus(
  callbacks: PanelFocusCallbacks,
): PanelFocusController {
  let armed = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  function clearPrefix() {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    const wasArmed = armed;
    armed = false;
    if (wasArmed) callbacks.onPrefixChange(false);
  }

  function handleKeydown(event: KeyboardEvent) {
    if (callbacks.isBlocked()) return;

    if (isPanelFocusChord(event)) {
      if (isTextEntryTarget(event.target, callbacks)) return;
      clearPrefix();
      event.preventDefault();
      callbacks.onPrefixChange(true);
      armed = true;
      timer = setTimeout(() => {
        armed = false;
        timer = null;
        callbacks.onPrefixChange(false);
      }, PANEL_FOCUS_PREFIX_MS);
      return;
    }

    if (!armed) return;

    if (isTextEntryTarget(event.target, callbacks)) {
      clearPrefix();
      return;
    }

    event.preventDefault();
    event.stopImmediatePropagation();
    clearPrefix();
    const { key } = event;
    if (key === "h" || key === "ArrowLeft") {
      callbacks.focusLeft();
    } else if (key === "l" || key === "ArrowRight") {
      callbacks.focusRight();
    } else if (key === "w") {
      void callbacks.cyclePanelFocus();
    }
  }

  onMount(() => {
    window.addEventListener("keydown", handleKeydown, { capture: true });
    window.addEventListener("blur", clearPrefix);
    window.addEventListener("pointerdown", clearPrefix, { capture: true });
  });

  onDestroy(() => {
    clearPrefix();
    window.removeEventListener("keydown", handleKeydown, { capture: true });
    window.removeEventListener("blur", clearPrefix);
    window.removeEventListener("pointerdown", clearPrefix, { capture: true });
  });

  return {
    clearPrefix,
    isArmed: () => armed,
  };
}
