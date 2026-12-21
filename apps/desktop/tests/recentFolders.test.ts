/// <reference types="node" />
import assert from "node:assert/strict";
import test from "node:test";

const store = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => store.clear(),
    key: (index: number) => [...store.keys()][index] ?? null,
    get length() {
      return store.size;
    },
  },
});

const {
  addRecentFolder,
  loadRecentFolders,
  removeRecentFolder,
  saveRecentFolders,
} = await import("../src/lib/recentFolders.ts");

void test("adds, orders, deduplicates, and limits recent folders", () => {
  store.clear();
  for (let index = 0; index < 10; index++) {
    addRecentFolder(`/notes/folder-${index}`);
  }
  const folders = loadRecentFolders();
  assert.equal(folders.length, 8);
  assert.equal(folders[0]?.path, "/notes/folder-9");
  assert.equal(folders[0]?.name, "folder-9");

  addRecentFolder("/notes/folder-3");
  const reordered = loadRecentFolders();
  assert.equal(reordered[0]?.path, "/notes/folder-3");
  assert.equal(
    reordered.filter((folder) => folder.path === "/notes/folder-3").length,
    1,
  );
});

void test("removes a recent folder and keeps saved folders", () => {
  store.clear();
  addRecentFolder("/notes/one");
  addRecentFolder("/notes/two");
  removeRecentFolder("/notes/one");
  assert.deepEqual(
    loadRecentFolders().map((folder) => folder.path),
    ["/notes/two"],
  );

  saveRecentFolders([
    { path: "/notes/three", name: "three", openedAt: 10 },
    { path: "C:\\Notes\\four", name: "four", openedAt: 20 },
  ]);
  assert.deepEqual(
    loadRecentFolders().map((folder) => folder.name),
    ["four", "three"],
  );
});

void test("ignores corrupt stored values", () => {
  store.set("chinuu.recentFolders.v1", "{not json");
  assert.deepEqual(loadRecentFolders(), []);
  store.set("chinuu.recentFolders.v1", JSON.stringify([{ path: 42 }]));
  assert.deepEqual(loadRecentFolders(), []);
});
