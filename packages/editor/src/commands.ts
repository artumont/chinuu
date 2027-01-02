import { lift, setBlockType, toggleMark, wrapIn } from "prosemirror-commands";
import { liftListItem } from "prosemirror-schema-list";
import { NodeSelection, TextSelection, type EditorState, type Command, type Transaction } from "prosemirror-state";
import type { MarkType, Node as ProseMirrorNode, NodeType } from "prosemirror-model";
import { schema } from "./markdown";

function isMarkActive(state: EditorState, type: MarkType): boolean {
  const marks = state.storedMarks ?? state.selection.$from.marks();
  return Boolean(type.isInSet(marks));
}

function isNodeActive(state: EditorState, type: NodeType, attrs?: Record<string, unknown>): boolean {
  const from = state.selection.$from;
  for (let depth = from.depth; depth > 0; depth--) {
    const node = from.node(depth);
    if (node.type === type && (!attrs || Object.entries(attrs).every(([key, val]) => node.attrs[key] === val))) {
      return true;
    }
  }
  return false;
}

export function computeActive(state: EditorState): Record<string, boolean> {
  const from = state.selection.$from;
  return {
    bold: isMarkActive(state, schema.marks.strong),
    italic: isMarkActive(state, schema.marks.em),
    code: isMarkActive(state, schema.marks.code),
    link: isMarkActive(state, schema.marks.link),
    h1: from.parent.type === schema.nodes.heading && from.parent.attrs.level === 1,
    h2: from.parent.type === schema.nodes.heading && from.parent.attrs.level === 2,
    h3: from.parent.type === schema.nodes.heading && from.parent.attrs.level === 3,
    h4: from.parent.type === schema.nodes.heading && from.parent.attrs.level === 4,
    bulletList: isNodeActive(state, schema.nodes.bullet_list),
    orderedList: isNodeActive(state, schema.nodes.ordered_list),
    blockquote: isNodeActive(state, schema.nodes.blockquote),
    codeBlock: from.parent.type === schema.nodes.code_block,
    inTable: isNodeActive(state, schema.nodes.table),
  };
}

function insertNode(node: ProseMirrorNode): Command {
  return (state, dispatch) => {
    if (dispatch) dispatch(state.tr.replaceSelectionWith(node).scrollIntoView());
    return true;
  };
}

export function setParagraph(): Command {
  return setBlockType(schema.nodes.paragraph);
}

export function toggleHeading(level: number): Command {
  return (state, dispatch) => {
    const from = state.selection.$from;
    const activeHeading = from.parent.type === schema.nodes.heading && from.parent.attrs.level === level;
    return activeHeading
      ? setBlockType(schema.nodes.paragraph)(state, dispatch)
      : setBlockType(schema.nodes.heading, { level })(state, dispatch);
  };
}

export function toggleBlockquote(): Command {
  return (state, dispatch) => {
    if (isNodeActive(state, schema.nodes.blockquote)) return lift(state, dispatch);
    return wrapIn(schema.nodes.blockquote)(state, dispatch);
  };
}

export function toggleList(type: NodeType): Command {
  return (state, dispatch) => {
    if (isNodeActive(state, type)) return liftListItem(schema.nodes.list_item)(state, dispatch);
    return wrapIn(type)(state, dispatch);
  };
}

export function toggleCodeBlock(): Command {
  return (state, dispatch, view) => {
    if (state.selection.$from.parent.type === schema.nodes.code_block) {
      return setBlockType(schema.nodes.paragraph)(state, dispatch, view);
    }
    const forward = dispatch
      ? (tr: Transaction) => dispatch(tr.setMeta("chinuuOpenCodeEditor", true))
      : undefined;
    return setBlockType(schema.nodes.code_block)(state, forward, view);
  };
}

export function toggleLink(): Command {
  return (state, dispatch) => {
    if (state.selection.empty) return false;
    const href = window.prompt("Link URL", "");
    if (!href) return false;
    return toggleMark(schema.marks.link, { href })(state, dispatch);
  };
}

export function insertImage(): Command {
  return (state, dispatch) => {
    const src = window.prompt("Image URL", "");
    if (!src) return false;
    const alt = window.prompt("Alt text", "");
    if (dispatch) {
      dispatch(state.tr.replaceSelectionWith(schema.nodes.image.create({ src, alt: alt || null, title: null })).scrollIntoView());
    }
    return true;
  };
}

export function insertHorizontalRule(): Command {
  return insertNode(schema.nodes.horizontal_rule.create());
}

const DEFAULT_MERMAID = `graph TD
  A[Start] --> B{Decision}
  B -->|Yes| C[Do it]
  B -->|No| D[Skip]`;

const DEFAULT_CHART = JSON.stringify(
  {
    type: "bar",
    data: { labels: ["A", "B", "C"], datasets: [{ label: "Series 1", data: [12, 19, 7] }] },
  },
  null,
  2,
);

export function insertMathInline(): Command {
  return (state, dispatch) => {
    const tex = window.prompt("LaTeX", "");
    if (!tex) return false;
    if (dispatch) dispatch(state.tr.replaceSelectionWith(schema.nodes.math_inline.create({ tex })).scrollIntoView());
    return true;
  };
}

export function insertMathBlock(): Command {
  return (state, dispatch) => {
    const tex = window.prompt("LaTeX block", "");
    if (!tex) return false;
    if (dispatch) dispatch(state.tr.replaceSelectionWith(schema.nodes.math_block.create({ tex })).scrollIntoView());
    return true;
  };
}

export function insertTable(rows = 3, cols = 3): Command {
  return (state, dispatch) => {
    const headerCells = Array.from({ length: cols }, () => schema.nodes.table_header.createAndFill()!);
    const headerRow = schema.nodes.table_row.create(null, headerCells);
    const bodyRows = Array.from({ length: Math.max(0, rows - 1) }, () =>
      schema.nodes.table_row.create(
        null,
        Array.from({ length: cols }, () => schema.nodes.table_cell.createAndFill()!),
      ),
    );
    const table = schema.nodes.table.create(null, [headerRow, ...bodyRows]);
    if (dispatch) dispatch(state.tr.replaceSelectionWith(table).scrollIntoView());
    return true;
  };
}

export function insertMermaid(): Command {
  return insertNode(schema.nodes.code_block.create({ params: "mermaid" }, schema.text(DEFAULT_MERMAID)));
}

export function insertChart(): Command {
  return insertNode(schema.nodes.code_block.create({ params: "chart" }, schema.text(DEFAULT_CHART)));
}

export function enterAfterNode(): Command {
  return (state, dispatch) => {
    const { selection } = state;
    if (!(selection instanceof NodeSelection) || !selection.node.isBlock) return false;
    const paragraph = schema.nodes.paragraph.create();
    const tr = state.tr.insert(selection.to, paragraph);
    tr.setSelection(TextSelection.near(tr.doc.resolve(selection.to + 1)));
    if (dispatch) dispatch(tr.scrollIntoView());
    return true;
  };
}
