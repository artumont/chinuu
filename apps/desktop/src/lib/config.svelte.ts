import { builtinThemes } from "@chinuu/editor";
import { createNote, openNote, saveNote } from "@chinuu/api";

export type ThemeSetting = keyof typeof builtinThemes;
export type ViewModeSetting = "live" | "reading";
export type SideZoneKey = "left" | "right";
export type ConfigScope = "user" | "workspace";

export const THEME_ORDER: readonly ThemeSetting[] = [
  "chinuuDark",
  "chinuuLight",
  "tokyoNight",
  "tokyoNightStorm",
  "tokyoNightLight",
];

export interface LayoutConfig {
  zones: {
    left: string[];
    right: string[];
  };
  hiddenPanels: Record<string, SideZoneKey>;
  activePanels: {
    left: string | null;
    right: string | null;
  };
  widths: {
    left: number;
    right: number;
  };
}

export interface ChinuuConfig {
  appearance: {
    theme: ThemeSetting;
  };
  editor: {
    defaultViewMode: ViewModeSetting;
    defaultFocusMode: boolean;
    defaultTypewriterMode: boolean;
    vimEnabled: boolean;
  };
  files: {
    autosave: {
      enabled: boolean;
    };
    confirmOnDelete: boolean;
    defaultNewNoteExtension: string;
  };
  layout: LayoutConfig;
  plugins: Record<string, unknown>;
}

export interface ConfigLayer {
  appearance?: {
    theme?: ThemeSetting;
  };
  editor?: {
    defaultViewMode?: ViewModeSetting;
    defaultFocusMode?: boolean;
    defaultTypewriterMode?: boolean;
    vimEnabled?: boolean;
  };
  files?: {
    autosave?: {
      enabled?: boolean;
    };
    confirmOnDelete?: boolean;
    defaultNewNoteExtension?: string;
  };
  layout?: {
    zones?: {
      left?: string[];
      right?: string[];
    };
    hiddenPanels?: Record<string, SideZoneKey>;
    activePanels?: {
      left?: string | null;
      right?: string | null;
    };
    widths?: {
      left?: number;
      right?: number;
    };
  };
  plugins?: Record<string, unknown>;
}

export type ConfigLeafPath =
  | "appearance.theme"
  | "editor.defaultViewMode"
  | "editor.defaultFocusMode"
  | "editor.defaultTypewriterMode"
  | "editor.vimEnabled"
  | "files.autosave.enabled"
  | "files.confirmOnDelete"
  | "files.defaultNewNoteExtension";

export const WORKSPACE_CONFIG_FILENAME = ".chinuu-workspace";
const USER_CONFIG_STORAGE_KEY = "chinuu.config.v1";
const LEGACY_THEME_STORAGE_KEY = "chinuu.theme";
const LEGACY_CONFIG_STORAGE_KEY = "chinuu.config";

export function defaultConfig(): ChinuuConfig {
  return {
    appearance: {
      theme: "chinuuDark",
    },
    editor: {
      defaultViewMode: "live",
      defaultFocusMode: false,
      defaultTypewriterMode: false,
      vimEnabled: true,
    },
    files: {
      autosave: {
        enabled: true,
      },
      confirmOnDelete: true,
      defaultNewNoteExtension: "md",
    },
    layout: {
      zones: {
        left: ["files", "git"],
        right: [],
      },
      hiddenPanels: {},
      activePanels: {
        left: "files",
        right: null,
      },
      widths: {
        left: 240,
        right: 240,
      },
    },
    plugins: {},
  };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isThemeSetting(value: unknown): value is ThemeSetting {
  return (
    typeof value === "string" &&
    Object.prototype.hasOwnProperty.call(builtinThemes, value)
  );
}

function cloneValue<T>(value: T): T {
  if (Array.isArray(value)) {
    const items = value as unknown[];
    // SAFETY: cloneValue preserves the array element types of the generic input.
    return items.map((item) => cloneValue(item)) as unknown as T;
  }
  if (isPlainObject(value)) {
    const copy: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      copy[key] = cloneValue(entry);
    }
    return copy as T;
  }
  return value;
}

function mergeObjects(
  base: Record<string, unknown>,
  override: Record<string, unknown>,
): Record<string, unknown> {
  const output = cloneValue(base);
  for (const [key, value] of Object.entries(override)) {
    if (value === undefined) continue;
    output[key] =
      isPlainObject(value) && isPlainObject(output[key])
        ? mergeObjects(output[key], value)
        : cloneValue(value);
  }
  return output;
}

