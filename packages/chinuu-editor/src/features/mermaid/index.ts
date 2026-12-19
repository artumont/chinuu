import { Decoration, ViewPlugin, type ViewUpdate } from "@codemirror/view";
import { CLASS } from "../../core/classes.ts";
import { clickToEdit } from "../../livePreview/clickToEdit.ts";
import type { DecorationRule } from "../../livePreview/types.ts";
import { editorTheme } from "../../theme/currentTheme.ts";
import type { EditorFeature } from "../types.ts";
import { MermaidWidget, refreshMermaidWidgets } from "./widget.ts";

/**
 * A `mermaid` fenced code block, drawn as a diagram.
 *
 * Block scope because the replacement covers the whole fence, line breaks and
 * all. Revealed like every other construct: while the caret is inside, the
 * fence stays source text (styled by the shared code-block rules) instead of a
 * widget.
 */
const mermaidRule: DecorationRule = {
  id: "mermaid",
  scope: "block",
  nodes: ["FencedCode"],

  build({ node, from, to, text, lineAt, reveals, add }) {
    const info = node.node.getChild("CodeInfo");
    if (!info) return;
    const language = text.slice(info.from - from, info.to - from).trim();
    if (language.toLowerCase() !== "mermaid") return;

    if (reveals(from, to)) return;

    const body = node.node.getChild("CodeText");
    const source = body ? text.slice(body.from - from, body.to - from) : "";
    // An empty fence has nothing to draw; leave it as a code block.
    if (!source.trim()) return;

    // Whole lines: a block replacement that started mid-line would split it.
    add(
      Decoration.replace({
        widget: new MermaidWidget(source),
        block: true,
      }),
      lineAt(from).from,
      lineAt(to).to,
    );
  },
};

/**
 * Redraws mounted diagrams when the theme facet identity changes.
 *
 * The facet is reconfigured in the same transaction as the CSS variables, so a
 * `setTheme` swap recolours every live diagram without rebuilding decorations
 * or reloading the editor.
 */
const themeWatcher = ViewPlugin.fromClass(
  class {
    update(update: ViewUpdate) {
      if (
        update.startState.facet(editorTheme) !== update.state.facet(editorTheme)
      ) {
        refreshMermaidWidgets(update.view);
      }
    }
  },
);

export const mermaidFeature: EditorFeature = {
  id: "mermaid",
  rules: [mermaidRule],
  extensions: [clickToEdit(CLASS.mermaidBlock), themeWatcher],
};
