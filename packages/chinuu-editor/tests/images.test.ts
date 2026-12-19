/// <reference types="node" />
import assert from "node:assert/strict";
import test from "node:test";
import { GFM, parser } from "@lezer/markdown";
import { imagesFeature } from "../src/features/images.ts";
import { wikiLinksFeature } from "../src/features/wikiLinks.ts";

const markdownParser = parser.configure([
  GFM,
  imagesFeature.markdown!,
  wikiLinksFeature.markdown!,
]);

const nodesIn = (doc: string): { name: string; text: string }[] => {
  const nodes: { name: string; text: string }[] = [];
  markdownParser.parse(doc).iterate({
    enter(node) {
      if (node.name === "Document" || node.name === "Paragraph") return;
      nodes.push({
        name: node.name,
        text: doc.slice(node.from, node.to),
      });
    },
  });
  return nodes;
};

void test("wiki image embeds parse as WikiImage nodes", () => {
  assert.deepEqual(nodesIn("![[img-bent_rows.jpg]]"), [
    { name: "WikiImage", text: "![[img-bent_rows.jpg]]" },
  ]);
  assert.deepEqual(nodesIn("![[media/img-bent_rows.jpg|Alt text]]"), [
    { name: "WikiImage", text: "![[media/img-bent_rows.jpg|Alt text]]" },
  ]);
});

void test("markdown image embeds still parse as Image nodes", () => {
  assert.equal(nodesIn("![alt](./img.png)")[0]?.name, "Image");
});

void test("wiki links still parse beside wiki image embeds", () => {
  assert.deepEqual(nodesIn("[[another-note]]"), [
    { name: "WikiLink", text: "[[another-note]]" },
  ]);
});

void test("malformed wiki image embeds do not become WikiImage nodes", () => {
  assert.notEqual(nodesIn("![[a]b]]")[0]?.name, "WikiImage");
  assert.notEqual(nodesIn("![[a\nb]]")[0]?.name, "WikiImage");
});

void test("both image node kinds have decoration rules", () => {
  const rules = imagesFeature.rules ?? [];
  assert.ok(rules.some((rule) => rule.nodes.includes("Image")));
  assert.ok(rules.some((rule) => rule.nodes.includes("WikiImage")));
});
