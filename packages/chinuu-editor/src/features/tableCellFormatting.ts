import { syntaxTree } from "@codemirror/language";
import type { EditorState, Extension, Range } from "@codemirror/state";
import {
  Decoration,
  EditorView,
  ViewPlugin,
  WidgetType,
  type DecorationSet,
  type ViewUpdate,
} from "@codemirror/view";
import { CLASS } from "../core/classes.ts";
import { hidden, markClass } from "../livePreview/decorations.ts";
import { treeChanged } from "../livePreview/rules.ts";
import { mediaParts, plainLinkLabel } from "./shared/media.ts";
import { isFileDestination, isWebDestination } from "./shared/urlSafety.ts";

/**
 * Table cells are edited by separate CodeMirror instances, so the root
 * live-preview rules and theme never reach them. These classes and rules give
 * cells the same inline presentation: hidden syntax marks, styled text and
 * rendered links.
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
 * A construct is revealed only while the cell editor is focused and its
 * selection touches the construct's span. Unfocused cell editors keep selection
 * 0, which must not reveal a construct starting at the start of the cell.
 */
const touches = (state: EditorState, from: number, to: number): boolean =>
  state.selection.ranges.some((range) => range.from <= to && range.to >= from);

class TableLinkWidget extends WidgetType {
  constructor(
    private readonly url: string,
    private readonly label: string,
  ) {
    super();
  }

  eq(other: TableLinkWidget): boolean {
    return other.url === this.url && other.label === this.label;
  }

  ignoreEvent(): boolean {
    return true;
  }

  toDOM(): HTMLElement {
    const anchor = document.createElement("a");
    anchor.className = CLASS.link;
    anchor.textContent = this.label;
    anchor.setAttribute("href", this.url);
    anchor.dataset.chinuuTableLink = "";
    anchor.dataset.chinuuLinkUrl = this.url;
    if (isWebDestination(this.url)) {
      anchor.dataset.chinuuLinkKind = "web";
      anchor.target = "_blank";
      anchor.rel = "noopener noreferrer";
    } else {
      anchor.dataset.chinuuLinkKind = "file";
    }
    return anchor;
  }
}

const buildDecorations = (view: EditorView): DecorationSet => {
  const state = view.state;
  const focused = view.hasFocus;
  const ranges: Range<Decoration>[] = [];

  syntaxTree(state).iterate({
    enter: (node) => {
      if (node.name === "Link") {
        if (focused && touches(state, node.from, node.to)) return false;
        const text = state.doc.sliceString(node.from, node.to);
        const parts = mediaParts(node.node, text);
        if (
          !parts ||
          (!isWebDestination(parts.url) && !isFileDestination(parts.url))
        ) {
          return false;
        }
        ranges.push(
          Decoration.replace({
            widget: new TableLinkWidget(parts.url, plainLinkLabel(parts.label)),
          }).range(node.from, node.to),
        );
        return false;
      }

      if (node.name === "InlineCode") {
        ranges.push(markClass(CLASS.inlineCode).range(node.from, node.to));
        return;
      }

      const className = FORMAT_CLASSES[node.name];
      if (className) {
        ranges.push(markClass(className).range(node.from, node.to));
        return;
      }

      if (!MARKERS.has(node.name) || node.from === node.to) return;

      const parent = node.node.parent;
      const parentFrom = parent?.from ?? node.from;
      const parentTo = parent?.to ?? node.to;
      if (focused && touches(state, parentFrom, parentTo)) return;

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
      this.decorations = buildDecorations(view);
    }

    update(update: ViewUpdate) {
      if (
        update.docChanged ||
        update.selectionSet ||
        update.viewportChanged ||
        update.focusChanged ||
        treeChanged(update.startState, update.state)
      ) {
        this.decorations = buildDecorations(update.view);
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