/** Presence-wins deep merge: plain objects merge recursively, everything else replaces. */
export function mergeConfigLayers(...layers: unknown[]): ChinuuConfig {
  // SAFETY: Config layers are validated JSON objects over the JSON-shaped ChinuuConfig default.
  let result = cloneValue(defaultConfig()) as unknown as Record<
    string,
    unknown
  >;
  for (const layer of layers) {
    if (isPlainObject(layer)) result = mergeObjects(result, layer);
  }
  // SAFETY: mergeObjects only copies keys from validated ConfigLayer objects onto defaultConfig.
  return result as unknown as ChinuuConfig;
}

type ParseResult =
  { ok: true; layer: ConfigLayer } | { ok: false; error: string };

function fail(path: string, message: string): ParseResult {
  return { ok: false, error: `${path}: ${message}` };
}

function checkKeys(
  record: Record<string, unknown>,
  allowed: readonly string[],
  path: string,
): string | null {
  for (const key of Object.keys(record)) {
    if (!allowed.includes(key)) {
      return `unknown key "${path}.${key}"`;
    }
  }
  return null;
}

function parseStringArray(
  value: unknown,
  path: string,
): ParseResult | string[] {
  if (!Array.isArray(value)) return fail(path, "expected an array of strings");
  const items = value as unknown[];
  const strings: string[] = [];
  for (const item of items) {
    if (typeof item !== "string") return fail(path, "entries must be strings");
    strings.push(item);
  }
  return strings;
}

