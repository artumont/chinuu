import { syntaxTree } from "@codemirror/language";
import type { EditorState, Extension, Range } from "@codemirror/state";
import {
  Decoration,
  EditorView,
  ViewPlugin,
  type DecorationSet,
  type ViewUpdate,
} from "@codemirror/view";
import { hidden, markClass } from "../livePreview/decorations.ts";
import { treeChanged } from "../livePreview/rules.ts";

/**
 * Table cells are edited by separate CodeMirror instances, so the root
 * live-preview rules and theme never reach them. These classes and rules give
 * cells the same inline presentation: hidden syntax marks and styled text.
 */
const CELL_STRONG = "cm-table-cell-strong";
const CELL_EMPHASIS = "cm-table-cell-emphasis";
const CELL_STRIKETHROUGH = "cm-table-cell-strikethrough";

const FORMAT_CLASSES: Record<string, string> = {
  StrongEmphasis: CELL_STRONG,
  Emphasis: CELL_EMPHASIS,
  Strikethrough: CELL_STRIKETHROUGH,
};

const MARKERS = new Set(["EmphasisMark", "StrikethroughMark", "CodeMark"]);

/**
 * A construct is revealed only while the cell editor's selection touches its
 * own span. Unlike the root preview's line granularity, a cell can hold several
 * constructs and revealing all of them for one caret makes the cell jump.
 */
const touches = (state: EditorState, from: number, to: number): boolean =>
  state.selection.ranges.some((range) => range.from <= to && range.to >= from);

const buildDecorations = (state: EditorState): DecorationSet => {
  const ranges: Range<Decoration>[] = [];

  syntaxTree(state).iterate({
    enter: (node) => {
      const className = FORMAT_CLASSES[node.name];
      if (className) {
        ranges.push(markClass(className).range(node.from, node.to));
        return;
      }

      if (!MARKERS.has(node.name) || node.from === node.to) return;

      const parent = node.node.parent;
      if (touches(state, parent?.from ?? node.from, parent?.to ?? node.to)) {
        return;
      }

      // A replace decoration may not span a line break.
      if (state.doc.sliceString(node.from, node.to).includes("\n")) return;

      ranges.push(hidden.range(node.from, node.to));
    },
  });

  return Decoration.set(ranges, true);
};

const formattingPlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;

    constructor(view: EditorView) {
      this.decorations = buildDecorations(view.state);
    }

    update(update: ViewUpdate) {
      if (
        update.docChanged ||
        update.selectionSet ||
        update.viewportChanged ||
        update.focusChanged ||
        treeChanged(update.startState, update.state)
      ) {
        this.decorations = buildDecorations(update.state);
      }
    }
  },
  { decorations: (plugin) => plugin.decorations },
);

const formattingTheme = EditorView.theme({
  [`.${CELL_STRONG}`]: { fontWeight: "700" },
  [`.${CELL_EMPHASIS}`]: { fontStyle: "italic" },
  [`.${CELL_STRIKETHROUGH}`]: { textDecoration: "line-through" },
});

/** Inline markdown formatting for the `markdownTables()` cell editor. */
export const tableCellFormatting: Extension = [
  formattingTheme,
  formattingPlugin,
];
