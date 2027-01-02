import MarkdownIt from "markdown-it";
import { MarkdownParser, MarkdownSerializer, MarkdownSerializerState, defaultMarkdownParser, defaultMarkdownSerializer } from "prosemirror-markdown";
import type { Node } from "prosemirror-model";
import { schema } from "./schema";

export { schema };

function mathInlineRule(state: any, silent: boolean): boolean {
  const start = state.pos;
  if (state.src[start] !== "$" || state.src[start + 1] === "$") return false;
  let pos = start + 1;
  if (pos >= state.posMax) return false;
  if (state.src[pos] === " " || state.src[pos] === "\n") return false;
  while (pos < state.posMax) {
    const char = state.src[pos];
    if (char === "\\") {
      pos += 2;
      continue;
    }
    if (char === "\n") return false;
    if (char === "$") break;
    pos++;
  }
  if (pos >= state.posMax || state.src[pos] !== "$") return false;
  const content = state.src.slice(start + 1, pos);
  if (!content.trim()) return false;
  if (!silent) {
    const token = state.push("math_inline", "math", 0);
    token.content = content;
  }
  state.pos = pos + 1;
  return true;
}

function mathBlockRule(state: any, startLine: number, endLine: number, silent: boolean): boolean {
  const startPos = state.bMarks[startLine] + state.tShift[startLine];
  const lineEnd = state.eMarks[startLine];
  if (state.src.slice(startPos, startPos + 2) !== "$$") return false;
  if (state.sCount[startLine] - state.blkIndent >= 4) return false;

  const firstLine = state.src.slice(startPos + 2, lineEnd);
  let content = "";
  let nextLine = startLine;
  let closed = false;
  const trimmedFirst = firstLine.trim();
  if (trimmedFirst.endsWith("$$") && trimmedFirst.length >= 2) {
    content = trimmedFirst.slice(0, -2).trim();
    closed = true;
  } else {
    const lines: string[] = [];
    if (trimmedFirst) lines.push(trimmedFirst);
    while (++nextLine < endLine) {
      const lineStart = state.bMarks[nextLine] + state.tShift[nextLine];
      const end = state.eMarks[nextLine];
      const line = state.src.slice(lineStart, end);
      const idx = line.indexOf("$$");
      if (idx !== -1) {
        const before = line.slice(0, idx).trim();
        if (before) lines.push(before);
        closed = true;
        break;
      }
      lines.push(line);
    }
    if (!closed) return false;
    content = lines.join("\n").trim();
  }
  if (!content) return false;
  if (silent) return true;
  state.line = nextLine + 1;
  const token = state.push("math_block", "math", 0);
  token.block = true;
  token.content = content;
  token.map = [startLine, state.line];
  return true;
}

const markdownIt = MarkdownIt("default", { html: false, linkify: false });
markdownIt.inline.ruler.after("escape", "math_inline", mathInlineRule);
markdownIt.block.ruler.before("fence", "math_block", mathBlockRule, {
  alt: ["paragraph", "reference", "blockquote", "list"],
});

const markdownParser = new MarkdownParser(schema, markdownIt, {
  ...defaultMarkdownParser.tokens,
  math_inline: { node: "math_inline", getAttrs: (tok) => ({ tex: tok.content }) },
  math_block: { node: "math_block", getAttrs: (tok) => ({ tex: tok.content }) },
  table: { block: "table" },
  tr: { block: "table_row" },
  th: { block: "table_header" },
  td: { block: "table_cell" },
  thead: { ignore: true },
  tbody: { ignore: true },
});

// SAFETY: prosemirror-markdown's internal state constructor accepts (nodes, marks, options) at runtime.
const StateConstructor = MarkdownSerializerState as unknown as new (
  nodes: typeof markdownSerializer.nodes,
  marks: typeof markdownSerializer.marks,
  options: typeof markdownSerializer.options,
) => { renderInline(node: Node, fromBlockStart?: boolean): void; out: string };

function renderCell(cell: Node): string {
  const temp = new StateConstructor(
    markdownSerializer.nodes,
    markdownSerializer.marks,
    markdownSerializer.options,
  );
  temp.renderInline(cell, false);
  return temp.out.trim().replace(/\|/g, "\\|").replace(/\n/g, " ");
}

const markdownSerializer = new MarkdownSerializer(
  {
    ...defaultMarkdownSerializer.nodes,
    math_inline(state, node) {
      state.write("$" + node.attrs.tex + "$");
    },
    math_block(state, node) {
      state.write("$$\n");
      state.text(node.attrs.tex, false);
      state.ensureNewLine();
      state.write("$$");
      state.closeBlock(node);
    },
    table(state, node) {
      const rows: string[][] = [];
      node.forEach((row) => {
        const cells: string[] = [];
        row.forEach((cell) => cells.push(renderCell(cell)));
        rows.push(cells);
      });
      if (rows.length === 0) return;
      const header = rows[0];
      state.write("| " + header.join(" | ") + " |\n");
      state.write("| " + header.map(() => "---").join(" | ") + " |\n");
      for (let i = 1; i < rows.length; i++) {
        state.write("| " + rows[i].join(" | ") + " |\n");
      }
      state.closeBlock(node);
    },
    table_row(state, node) {
      state.renderContent(node);
    },
    table_cell(state, node) {
      state.renderInline(node);
    },
    table_header(state, node) {
      state.renderInline(node);
    },
  },
  defaultMarkdownSerializer.marks,
);

export function parseMarkdown(markdown: string): Node {
  return markdownParser.parse(markdown);
}

export function serializeMarkdown(doc: Node): string {
  return markdownSerializer.serialize(doc);
}