function parseConfigLayer(input: unknown): ParseResult {
  if (!isPlainObject(input)) {
    return fail("config", "expected a JSON object");
  }
  const topKeys = checkKeys(
    input,
    ["appearance", "editor", "files", "layout", "plugins", "version"],
    "",
  );
  if (topKeys) return { ok: false, error: topKeys };
  if (input.version !== undefined && typeof input.version !== "number") {
    return fail("version", "expected a number");
  }

  const layer: ConfigLayer = {};

  if (input.appearance !== undefined) {
    if (!isPlainObject(input.appearance)) {
      return fail("appearance", "expected an object");
    }
    const unknown = checkKeys(input.appearance, ["theme"], "appearance");
    if (unknown) return { ok: false, error: unknown };
    if (input.appearance.theme !== undefined) {
      if (!isThemeSetting(input.appearance.theme)) {
        return fail("appearance.theme", "unknown theme");
      }
      layer.appearance = { theme: input.appearance.theme };
    } else {
      layer.appearance = {};
    }
  }

  if (input.editor !== undefined) {
    if (!isPlainObject(input.editor)) {
      return fail("editor", "expected an object");
    }
    const unknown = checkKeys(
      input.editor,
      [
        "defaultViewMode",
        "defaultFocusMode",
        "defaultTypewriterMode",
        "vimEnabled",
      ],
      "editor",
    );
    if (unknown) return { ok: false, error: unknown };
    const editor: NonNullable<ConfigLayer["editor"]> = {};
    if (input.editor.defaultViewMode !== undefined) {
      if (
        input.editor.defaultViewMode !== "live" &&
        input.editor.defaultViewMode !== "reading"
      ) {
        return fail("editor.defaultViewMode", 'expected "live" or "reading"');
      }
      editor.defaultViewMode = input.editor.defaultViewMode;
    }
    for (const key of [
      "defaultFocusMode",
      "defaultTypewriterMode",
      "vimEnabled",
    ] as const) {
      const value = input.editor[key];
      if (value !== undefined) {
        if (typeof value !== "boolean") {
          return fail(`editor.${key}`, "expected a boolean");
        }
        editor[key] = value;
      }
    }
    layer.editor = editor;
  }

  if (input.files !== undefined) {
    if (!isPlainObject(input.files)) {
      return fail("files", "expected an object");
    }
    const unknown = checkKeys(
      input.files,
      ["autosave", "confirmOnDelete", "defaultNewNoteExtension"],
      "files",
    );
    if (unknown) return { ok: false, error: unknown };
    const files: NonNullable<ConfigLayer["files"]> = {};
    if (input.files.autosave !== undefined) {
      if (!isPlainObject(input.files.autosave)) {
        return fail("files.autosave", "expected an object");
      }
      const unknownAutosave = checkKeys(
        input.files.autosave,
        ["enabled"],
        "files.autosave",
      );
      if (unknownAutosave) return { ok: false, error: unknownAutosave };
      if (input.files.autosave.enabled !== undefined) {
        if (typeof input.files.autosave.enabled !== "boolean") {
          return fail("files.autosave.enabled", "expected a boolean");
        }
        files.autosave = { enabled: input.files.autosave.enabled };
      } else {
        files.autosave = {};
      }
    }
    if (input.files.confirmOnDelete !== undefined) {
      if (typeof input.files.confirmOnDelete !== "boolean") {
        return fail("files.confirmOnDelete", "expected a boolean");
      }
      files.confirmOnDelete = input.files.confirmOnDelete;
    }
    if (input.files.defaultNewNoteExtension !== undefined) {
      if (typeof input.files.defaultNewNoteExtension !== "string") {
        return fail("files.defaultNewNoteExtension", "expected a string");
      }
      files.defaultNewNoteExtension = input.files.defaultNewNoteExtension;
    }
    layer.files = files;
  }

  if (input.layout !== undefined) {
    if (!isPlainObject(input.layout)) {
      return fail("layout", "expected an object");
    }
    const unknown = checkKeys(
      input.layout,
      ["zones", "hiddenPanels", "activePanels", "widths"],
      "layout",
    );
    if (unknown) return { ok: false, error: unknown };
    const layout: NonNullable<ConfigLayer["layout"]> = {};

    if (input.layout.zones !== undefined) {
      if (!isPlainObject(input.layout.zones)) {
        return fail("layout.zones", "expected an object");
      }
      const unknownZones = checkKeys(
        input.layout.zones,
        ["left", "right"],
        "layout.zones",
      );
      if (unknownZones) return { ok: false, error: unknownZones };
      const zones: NonNullable<ConfigLayer["layout"]>["zones"] = {};
      for (const side of ["left", "right"] as const) {
        const value = input.layout.zones[side];
        if (value !== undefined) {
          const parsed = parseStringArray(value, `layout.zones.${side}`);
          if (typeof parsed !== "object" || !Array.isArray(parsed)) {
            return parsed;
          }
          zones[side] = parsed;
        }
      }
      layout.zones = zones;
    }

    if (input.layout.hiddenPanels !== undefined) {
      if (!isPlainObject(input.layout.hiddenPanels)) {
        return fail("layout.hiddenPanels", "expected an object");
      }
      const hiddenPanels: Record<string, SideZoneKey> = {};
      for (const [panelId, zoneId] of Object.entries(
        input.layout.hiddenPanels,
      )) {
        if (zoneId !== "left" && zoneId !== "right") {
          return fail(
            `layout.hiddenPanels.${panelId}`,
            'expected "left" or "right"',
          );
        }
        hiddenPanels[panelId] = zoneId;
      }
      layout.hiddenPanels = hiddenPanels;
    }

    if (input.layout.activePanels !== undefined) {
      if (!isPlainObject(input.layout.activePanels)) {
        return fail("layout.activePanels", "expected an object");
      }
      const unknownActive = checkKeys(
        input.layout.activePanels,
        ["left", "right"],
        "layout.activePanels",
      );
      if (unknownActive) return { ok: false, error: unknownActive };
      const activePanels: NonNullable<ConfigLayer["layout"]>["activePanels"] =
        {};
      for (const side of ["left", "right"] as const) {
        const value = input.layout.activePanels[side];
        if (value !== undefined) {
          if (value !== null && typeof value !== "string") {
            return fail(
              `layout.activePanels.${side}`,
              "expected a string or null",
            );
          }
          activePanels[side] = value;
        }
      }
      layout.activePanels = activePanels;
    }

    if (input.layout.widths !== undefined) {
      if (!isPlainObject(input.layout.widths)) {
        return fail("layout.widths", "expected an object");
      }
      const unknownWidths = checkKeys(
        input.layout.widths,
        ["left", "right"],
        "layout.widths",
      );
      if (unknownWidths) return { ok: false, error: unknownWidths };
      const widths: NonNullable<ConfigLayer["layout"]>["widths"] = {};
      for (const side of ["left", "right"] as const) {
        const value = input.layout.widths[side];
        if (value !== undefined) {
          if (typeof value !== "number" || !Number.isFinite(value)) {
            return fail(`layout.widths.${side}`, "expected a finite number");
          }
          widths[side] = value;
        }
      }
      layout.widths = widths;
    }

    layer.layout = layout;
  }

  if (input.plugins !== undefined) {
    if (!isPlainObject(input.plugins)) {
      return fail("plugins", "expected an object");
    }
    layer.plugins = cloneValue(input.plugins);
  }

  return { ok: true, layer };
}

