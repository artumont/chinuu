import { EditorState, StateField, type Range } from "@codemirror/state";
import {
  Decoration,
  EditorView,
  WidgetType,
  type DecorationSet,
} from "@codemirror/view";
import { CLASS } from "../core/classes.ts";
import {
  findFrontmatter,
  frontmatterEnabled,
  parseFrontmatter,
  type FrontmatterBlock,
  type FrontmatterEntry,
  type FrontmatterValue,
} from "../core/frontmatter.ts";
import { revealsSource } from "../core/viewMode/viewMode.ts";
import { v } from "../theme/tokens.ts";
import type { EditorFeature } from "./types.ts";

export {
  findFrontmatter,
  parseFrontmatter,
  type FrontmatterBlock,
  type FrontmatterEntry,
  type FrontmatterValue,
};

const isTagKey = (key: string): boolean => key.toLowerCase() === "tags";

/** Legacy `title` input stays in source but is not rendered as a property. */
const isIgnoredProperty = (key: string): boolean =>
  key.trim().toLowerCase() === "title";

const tagLabel = (value: string): string => {
  const trimmed = value.trim().replace(/^#+/, "").trim();
  return trimmed.length > 0 ? `#${trimmed}` : value;
};

const MARKDOWN_LINK = /^\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)$/;
const URL_VALUE = /^(?:[a-z][a-z0-9+.-]*:\/\/|www\.)\S+$/i;

const span = (className: string, text = ""): HTMLSpanElement => {
  const element = document.createElement("span");
  element.className = className;
  if (text) element.textContent = text;
  return element;
};

const appendString = (parent: HTMLElement, value: string): void => {
  const markdownLink = MARKDOWN_LINK.exec(value);
  if (markdownLink) {
    const label = markdownLink[1] || markdownLink[2];
    const link = span(CLASS.frontmatterLink, label);
    link.title = markdownLink[2];
    parent.append(link);
    return;
  }

  if (URL_VALUE.test(value)) {
    const link = span(CLASS.frontmatterLink, value);
    link.title = value;
    parent.append(link);
    return;
  }

  parent.append(document.createTextNode(value));
};

const appendScalar = (
  parent: HTMLElement,
  value: Exclude<FrontmatterValue, { kind: "list" } | { kind: "map" }>,
  tagMode: boolean,
): void => {
  switch (value.kind) {
    case "empty":
      parent.append(span(CLASS.frontmatterEmpty));
      break;
    case "string":
      if (tagMode) {
        parent.append(span(CLASS.frontmatterTag, tagLabel(value.value)));
      } else {
        appendString(parent, value.value);
      }
      break;
    case "number":
      parent.append(document.createTextNode(value.value));
      break;
    case "boolean": {
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.className = CLASS.frontmatterCheckbox;
      checkbox.checked = value.value;
      checkbox.disabled = true;
      const label = value.value ? "true" : "false";
      checkbox.setAttribute("aria-label", label);
      checkbox.title = label;
      parent.append(checkbox);
      break;
    }
    case "null":
      parent.append(span(CLASS.frontmatterEmpty, "—"));
      break;
    case "raw":
      parent.append(span(CLASS.frontmatterRaw, value.value));
      break;
  }
};

const appendMap = (
  parent: HTMLElement,
  entries: readonly FrontmatterEntry[],
): void => {
  const map = document.createElement("div");
  map.className = CLASS.frontmatterMap;

  for (const entry of entries) {
    const row = document.createElement("div");
    row.className = CLASS.frontmatterMapRow;

    const key = span(CLASS.frontmatterMapKey, `${entry.key}:`);
    const value = document.createElement("div");
    value.className = CLASS.frontmatterValue;
    appendValue(value, entry.value, entry.key);

    row.append(key, value);
    map.append(row);
  }

  parent.append(map);
};

const appendList = (
  parent: HTMLElement,
  items: readonly FrontmatterValue[],
  tagMode: boolean,
): void => {
  const container = document.createElement("div");
  container.className = tagMode
    ? CLASS.frontmatterTags
    : CLASS.frontmatterItems;

  for (const item of items) {
    if (item.kind === "list") {
      appendList(container, item.items, tagMode);
      continue;
    }
    if (item.kind === "map") {
      appendMap(container, item.entries);
      continue;
    }

    const chip = span(tagMode ? CLASS.frontmatterTag : CLASS.frontmatterChip);
    if (tagMode && item.kind === "string") {
      chip.textContent = tagLabel(item.value);
    } else {
      appendScalar(chip, item, false);
    }
    container.append(chip);
  }

  parent.append(container);
};

const appendValue = (
  parent: HTMLElement,
  value: FrontmatterValue,
  key: string,
): void => {
  const tagMode = isTagKey(key);
  if (value.kind === "list") {
    appendList(parent, value.items, tagMode);
    return;
  }
  if (value.kind === "map") {
    appendMap(parent, value.entries);
    return;
  }
  appendScalar(parent, value, tagMode);
};

class FrontmatterPropertiesWidget extends WidgetType {
  constructor(private readonly source: string) {
    super();
  }

  eq(other: FrontmatterPropertiesWidget): boolean {
    return other.source === this.source;
  }

  /** Let clicks reach CM6 so the caret can enter and reveal the YAML source. */
  ignoreEvent(): boolean {
    return false;
  }

