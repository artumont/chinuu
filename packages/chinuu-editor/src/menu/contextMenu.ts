import type { Extension } from "@codemirror/state";
import { EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";
import { MenuController } from "./menuController.ts";
import type { MenuSection } from "./types.ts";

/**
 * A right-click menu built from the feature set's sections.
 *
 * Suppresses the browser's native `contextmenu` inside the editor and opens
 * the feature menu only when there is something to show.
 */
export const contextMenu = (sections: readonly MenuSection[]): Extension => {
  // Keyed by view: the extension object is shared between editors, the elements
  // and their listeners must not be.
  const controllers = new WeakMap<EditorView, MenuController>();

  return [
    ViewPlugin.fromClass(
      class {
        // CM6 constructs the plugin with the view, and also assigns `view`
        // afterwards; declaring it here is what makes `this.view` typed.
        constructor(readonly view: EditorView) {
          controllers.set(view, new MenuController(view, sections));
        }

        update(update: ViewUpdate) {
          // Any edit or selection change invalidates the target the menu was
          // opened for, so an item can never act on the wrong range.
          if (
            update.docChanged ||
            update.selectionSet ||
            update.viewportChanged
          ) {
            controllers.get(update.view)?.hide();
          }
        }

        destroy() {
          controllers.get(this.view)?.destroy();
          controllers.delete(this.view);
        }
      },
    ),

    EditorView.domEventHandlers({
      contextmenu(event, view) {
        event.preventDefault();
        const controller = controllers.get(view);
        if (!controller || controller.isEmpty) return true;
        // Read-only modes show no actions; the native menu stays suppressed.
        if (view.state.readOnly) return true;
        controller.openAt(event.clientX, event.clientY);
        return true;
      },
      mousedown(_event, view) {
        // Covers a left-click elsewhere, and the right-click's own mousedown
        // that precedes `contextmenu`.
        controllers.get(view)?.hide();
        return false;
      },
      keydown(event, view) {
        if (event.key === "Escape") controllers.get(view)?.hide();
        return false;
      },
      blur(_event, view) {
        controllers.get(view)?.hide();
        return false;
      },
    }),
  ];
};
