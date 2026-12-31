/// <reference types="node" />
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

const apiUrl = new URL(
  "../../../packages/chinuu-api/src/keybindings.ts",
  import.meta.url,
).href;

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@chinuu/api") {
      return { url: apiUrl, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});

const api = await import("@chinuu/api");
const { buildKeybindingOptions, formatPendingPrefix } =
  await import("../src/lib/keybindingOverlay.ts");

const resolution = api.resolveKeybindings(
  [
    {
      id: "save",
      command: "save",
      keys: "<leader>w",
      description: "Save the active note",
    },
    {
      id: "save-all",
      command: "save-all",
      keys: "<leader>wa",
      description: "Save all modified notes",
    },
    {
      id: "panel-only",
      command: "panel-only",
      keys: "<leader>p",
      scope: "panel",
    },
    {
      id: "visual-only",
      command: "visual-only",
      keys: "<leader>v",
      scope: "editor",
      modes: ["visual"],
    },
    {
      id: "disabled",
      command: "disabled",
      keys: "<leader>x",
      enabled: false,
    },
  ],
  [],
  { leader: "\\" },
);

const commands = new Map([
  ["save", { name: "Save", description: "Registry save description" }],
  ["save-all", { name: "Save all" }],
  ["panel-only", { name: "Panel only" }],
  ["visual-only", { name: "Visual only" }],
]);

const lookup = (id: string) => commands.get(id);
const pendingLeader = api.parseKeySequence("<leader>", "\\");
const pendingLeaderW = api.parseKeySequence("<leader>w", "\\");

void test("lists available next keys for a pending leader prefix", () => {
  const options = buildKeybindingOptions(
    resolution,
    pendingLeader,
    "editor",
    "normal",
    false,
    lookup,
  );
  assert.deepEqual(
    options.map((entry) => entry.key),
    ["w"],
  );
  const save = options.find((entry) => entry.key === "w");
  assert.equal(save?.command, "Save");
  assert.equal(save?.description, "Save the active note");
});

void test("groups longer bindings under their next key and prefers the complete one", () => {
  const options = buildKeybindingOptions(
    resolution,
    pendingLeaderW,
    "editor",
    "normal",
    false,
    lookup,
  );
  assert.deepEqual(options, [
    {
      key: "a",
      command: "Save all",
      description: "Save all modified notes",
    },
  ]);
});

void test("filters bindings by active scope and editor mode", () => {
  const panel = buildKeybindingOptions(
    resolution,
    pendingLeader,
    "panel",
    "normal",
    false,
    lookup,
  );
  assert.deepEqual(
    panel.map((entry) => entry.key),
    ["p", "w"],
  );

  const visual = buildKeybindingOptions(
    resolution,
    pendingLeader,
    "editor",
    "visual",
    false,
    lookup,
  );
  assert.ok(visual.some((entry) => entry.key === "v"));
  assert.ok(!visual.some((entry) => entry.key === "p"));
});

void test("excludes disabled bindings and falls back for unknown command names", () => {
  const options = buildKeybindingOptions(
    resolution,
    pendingLeader,
    "panel",
    "any",
    false,
    (id) => (id === "panel-only" ? undefined : lookup(id)),
  );
  assert.ok(!options.some((entry) => entry.key === "x"));
  const panelOnly = options.find((entry) => entry.key === "p");
  assert.equal(panelOnly?.command, "Panel Only");
  assert.equal(panelOnly?.description, undefined);
});

void test("formats the pending sequence using the configured leader", () => {
  assert.equal(formatPendingPrefix(pendingLeader, "\\"), "<leader>");
  assert.equal(formatPendingPrefix(pendingLeaderW, "\\"), "<leader>w");
});