  toDOM(): HTMLElement {
    const panel = document.createElement("div");
    panel.className = CLASS.frontmatter;
    panel.setAttribute("role", "group");
    panel.setAttribute("aria-label", "Document properties");
    panel.title = "Click to edit frontmatter source";

    const list = document.createElement("dl");
    list.className = CLASS.frontmatterList;

    for (const entry of parseFrontmatter(this.source)) {
      if (isIgnoredProperty(entry.key)) continue;
      const row = document.createElement("div");
      row.className = CLASS.frontmatterRow;

      const key = document.createElement("dt");
      key.className = CLASS.frontmatterKey;
      key.textContent = entry.key;

      const value = document.createElement("dd");
      value.className = CLASS.frontmatterValue;
      appendValue(value, entry.value, entry.key);

      row.append(key, value);
      list.append(row);
    }

    panel.append(list);
    return panel;
  }
}

const selectionTouches = (
  state: EditorState,
  block: FrontmatterBlock,
): boolean =>
  state.selection.ranges.some((range) => {
    const first = state.doc.lineAt(range.from).number;
    const last = state.doc.lineAt(range.to).number;
    return first <= block.endLine && last >= block.startLine;
  });

const sourceLine = Decoration.line({ class: CLASS.frontmatterSource });

const revealedSource = (
  state: EditorState,
  block: FrontmatterBlock,
): DecorationSet => {
  const ranges: Range<Decoration>[] = [];
  for (
    let lineNumber = block.startLine;
    lineNumber <= block.endLine;
    lineNumber++
  ) {
    const line = state.doc.line(lineNumber);
    ranges.push(sourceLine.range(line.from));
  }
  return Decoration.set(ranges, true);
};

const buildFrontmatterDecorations = (state: EditorState): DecorationSet => {
  const block = findFrontmatter(state.doc);
  if (!block) return Decoration.none;

  if (revealsSource(state) && selectionTouches(state, block)) {
    return revealedSource(state, block);
  }

  return Decoration.set([
    Decoration.replace({
      widget: new FrontmatterPropertiesWidget(block.body),
      block: true,
    }).range(block.from, block.to),
  ]);
};

const frontmatterDecorations = StateField.define<DecorationSet>({
  create: (state) => buildFrontmatterDecorations(state),
  update(decorations, transaction) {
    if (
      transaction.docChanged ||
      transaction.selection !== undefined ||
      revealsSource(transaction.startState) !== revealsSource(transaction.state)
    ) {
      return buildFrontmatterDecorations(transaction.state);
    }
    return decorations.map(transaction.changes);
  },
  provide: (field) => EditorView.decorations.from(field),
});

const frontmatterTheme = EditorView.theme({
  [`.${CLASS.frontmatter}`]: {
    padding: "0.15em 0 0.9em",
    borderBottom: `1px solid ${v("rule")}`,
    fontFamily: v("fontBody"),
    cursor: "text",
  },
  [`.${CLASS.frontmatterList}`]: {
    display: "flex",
    flexDirection: "column",
    gap: "0.4em",
    margin: "0",
    padding: "0",
  },
  [`.${CLASS.frontmatterRow}`]: {
    display: "grid",
    gridTemplateColumns: "minmax(6.5rem, 10.5rem) minmax(0, 1fr)",
    alignItems: "baseline",
    columnGap: "1em",
    rowGap: "0.25em",
  },
  [`.${CLASS.frontmatterKey}`]: {
    margin: "0",
    fontSize: "12px",
    fontWeight: "600",
    color: v("mark"),
    letterSpacing: "0.02em",
    overflowWrap: "anywhere",
  },
  [`.${CLASS.frontmatterValue}`]: {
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
  [`.${CLASS.frontmatterTags}`]: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "0.35em",
    minWidth: "0",
  },
  [`.${CLASS.frontmatterItems}`]: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: "0.3em",
    minWidth: "0",
  },
  [`.${CLASS.frontmatterChip}`]: {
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
  [`.${CLASS.frontmatterTag}`]: {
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
  [`.${CLASS.frontmatterLink}`]: {
    color: v("link"),
    textDecoration: "underline",
    textUnderlineOffset: "0.15em",
    opacity: "0.85",
    overflowWrap: "anywhere",
  },
  [`.${CLASS.frontmatterCheckbox}`]: {
    width: "1em",
    height: "1em",
    margin: "0",
    accentColor: v("taskDone"),
    pointerEvents: "none",
  },
  [`.${CLASS.frontmatterMap}`]: {
    display: "flex",
    flexDirection: "column",
    gap: "0.25em",
    minWidth: "0",
    width: "100%",
  },
  [`.${CLASS.frontmatterMapRow}`]: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "baseline",
    gap: "0.45em",
    minWidth: "0",
  },
  [`.${CLASS.frontmatterMapKey}`]: {
    color: v("mark"),
    fontSize: "0.85em",
    fontWeight: "600",
  },
  [`.${CLASS.frontmatterEmpty}`]: { color: v("mark") },
  [`.${CLASS.frontmatterRaw}`]: {
    whiteSpace: "pre-wrap",
    fontFamily: v("fontMono"),
    fontSize: "0.9em",
    color: v("codeForeground"),
    overflowWrap: "anywhere",
  },
  [`.${CLASS.frontmatterSource}`]: {
    fontFamily: v("fontMono"),
    fontSize: "0.9em",
    color: v("codeForeground"),
  },
  [`.${CLASS.frontmatterSource} span`]: { color: "inherit" },
});

export const frontmatterPropertiesFeature: EditorFeature = {
  id: "frontmatter-properties",
  extensions: [
    frontmatterEnabled.of(true),
    frontmatterDecorations,
    frontmatterTheme,
  ],
};
