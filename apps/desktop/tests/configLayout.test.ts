/// <reference types="node" />
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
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

interface WorkspaceCall {
  root: string;
  name: string;
}

interface SaveCall {
  path: string;
  content: string;
}

interface Mocks {
  openNote: (path: string) => Promise<{ content: string }>;
  createNote: (root: string, name: string) => Promise<{ path: string }>;
  saveNote: (path: string, content: string) => Promise<void>;
}

const calls = {
  create: [] as WorkspaceCall[],
  save: [] as SaveCall[],
};

const mocks: Mocks = {
  openNote: () => Promise.reject(new Error("No such file or directory")),
  createNote: (root, name) => {
    calls.create.push({ root, name });
    return Promise.resolve({ path: `${root}/${name}` });
  },
  saveNote: (path, content) => {
    calls.save.push({ path, content });
    return Promise.resolve();
  },
};
(globalThis as Record<string, unknown>).__configMocks = mocks;
(globalThis as Record<string, unknown>).$state = <T>(value: T): T => value;

function moduleUrl(source: string): string {
  return `data:text/javascript,${encodeURIComponent(source)}`;
}

const apiModule = `
export const createNote = (...args) => globalThis.__configMocks.createNote(...args);
export const openNote = (...args) => globalThis.__configMocks.openNote(...args);
export const saveNote = (...args) => globalThis.__configMocks.saveNote(...args);
export const formatChord = (value) => value;
export const parseLeader = (value) => value;
export const validateKeybindingOverride = (value) => ({ ok: true, value });
`;

const editorModule = `
export const builtinThemes = {
  chinuuDark: {},
  chinuuLight: {},
  tokyoNight: {},
  tokyoNightStorm: {},
  tokyoNightLight: {},
};
`;

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@chinuu/api") {
      return { url: moduleUrl(apiModule), shortCircuit: true };
    }
    if (specifier === "@chinuu/editor") {
      return { url: moduleUrl(editorModule), shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});

const configModule = await import("../src/lib/config.svelte.ts");

function layoutWithWidth(width: number) {
  return {
    zones: { left: ["git", "files"], right: [] },
    hiddenPanels: {},
    activePanels: { left: "git", right: null },
    widths: { left: width, right: 220 },
  };
}

async function flushWorkspaceSaves(): Promise<void> {
  for (let index = 0; index < 4; index += 1) {
    await new Promise<void>((resolve) => setImmediate(resolve));
  }
}

void test("layout changes do not create a missing workspace file", async () => {
  store.clear();
  calls.create.length = 0;
  calls.save.length = 0;
  mocks.openNote = () => Promise.reject(new Error("No such file or directory"));

  const loaded = await configModule.loadWorkspaceConfig("/notes/empty");
  assert.equal(loaded.status, "missing");

  const layout = layoutWithWidth(300);
  configModule.persistLayoutConfig(layout);
  await flushWorkspaceSaves();

  assert.equal(calls.create.length, 0);
  assert.equal(calls.save.length, 0);
  const stored = JSON.parse(store.get("chinuu.config.v1") ?? "{}") as {
    layout?: unknown;
  };
  assert.deepEqual(stored.layout, layout);
  assert.deepEqual(configModule.userConfig.layout, layout);

  configModule.setConfigValue("workspace", "appearance.theme", "chinuuLight");
  await flushWorkspaceSaves();

  assert.equal(calls.create.length, 1);
  assert.deepEqual(calls.create[0], {
    root: "/notes/empty",
    name: ".chinuu-workspace",
  });
  assert.equal(
    calls.save[0]?.path,
    configModule.workspaceConfigPath("/notes/empty"),
  );
  assert.match(calls.save[0]?.content ?? "", /"theme": "chinuuLight"/);

  calls.save.length = 0;
  const nextLayout = layoutWithWidth(320);
  configModule.persistLayoutConfig(nextLayout);
  await flushWorkspaceSaves();

  assert.equal(calls.save.length, 1);
  const saved = JSON.parse(calls.save[0]?.content ?? "{}") as {
    layout?: unknown;
  };
  assert.deepEqual(saved.layout, nextLayout);
});

void test("layout changes update an existing workspace file and user baseline", async () => {
  calls.create.length = 0;
  calls.save.length = 0;
  const workspacePath = configModule.workspaceConfigPath("/notes/existing");
  const existingLayout = layoutWithWidth(280);
  mocks.openNote = (path) => {
    if (path === workspacePath) {
      return Promise.resolve({
        content: JSON.stringify({ layout: existingLayout }),
      });
    }
    return Promise.reject(new Error("No such file or directory"));
  };

  const loaded = await configModule.loadWorkspaceConfig("/notes/existing");
  assert.equal(loaded.status, "loaded");
  assert.deepEqual(configModule.config.layout, existingLayout);

  const nextLayout = layoutWithWidth(340);
  configModule.persistLayoutConfig(nextLayout);
  await flushWorkspaceSaves();

  assert.equal(calls.create.length, 0);
  assert.equal(calls.save.length, 1);
  assert.equal(calls.save[0]?.path, workspacePath);
  const saved = JSON.parse(calls.save[0]?.content ?? "{}") as {
    layout?: unknown;
  };
  assert.deepEqual(saved.layout, nextLayout);
  const stored = JSON.parse(store.get("chinuu.config.v1") ?? "{}") as {
    layout?: unknown;
  };
  assert.deepEqual(stored.layout, nextLayout);
  assert.deepEqual(configModule.config.layout, nextLayout);
});
