import { syntaxTree } from "@codemirror/language";
import { StateField, type EditorState, type Range } from "@codemirror/state";
import {
  Decoration,
  EditorView,
  WidgetType,
  type DecorationSet,
} from "@codemirror/view";
import type {
  BlockContext,
  BlockParser,
  LeafBlock,
  LeafBlockParser,
  Line,
  MarkdownExtension,
} from "@lezer/markdown";
import { CLASS } from "../core/classes.ts";
import { revealsSource } from "../core/viewMode/viewMode.ts";
import { treeChanged } from "../livePreview/rules.ts";
import { v } from "../theme/tokens.ts";
import {
  hasMetadataTablePipe,
  isMetadataTableDelimiterCells,
  isMetadataTableHeaderLine,
  parseMetadataTable,
  splitMetadataTableCells,
} from "./metadataTable.ts";
import type { EditorFeature } from "./types.ts";

/**
 * Claims Property / Value metadata tables as `MetadataTable` so
 * `codemirror-markdown-tables` (which scans for `Table` nodes) leaves them to
 * the static widget below. Normal GFM tables still reach that library.
 */
class MetadataTableParser implements LeafBlockParser {
  constructor(private readonly columns: number) {}

  nextLine(cx: BlockContext, line: Line, leaf: LeafBlock): boolean {
    const delimiterCells = splitMetadataTableCells(line.text);
    if (
      delimiterCells.length !== this.columns ||
      !isMetadataTableDelimiterCells(delimiterCells)
    ) {
      return false;
    }

    while (cx.nextLine()) {
      if (!hasMetadataTablePipe(line.text)) break;
    }

    cx.addLeafElement(
      leaf,
      cx.elt("MetadataTable", leaf.start, cx.prevLineEnd()),
    );
    return true;
  }

  finish(): boolean {
    return false;
  }
}

const metadataTableParser: BlockParser = {
  name: "MetadataTable",
  before: "Table",
  leaf: (cx, leaf) => {
    if (cx.depth !== 1) return null;
    const firstLine = leaf.content.split("\n", 1)[0] ?? "";
    if (!isMetadataTableHeaderLine(firstLine)) return null;
    return new MetadataTableParser(splitMetadataTableCells(firstLine).length);
  },
};

const metadataTableMarkdown: MarkdownExtension = {
  defineNodes: [{ name: "MetadataTable", block: true }],
  parseBlock: [metadataTableParser],
};

const span = (className: string, text = ""): HTMLSpanElement => {
  const element = document.createElement("span");
  element.className = className;
  if (text) element.textContent = text;
  return element;
};

const normalizeTag = (raw: string): string | null => {
  const trimmed = raw.trim().replace(/^#+/, "").trim();
  return trimmed.length > 0 ? `#${trimmed}` : null;
};

const appendTags = (parent: HTMLElement, value: string): void => {
  const container = document.createElement("span");
  container.className = CLASS.metadataTableTags;
  const seen = new Set<string>();

  for (const raw of value.split(/[,\s]+/)) {
    const tag = normalizeTag(raw);
    if (tag === null) continue;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    container.append(span(CLASS.metadataTableTag, tag));
  }

  if (container.childElementCount === 0) {
    parent.append(span(CLASS.metadataTableEmpty, "—"));
    return;
  }
  parent.append(container);
};

const appendList = (
  parent: HTMLElement,
  value: string,
  separator: RegExp,
): void => {
  const container = document.createElement("span");
  container.className = CLASS.metadataTableItems;

  for (const raw of value.split(separator)) {
    const item = raw.trim();
    if (item.length > 0) {
      container.append(span(CLASS.metadataTableItem, item));
    }
  }

  if (container.childElementCount === 0) {
    parent.append(span(CLASS.metadataTableEmpty, "—"));
    return;
  }
  parent.append(container);
};

const appendRichText = (parent: HTMLElement, value: string): void => {
  const pattern =
    /\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)|((?:https?:\/\/|www\.|mailto:)[^\s]+)/gi;
  let last = 0;

  for (const match of value.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > last) {
      parent.append(document.createTextNode(value.slice(last, index)));
    }
    const label = match[1] ?? "";
    const destination = match[2] ?? match[3] ?? "";
    const link = span(
      CLASS.metadataTableLink,
      label.length > 0 ? label : destination,
    );
    link.title = destination;
    parent.append(link);
    last = index + match[0].length;
  }

  if (last < value.length) {
    parent.append(document.createTextNode(value.slice(last)));
  }
};

const NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;

const renderValue = (parent: HTMLElement, key: string, raw: string): void => {
  const value = raw.trim();
  if (value.length === 0) {
    parent.append(span(CLASS.metadataTableEmpty, "—"));
    return;
  }

  const lowerKey = key.trim().toLowerCase();
  if (lowerKey === "tags") {
    appendTags(parent, value);
    return;
  }
  if (lowerKey === "aliases") {
    appendList(parent, value, /[,\n]+/);
    return;
  }
  if (lowerKey === "cssclasses") {
    appendList(parent, value, /[,\s]+/);
    return;
  }
  if (/^(?:true|false)$/i.test(value)) {
    parent.append(span(CLASS.metadataTableBoolean, value.toLowerCase()));
    return;
  }
  if (NUMBER.test(value)) {
    parent.append(span(CLASS.metadataTableNumber, value));
    return;
  }
  if (lowerKey === "color") {
    parent.append(span(CLASS.metadataTableColor, value));
    return;
  }
  if (lowerKey === "icon") {
    parent.append(span(CLASS.metadataTableIcon, value));
    return;
  }

  appendRichText(parent, value);
};

class MetadataTableWidget extends WidgetType {
  constructor(private readonly source: string) {
    super();
  }

  eq(other: MetadataTableWidget): boolean {
    return other.source === this.source;
  }

  /** Let clicks reach CM6 so the caret can enter and reveal the source. */
  ignoreEvent(): boolean {
    return false;
  }

  toDOM(): HTMLElement {
    const panel = document.createElement("div");
    panel.className = CLASS.metadataTable;
    panel.setAttribute("role", "group");
    panel.setAttribute("aria-label", "Metadata table");
    panel.title = "Click to edit metadata table";

    const list = document.createElement("dl");
    list.className = CLASS.metadataTableList;

    for (const row of parseMetadataTable(this.source)) {
      const rowElement = document.createElement("div");
      rowElement.className = CLASS.metadataTableRow;

      const key = document.createElement("dt");
      key.className = CLASS.metadataTableKey;
      key.textContent = row.key;

      const value = document.createElement("dd");
      value.className = CLASS.metadataTableValue;
      renderValue(value, row.key, row.value);

      rowElement.append(key, value);
      list.append(rowElement);
    }

    panel.append(list);
    return panel;
  }
}

const selectionTouchesLines = (
  state: EditorState,
  firstLine: number,
  lastLine: number,
): boolean =>
  state.selection.ranges.some((range) => {
    const first = state.doc.lineAt(range.from).number;
    const last = state.doc.lineAt(range.to).number;
    return first <= lastLine && last >= firstLine;
  });

const metadataTableSourceLine = Decoration.line({
  class: CLASS.metadataTableSource,
});

const buildMetadataTableDecorations = (state: EditorState): DecorationSet => {
  const ranges: Range<Decoration>[] = [];
  const reveal = revealsSource(state);

  syntaxTree(state).iterate({
    enter: (node) => {
      if (node.name !== "MetadataTable") return;

      const start = state.doc.lineAt(node.from);
      const end = state.doc.lineAt(node.to);
      if (reveal && selectionTouchesLines(state, start.number, end.number)) {
        for (let number = start.number; number <= end.number; number += 1) {
          ranges.push(
            metadataTableSourceLine.range(state.doc.line(number).from),
          );
        }
        return;
      }

      const from = start.from;
      const to = end.to;
      ranges.push(
        Decoration.replace({
          widget: new MetadataTableWidget(state.doc.sliceString(from, to)),
          block: true,
        }).range(from, to),
      );
    },
  });

  return Decoration.set(ranges, true);
};

const metadataTableDecorations = StateField.define<DecorationSet>({
  create: (state) => buildMetadataTableDecorations(state),

  update(decorations, transaction) {
    if (
      transaction.docChanged ||
      transaction.selection !== undefined ||
      treeChanged(transaction.startState, transaction.state) ||
      revealsSource(transaction.startState) !== revealsSource(transaction.state)
    ) {
      return buildMetadataTableDecorations(transaction.state);
    }
    return decorations.map(transaction.changes);
  },

  provide: (field) => EditorView.decorations.from(field),
});

