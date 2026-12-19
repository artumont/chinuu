/// <reference types="node" />
import assert from "node:assert/strict";
import test from "node:test";
import { EditorState } from "@codemirror/state";
import { insertionSpec } from "../src/editor/insertion.ts";

const insert = (
  doc: string,
  text: string,
  position?: number,
): { doc: string; selection: number } => {
  const state = EditorState.create({ doc });
  const next = state.update(insertionSpec(state, text, position)).state;
  return { doc: next.doc.toString(), selection: next.selection.main.head };
};

void test("insertionSpec inserts at a position and places the caret after it", () => {
  assert.deepEqual(insert("hello world", "!", 5), {
    doc: "hello! world",
    selection: 6,
  });
});

void test("insertionSpec clamps positions to the document", () => {
  assert.deepEqual(insert("abc", "X", -1), { doc: "Xabc", selection: 1 });
  assert.deepEqual(insert("abc", "X", 99), { doc: "abcX", selection: 4 });
});

void test("insertionSpec replaces the selection when no position is given", () => {
  const state = EditorState.create({
    doc: "abc",
    selection: { anchor: 1, head: 2 },
  });
  const next = state.update(insertionSpec(state, "X")).state;
  assert.equal(next.doc.toString(), "aXc");
  assert.equal(next.selection.main.head, 2);
});

void test("insertionSpec marks the transaction as a drop", () => {
  const state = EditorState.create({ doc: "a" });
  const spec = insertionSpec(state, "b", 1);
  assert.equal(spec.userEvent, "input.drop");
});