function persistUserLayer(layer: ConfigLayer): void {
  try {
    localStorage.setItem(USER_CONFIG_STORAGE_KEY, JSON.stringify(layer));
  } catch {
    // localStorage unavailable; the values still apply for this session.
  }
}

function loadUserLayer(): ConfigLayer {
  let layer: ConfigLayer = {};
  let parsedExisting = false;
  try {
    const stored = localStorage.getItem(USER_CONFIG_STORAGE_KEY);
    if (stored) {
      parsedExisting = true;
      const parsed: unknown = JSON.parse(stored);
      const result = parseConfigLayer(parsed);
      if (result.ok) {
        layer = result.layer;
      }
    }
  } catch {
    // Corrupt user config falls back to defaults and legacy migrations.
  }

  let migrated = false;
  try {
    if (layer.appearance?.theme === undefined) {
      const oldTheme = localStorage.getItem(LEGACY_THEME_STORAGE_KEY);
      if (oldTheme !== null && isThemeSetting(oldTheme)) {
        layer.appearance = { ...layer.appearance, theme: oldTheme };
        migrated = true;
      }
      localStorage.removeItem(LEGACY_THEME_STORAGE_KEY);
    }
    if (layer.files?.autosave?.enabled === undefined) {
      const legacy = localStorage.getItem(LEGACY_CONFIG_STORAGE_KEY);
      if (legacy) {
        try {
          const parsed: unknown = JSON.parse(legacy);
          if (isPlainObject(parsed) && isPlainObject(parsed.autosave)) {
            const enabled = parsed.autosave.enabled;
            if (typeof enabled === "boolean") {
              layer.files = {
                ...layer.files,
                autosave: { ...layer.files?.autosave, enabled },
              };
              migrated = true;
            }
          }
        } catch {
          // Ignore malformed legacy store.
        }
        localStorage.removeItem(LEGACY_CONFIG_STORAGE_KEY);
      }
    }
  } catch {
    // localStorage unavailable; migrations are best-effort.
  }

  if (migrated || !parsedExisting) {
    const hasValues = Object.keys(layer).length > 0;
    if (migrated || hasValues) {
      // Persist migrations immediately; an empty fresh baseline is not written
      // until the user changes a setting.
      persistUserLayer(layer);
    }
  }
  return layer;
}

const userLayer: ConfigLayer = loadUserLayer();
let workspaceLayer: ConfigLayer = {};
let workspaceFileExists = false;
let workspaceWritable = false;
let workspaceOperation = 0;

export const config = $state<ChinuuConfig>(defaultConfig());
/** Defaults plus user overrides, ignoring any workspace layer. */
export const userConfig = $state<ChinuuConfig>(defaultConfig());
export const workspaceState = $state<{ root: string | null }>({ root: null });
export const configErrorState = $state<{
  current: { id: number; message: string } | null;
}>({ current: null });

function notifyConfigError(message: string): void {
  configErrorState.current = {
    id: (configErrorState.current?.id ?? 0) + 1,
    message,
  };
}

function rebuildEffective(): void {
  const nextUser = mergeConfigLayers(userLayer);
  const nextEffective = mergeConfigLayers(userLayer, workspaceLayer);
  assignConfig(userConfig, nextUser);
  assignConfig(config, nextEffective);
}

function assignConfig(target: ChinuuConfig, next: ChinuuConfig): void {
  target.appearance = next.appearance;
  target.editor = next.editor;
  target.files = next.files;
  target.layout = next.layout;
  target.plugins = next.plugins;
}

rebuildEffective();

function setNestedValue(
  layer: ConfigLayer,
  path: ConfigLeafPath,
  value: unknown,
): void {
  const parts = path.split(".");
  let cursor = layer as Record<string, unknown>;
  for (let index = 0; index < parts.length - 1; index += 1) {
    const part = parts[index];
    if (!isPlainObject(cursor[part])) {
      cursor[part] = {};
    }
    cursor = cursor[part] as Record<string, unknown>;
  }
  cursor[parts[parts.length - 1]] = value;
}

export function setConfigValue(
  scope: ConfigScope,
  path: ConfigLeafPath,
  value: unknown,
): void {
  if (scope === "workspace") {
    if (workspaceState.root === null) return;
    setNestedValue(workspaceLayer, path, value);
    rebuildEffective();
    scheduleWorkspaceSave();
    return;
  }
  setNestedValue(userLayer, path, value);
  rebuildEffective();
  persistUserLayer(userLayer);
}

