/// <reference types="node" />
import assert from "node:assert/strict";
import test from "node:test";
import {
  encodeTreeDrag,
  parseTreeDrag,
  treeDragEntry,
  validateTreeDrop,
} from "../src/lib/treeDrag.ts";

void test("encodes and parses drag payloads", () => {
  const entry = treeDragEntry("/vault/notes/todo.md", false, "todo.md");
  assert.deepEqual(parseTreeDrag(encodeTreeDrag(entry)), entry);
  assert.equal(parseTreeDrag("not json"), null);
  assert.equal(parseTreeDrag(JSON.stringify({ path: "/a" })), null);
  assert.equal(
    parseTreeDrag(JSON.stringify({ path: "", name: "a", isFolder: false })),
    null,
  );
});

void test("moves notes and folders into another folder", () => {
  assert.deepEqual(
    validateTreeDrop(
      treeDragEntry("/vault/notes/todo.md", false),
      "/vault/archive",
      "/vault",
    ),
    { ok: true, destinationPath: "/vault/archive/todo.md" },
  );
  assert.deepEqual(
    validateTreeDrop(
      treeDragEntry("/vault/notes/projects", true),
      "/vault/archive",
      "/vault",
    ),
    { ok: true, destinationPath: "/vault/archive/projects" },
  );
  assert.deepEqual(
    validateTreeDrop(
      treeDragEntry("/vault/notes/todo.md", false),
      "/vault",
      "/vault",
    ),
    { ok: true, destinationPath: "/vault/todo.md" },
  );
});

void test("builds destinations with the target separator", () => {
  assert.deepEqual(
    validateTreeDrop(
      treeDragEntry("C:\\vault\\notes\\todo.md", false),
      "C:\\vault\\archive",
      "C:\\vault",
    ),
    { ok: true, destinationPath: "C:\\vault\\archive\\todo.md" },
  );
});

void test("rejects moving into the same parent", () => {
  const result = validateTreeDrop(
    treeDragEntry("/vault/notes/todo.md", false),
    "/vault/notes",
    "/vault",
  );
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.reason, "same-parent");
});

void test("rejects moving a folder into itself or a descendant", () => {
  const self = validateTreeDrop(
    treeDragEntry("/vault/notes", true),
    "/vault/notes",
    "/vault",
  );
  assert.equal(self.ok, false);
  if (!self.ok) assert.equal(self.reason, "self");

  const descendant = validateTreeDrop(
    treeDragEntry("/vault/notes", true),
    "/vault/notes/projects/2026",
    "/vault",
  );
  assert.equal(descendant.ok, false);
  if (!descendant.ok) assert.equal(descendant.reason, "descendant");
});

void test("rejects moving the root or leaving the workspace", () => {
  const root = validateTreeDrop(
    treeDragEntry("/vault", true),
    "/vault/archive",
    "/vault",
  );
  assert.equal(root.ok, false);
  if (!root.ok) assert.equal(root.reason, "root");

  const outside = validateTreeDrop(
    treeDragEntry("/vault/notes/todo.md", false),
    "/other",
    "/vault",
  );
  assert.equal(outside.ok, false);
  if (!outside.ok) assert.equal(outside.reason, "outside-root");

  const sibling = validateTreeDrop(
    treeDragEntry("/vault/notes/todo.md", false),
    "/vault-archive",
    "/vault",
  );
  assert.equal(sibling.ok, false);
  if (!sibling.ok) assert.equal(sibling.reason, "outside-root");
});

void test("compares Windows paths case-insensitively", () => {
  const sameParent = validateTreeDrop(
    treeDragEntry("C:\\Vault\\Notes\\todo.md", false),
    "c:\\vault\\notes",
    "C:\\Vault",
  );
  assert.equal(sameParent.ok, false);
  if (!sameParent.ok) assert.equal(sameParent.reason, "same-parent");

  const descendant = validateTreeDrop(
    treeDragEntry("C:\\Vault\\Notes", true),
    "c:\\VAULT\\notes\\daily",
    "C:\\Vault",
  );
  assert.equal(descendant.ok, false);
  if (!descendant.ok) assert.equal(descendant.reason, "descendant");
});