const metadataTableTheme = EditorView.theme({
  [`.${CLASS.metadataTable}`]: {
    padding: "0.15em 0 0.9em",
    borderBottom: `1px solid ${v("rule")}`,
    fontFamily: v("fontBody"),
    cursor: "text",
  },
  [`.${CLASS.metadataTableList}`]: {
    display: "flex",
    flexDirection: "column",
    gap: "0.4em",
    margin: "0",
    padding: "0",
  },
  [`.${CLASS.metadataTableRow}`]: {
    display: "grid",
    gridTemplateColumns: "minmax(6.5rem, 10.5rem) minmax(0, 1fr)",
    alignItems: "baseline",
    columnGap: "1em",
    rowGap: "0.25em",
  },
  [`.${CLASS.metadataTableKey}`]: {
    margin: "0",
    fontSize: "12px",
    fontWeight: "600",
    color: v("mark"),
    letterSpacing: "0.02em",
    overflowWrap: "anywhere",
  },
  [`.${CLASS.metadataTableValue}`]: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "0.35em",
    minWidth: "0",
    margin: "0",
    color: v("foreground"),
    fontSize: "0.94em",
    lineHeight: "1.55",
    overflowWrap: "anywhere",
  },
  [`.${CLASS.metadataTableTags}`]: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "0.35em",
    minWidth: "0",
  },
  [`.${CLASS.metadataTableTag}`]: {
    display: "inline-flex",
    alignItems: "center",
    maxWidth: "100%",
    padding: "0.08em 0.6em",
    border: `1px solid color-mix(in srgb, ${v("link")} 40%, transparent)`,
    borderRadius: "999px",
    backgroundColor: `color-mix(in srgb, ${v("link")} 14%, transparent)`,
    color: v("link"),
    fontSize: "0.9em",
    lineHeight: "1.5",
    overflowWrap: "anywhere",
  },
  [`.${CLASS.metadataTableLink}`]: {
    color: v("link"),
    textDecoration: "underline",
    textUnderlineOffset: "0.15em",
    overflowWrap: "anywhere",
  },
  [`.${CLASS.metadataTableItems}`]: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "0.3em",
    minWidth: "0",
  },
  [`.${CLASS.metadataTableItem}`]: {
    display: "inline-flex",
    alignItems: "center",
    maxWidth: "100%",
    padding: "0.1em 0.55em",
    border: `1px solid ${v("rule")}`,
    borderRadius: "6px",
    backgroundColor: v("codeBackground"),
    color: v("foreground"),
    fontSize: "0.92em",
    lineHeight: "1.5",
    overflowWrap: "anywhere",
  },
  [`.${CLASS.metadataTableBoolean}`]: {
    display: "inline-flex",
    alignItems: "center",
    padding: "0.1em 0.55em",
    border: `1px solid ${v("rule")}`,
    borderRadius: "6px",
    backgroundColor: v("codeBackground"),
    color: v("foreground"),
    fontSize: "0.9em",
    lineHeight: "1.5",
  },
  [`.${CLASS.metadataTableNumber}`]: {
    color: v("foreground"),
    fontVariantNumeric: "tabular-nums",
  },
  [`.${CLASS.metadataTableColor}`]: {
    display: "inline-flex",
    alignItems: "center",
    padding: "0.1em 0.55em",
    border: `1px solid color-mix(in srgb, ${v("link")} 35%, transparent)`,
    borderRadius: "999px",
    backgroundColor: `color-mix(in srgb, ${v("link")} 12%, transparent)`,
    color: v("foreground"),
    fontSize: "0.92em",
    lineHeight: "1.5",
  },
  [`.${CLASS.metadataTableIcon}`]: {
    display: "inline-flex",
    alignItems: "center",
    padding: "0.1em 0.55em",
    border: `1px solid ${v("rule")}`,
    borderRadius: "6px",
    backgroundColor: v("codeBackground"),
    color: v("foreground"),
    fontSize: "0.92em",
    lineHeight: "1.5",
  },
  [`.${CLASS.metadataTableEmpty}`]: { color: v("mark") },
  [`.${CLASS.metadataTableSource}`]: {
    fontFamily: v("fontMono"),
    fontSize: "0.9em",
    color: v("codeForeground"),
  },
});

export const metadataTableWidgetFeature: EditorFeature = {
  id: "metadata-table",
  markdown: metadataTableMarkdown,
  extensions: [metadataTableDecorations, metadataTableTheme],
};
