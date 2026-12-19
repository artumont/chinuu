import { Vim } from "@replit/codemirror-vim";
import type { EditorView } from "@codemirror/view";
import type { EditorOptions } from "./options.ts";

type TabNavigationHandlers = {
  next?: () => void;
  previous?: () => void;
};

const handlersByView = new WeakMap<EditorView, TabNavigationHandlers>();
let mappingsRegistered = false;

function viewForAction(cm: unknown): EditorView | undefined {
  return (cm as { cm6?: EditorView }).cm6;
}

function ensureMappings(): void {
  if (mappingsRegistered) return;
  mappingsRegistered = true;

  // Deferred a microtask: setState replaces the vim plugin instance, and the
  // action is still running inside the old plugin's key handler.
  Vim.defineAction("chinuuTabNext", (cm) => {
    const view = viewForAction(cm);
    const next = view ? handlersByView.get(view)?.next : undefined;
    if (next) queueMicrotask(next);
  });
  Vim.defineAction("chinuuTabPrevious", (cm) => {
    const view = viewForAction(cm);
    const previous = view ? handlersByView.get(view)?.previous : undefined;
    if (previous) queueMicrotask(previous);
  });

  // codemirror-vim does not bind gt/gT itself. mapCommand inserts the normal
  // mode commands into vim's default keymap, keeping the g-prefix handling in
  // vim instead of racing a DOM key listener.
  Vim.mapCommand("gt", "action", "chinuuTabNext", {}, { context: "normal" });
  Vim.mapCommand(
    "gT",
    "action",
    "chinuuTabPrevious",
    {},
    { context: "normal" },
  );
}

export function attachTabNavigation(
  view: EditorView,
  handlers: Pick<EditorOptions, "onNextTab" | "onPreviousTab">,
): () => void {
  ensureMappings();
  if (handlers.onNextTab || handlers.onPreviousTab) {
    handlersByView.set(view, {
      next: handlers.onNextTab,
      previous: handlers.onPreviousTab,
    });
  }
  return () => {
    handlersByView.delete(view);
  };
}