export function persistLayoutConfig(layoutConfig: LayoutConfig): void {
  const snapshot = cloneValue(layoutConfig);
  if (workspaceState.root !== null) {
    workspaceLayer.layout = snapshot;
    rebuildEffective();
    scheduleWorkspaceSave();
    return;
  }
  userLayer.layout = snapshot;
  rebuildEffective();
  persistUserLayer(userLayer);
}

export function workspaceConfigPath(root: string): string {
  const separator = root.includes("\\") && !root.includes("/") ? "\\" : "/";
  const trimmed = root.replace(/[\\/]+$/, "");
  return `${trimmed}${separator}${WORKSPACE_CONFIG_FILENAME}`;
}

function formatConfigError(error: unknown): string {
  if (typeof error === "object" && error !== null && "message" in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string") return message;
  }
  return String(error);
}

function isMissingWorkspaceError(error: unknown): boolean {
  const message = formatConfigError(error).toLowerCase();
  return (
    message.includes("no such file") ||
    message.includes("not found") ||
    message.includes("does not exist") ||
    message.includes("os error 2") ||
    message.includes("cannot find") ||
    message.includes("missing")
  );
}

export interface WorkspaceLoadResult {
  status: "loaded" | "missing" | "invalid" | "error" | "stale";
  error?: string;
}

export async function loadWorkspaceConfig(
  root: string,
): Promise<WorkspaceLoadResult> {
  const operation = ++workspaceOperation;
  const path = workspaceConfigPath(root);
  try {
    const note = await openNote(path);
    if (operation !== workspaceOperation) return { status: "stale" };
    workspaceState.root = root;
    workspaceFileExists = true;
    workspaceWritable = true;
    let parsed: unknown;
    try {
      parsed = JSON.parse(note.content);
    } catch (error) {
      workspaceWritable = false;
      workspaceLayer = {};
      rebuildEffective();
      const message = `Invalid ${WORKSPACE_CONFIG_FILENAME} JSON (${formatConfigError(error)}). Using user settings instead.`;
      notifyConfigError(message);
      return { status: "invalid", error: message };
    }
    const result = parseConfigLayer(parsed);
    if (!result.ok) {
      workspaceWritable = false;
      workspaceLayer = {};
      rebuildEffective();
      const message = `Invalid ${WORKSPACE_CONFIG_FILENAME} (${result.error}). Using user settings instead.`;
      notifyConfigError(message);
      return { status: "invalid", error: message };
    }
    workspaceLayer = result.layer;
    rebuildEffective();
    return { status: "loaded" };
  } catch (error) {
    if (operation !== workspaceOperation) return { status: "stale" };
    workspaceState.root = root;
    workspaceLayer = {};
    rebuildEffective();
    if (isMissingWorkspaceError(error)) {
      workspaceFileExists = false;
      workspaceWritable = true;
      return { status: "missing" };
    }
    workspaceFileExists = false;
    workspaceWritable = false;
    const message = `Could not read ${WORKSPACE_CONFIG_FILENAME}: ${formatConfigError(error)}. Using user settings instead.`;
    notifyConfigError(message);
    return { status: "error", error: message };
  }
}

async function writeWorkspaceFile(
  root: string,
  content: string,
): Promise<void> {
  const path = workspaceConfigPath(root);
  if (workspaceFileExists) {
    try {
      await saveNote(path, content);
      return;
    } catch {
      workspaceFileExists = false;
    }
  }
  try {
    const created = await createNote(root, WORKSPACE_CONFIG_FILENAME);
    workspaceFileExists = true;
    await saveNote(created.path, content);
  } catch (createError) {
    // The file may already exist (created externally or a prior partial write).
    try {
      await saveNote(path, content);
      workspaceFileExists = true;
    } catch {
      throw createError;
    }
  }
}

let workspaceSaveRunning = false;
let workspaceSavePending = false;

function scheduleWorkspaceSave(): void {
  if (workspaceState.root === null || !workspaceWritable) return;
  workspaceSavePending = true;
  if (workspaceSaveRunning) return;
  workspaceSaveRunning = true;
  void pumpWorkspaceSaves();
}

async function pumpWorkspaceSaves(): Promise<void> {
  try {
    while (workspaceSavePending) {
      workspaceSavePending = false;
      const root = workspaceState.root;
      if (root === null || !workspaceWritable) continue;
      const content = `${JSON.stringify(workspaceLayer, null, 2)}\n`;
      try {
        await writeWorkspaceFile(root, content);
      } catch (error) {
        notifyConfigError(
          `Could not save ${WORKSPACE_CONFIG_FILENAME}: ${formatConfigError(error)}`,
        );
      }
    }
  } finally {
    workspaceSaveRunning = false;
  }
}
