/// <reference types="node" />
import assert from "node:assert/strict";
import test from "node:test";
import type { EditorView } from "@codemirror/view";
import {
  readVimPendingState,
  vimPendingOptions,
} from "../src/editor/vimPending.ts";

function fakeView(vim: unknown): EditorView {
  return { cm: { state: { vim } } } as unknown as EditorView;
}

void test("normal-mode g prefix lists g motions and chinuu tab bindings", () => {
  const options = vimPendingOptions("g", "normal");
  assert.ok(options.some((entry) => entry.key === "g"));
  assert.ok(
    options.some((entry) => entry.key === "t" && entry.command === "Next tab"),
  );
  assert.ok(options.some((entry) => entry.key === "T"));
  assert.ok(options.some((entry) => entry.key === "i"));
});

void test("visual-mode g prefix omits insert-command continuations", () => {
  const options = vimPendingOptions("g", "visual");
  assert.ok(options.some((entry) => entry.key === "g"));
  assert.ok(!options.some((entry) => entry.key === "i" || entry.key === "I"));
});

void test("z and bracket prefixes expose their available next keys", () => {
  assert.deepEqual(
    vimPendingOptions("z", "normal").map((entry) => entry.key),
    ["z", ".", "t", "<cr>", "b", "-"],
  );
  const bracket = vimPendingOptions("]", "normal");
  assert.deepEqual(
    bracket.map((entry) => entry.key),
    ["`", "'", "p", "<char>"],
  );
});

void test("operator prefixes expose motions and text objects", () => {
  const deleteOptions = vimPendingOptions("d", "normal");
  assert.ok(deleteOptions.some((entry) => entry.key === "d"));
  assert.ok(deleteOptions.some((entry) => entry.key === "w"));
  assert.ok(deleteOptions.some((entry) => entry.key === "i"));

  const inside = vimPendingOptions("di", "normal");
  assert.ok(inside.some((entry) => entry.key === "w"));
  assert.equal(
    inside.find((entry) => entry.key === "w")?.command,
    "Delete inside word",
  );
});

void test("visual-mode text object prefixes list text object keys", () => {
  const options = vimPendingOptions("i", "visual");
  assert.ok(options.some((entry) => entry.key === "w"));
  assert.ok(options.some((entry) => entry.key === "("));
});

void test("reads pending prefixes from Vim input state", () => {
  const pending = readVimPendingState(
    fakeView({
      insertMode: false,
      visualMode: false,
      inputState: {
        operator: null,
        operatorShortcut: undefined,
        operatorArgs: null,
        keyBuffer: ["g"],
      },
    }),
  );
  assert.equal(pending?.prefix, "g");
  assert.equal(pending?.mode, "normal");
  assert.ok(pending?.options.length);

  const visual = readVimPendingState(
    fakeView({
      insertMode: false,
      visualMode: true,
      inputState: {
        operator: null,
        operatorArgs: null,
        keyBuffer: ["i"],
      },
    }),
  );
  assert.equal(visual?.prefix, "i");
  assert.equal(visual?.mode, "visual");

  const operator = readVimPendingState(
    fakeView({
      insertMode: false,
      visualMode: false,
      inputState: {
        operator: "delete",
        operatorArgs: null,
        keyBuffer: [],
      },
    }),
  );
  assert.equal(operator?.prefix, "d");

  const operatorTextObject = readVimPendingState(
    fakeView({
      insertMode: false,
      visualMode: false,
      inputState: {
        operator: "delete",
        operatorArgs: null,
        keyBuffer: ["i"],
      },
    }),
  );
  assert.equal(operatorTextObject?.prefix, "di");

  assert.equal(
    readVimPendingState(
      fakeView({
        insertMode: true,
        visualMode: false,
        inputState: {
          operator: null,
          operatorArgs: null,
          keyBuffer: ["g"],
        },
      }),
    ),
    null,
  );
  assert.equal(
    readVimPendingState(
      fakeView({
        insertMode: false,
        visualMode: false,
        inputState: {
          operator: null,
          operatorArgs: null,
          keyBuffer: ["2"],
        },
      }),
    ),
    null,
  );
});
