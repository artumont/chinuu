import type { EditorView } from "@codemirror/view";
import { CLASS } from "../classes.ts";
import type { ViewMode } from "./viewMode.ts";

/**
 * Toggles the reading-mode class on an editor root.
 *
 * Called explicitly by the editor rather than from a `ViewPlugin`, because a
 * plugin's constructor runs during `new EditorView(...)` and the class was
 * silently never applied from there. The theme needs it to drop the caret and the
 * active-line band, which are editing affordances a reading view should not show.
 */
export const applyModeClass = (view: EditorView, mode: ViewMode): void => {
  view.dom.classList.toggle(CLASS.readingMode, mode === "reading");
};
