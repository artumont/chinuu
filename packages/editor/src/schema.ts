import { Schema, type NodeSpec } from "prosemirror-model";
import { schema as baseSchema } from "prosemirror-markdown";
import { tableNodes } from "prosemirror-tables";

const tables = tableNodes({
  tableGroup: "block",
  cellContent: "inline*",
  cellAttributes: {},
});

let nodes = baseSchema.spec.nodes;

const headingSpec = nodes.get("heading");
if (headingSpec) {
  nodes = nodes.update("heading", { ...headingSpec, content: "(text | image | math_inline)*" });
}

for (const [name, spec] of Object.entries(tables)) {
  nodes = nodes.addBefore("code_block", name, spec as NodeSpec);
}

nodes = nodes.addBefore("image", "math_inline", {
  inline: true,
  group: "inline",
  atom: true,
  selectable: true,
  attrs: { tex: { default: "" } },
  parseDOM: [
    {
      tag: "span[data-math-inline]",
      getAttrs: (dom) => ({ tex: (dom as HTMLElement).getAttribute("data-tex") || "" }),
    },
  ],
  toDOM(node) {
    return ["span", { "data-math-inline": "", "data-tex": node.attrs.tex }, node.attrs.tex];
  },
});

nodes = nodes.addBefore("code_block", "math_block", {
  group: "block",
  atom: true,
  selectable: true,
  attrs: { tex: { default: "" } },
  parseDOM: [
    {
      tag: "div[data-math-block]",
      getAttrs: (dom) => ({ tex: (dom as HTMLElement).getAttribute("data-tex") || "" }),
    },
  ],
  toDOM(node) {
    return ["div", { "data-math-block": "", "data-tex": node.attrs.tex }, node.attrs.tex];
  },
});

export const schema = new Schema({ nodes, marks: baseSchema.spec.marks });
