import {
  executeCommand,
  getCommand,
  nextMatch,
  resolveKeybindings,
  type KeybindingDefinition,
  type KeybindingLayer,
  type KeybindingResolution,
  type KeyMode,
  type KeyScope,
  type KeySequence,
  type ParsedKeybinding,
} from "@chinuu/api";
import {
  config,
  keybindingLayerState,
  userConfig,
  type ConfigScope,
} from "./config.svelte.ts";
import {
  buildKeybindingOptions,
  formatPendingPrefix,
  type WhichKeyOption,
} from "./keybindingOverlay";

/** Built-in bindings keyed by the app command id that each binding runs. */
export const DEFAULT_KEYBINDINGS: readonly KeybindingDefinition[] = [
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
    id: "close-tab",
    command: "close-tab",
    keys: "<leader>c",
    description: "Close the active tab",
  },
  {
    id: "next-tab",
    command: "next-tab",
    keys: "<leader>l",
    description: "Switch to the next editor tab",
  },
  {
    id: "previous-tab",
    command: "previous-tab",
    keys: "<leader>h",
    description: "Switch to the previous editor tab",
  },
  {
    id: "focus-files",
    command: "focus-files",
    keys: "<leader>e",
    description: "Focus the file tree",
  },
  {
    id: "focus-git",
    command: "focus-git",
    keys: "<leader>g",
    description: "Focus the Git panel",
  },
  {
    id: "toggle-file-manager",
    command: "toggle-file-manager",
    keys: "<leader>m",
    description: "Toggle file manager mode",
  },
  {
    id: "refresh-folder",
    command: "refresh-folder",
    keys: "<leader>r",
    description: "Refresh the file tree and Git status",
  },
  {
    id: "open-settings",
    command: "open-settings",
    keys: "<leader>.",
    description: "Open the settings tab",
  },
  {
    id: "toggle-reading-view",
    command: "toggle-reading-view",
    keys: "<leader>v",
    description: "Switch between live editing and reading view",
  },
];

function keybindingLayers(scope: ConfigScope): KeybindingLayer[] {
  const userLayer: KeybindingLayer = {
    source: "user",
    overrides: keybindingLayerState.user.bindings,
  };
  if (scope === "user") return [userLayer];
  return [
    userLayer,
    { source: "workspace", overrides: keybindingLayerState.workspace.bindings },
  ];
}

/**
 * Resolve the effective bindings for a settings scope. User scope ignores
 * workspace overrides so the settings editor shows what that layer controls.
 */
export function resolveKeybindingsForScope(
  scope: ConfigScope,
): KeybindingResolution {
  const leader =
    scope === "workspace"
      ? config.keybindings.leader
      : userConfig.keybindings.leader;
  return resolveKeybindings(DEFAULT_KEYBINDINGS, keybindingLayers(scope), {
    leader,
  });
}

/** Resolve the bindings the live shell uses, including workspace overrides. */
export function resolveCurrentKeybindings(): KeybindingResolution {
  return resolveKeybindingsForScope("workspace");
}

let suspendCount = 0;

/**
 * Suspend the global chord engine while a settings capture widget is active.
 * Returns a release callback; calling it more than once is a no-op.
 */
export function suspendKeybindingEngine(): () => void {
  suspendCount += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    suspendCount = Math.max(0, suspendCount - 1);
  };
}

export function isKeybindingEngineSuspended(): boolean {
  return suspendCount > 0;
}

export interface PendingKeybindingState {
  /** Normalized chords already entered. */
  sequence: KeySequence;
  /** Human-readable formatting of `sequence`. */
  prefix: string;
  /** Binding that completes the sequence but is waiting for a longer match. */
  complete: ParsedKeybinding | null;
  scope: KeyScope;
  mode: KeyMode;
  /** Bindings reachable by pressing one more key in the active scope/mode. */
  options: WhichKeyOption[];
}

export interface KeybindingRuntimeCallbacks {
  /** True while a modal surface owns the keyboard (palette, context menu). */
  isBlocked: () => boolean;
  /** True when keyboard focus is in a text entry surface. */
  isTextEntry: (target: EventTarget | null) => boolean;
  /** Active editor mode, or `any` when not in an editor context. */
  getEditorMode: () => KeyMode;
  /** Active shell scope (global, editor, panel, files, manager, settings). */
  getScope: () => KeyScope;
  /** True while a settings capture widget wants the event stream. */
  isCapturing: () => boolean;
  /** Called with the pending state when a chord becomes pending, null when cleared. */
  onPendingChange: (pending: PendingKeybindingState | null) => void;
  /** Called when a bound command throws. */
  onError: (error: unknown) => void;
}

export interface KeybindingRuntimeController {
  clearPending: () => void;
  isPending: () => boolean;
  destroy: () => void;
}

const MODIFIER_ONLY_KEYS = new Set([
  "Shift",
  "Control",
  "Alt",
  "Meta",
  "AltGraph",
  "CapsLock",
  "NumLock",
  "ScrollLock",
]);

function stopEvent(event: KeyboardEvent): void {
  event.preventDefault();
  event.stopPropagation();
  event.stopImmediatePropagation();
}

/**
 * Install the capture-phase chord engine on `window`.
 *
 * Sequences are resolved through the immutable layer snapshots in config, so
 * user and workspace overrides apply as soon as they are saved. Prefixes are
 * swallowed so the editor never sees half a chord; complete bindings wait for
 * a longer extension only until the configured timeout elapses.
 */
export function installKeybindingRuntime(
  callbacks: KeybindingRuntimeCallbacks,
): KeybindingRuntimeController {
  let pendingSequence: KeySequence = [];
  let pendingComplete: ParsedKeybinding | null = null;
  let pendingTimer: ReturnType<typeof setTimeout> | null = null;
  let destroyed = false;

  function clearTimer(): void {
    if (pendingTimer !== null) {
      clearTimeout(pendingTimer);
      pendingTimer = null;
    }
  }

  function clearPending(): void {
    const hadPending =
      pendingSequence.length > 0 ||
      pendingComplete !== null ||
      pendingTimer !== null;
    pendingSequence = [];
    pendingComplete = null;
    clearTimer();
    if (hadPending) callbacks.onPendingChange(null);
  }

  async function runBinding(binding: ParsedKeybinding): Promise<void> {
    try {
      await executeCommand(binding.command, {
        commandId: binding.command,
        source: "keybinding",
        scope: binding.scope,
        args: { ...binding.args },
      });
    } catch (error) {
      callbacks.onError(error);
    }
  }

  function schedulePending(
    sequence: KeySequence,
    complete: ParsedKeybinding | undefined,
    timeoutMs: number,
    resolution: KeybindingResolution,
    scope: KeyScope,
    mode: KeyMode,
    inTextInput: boolean,
  ): void {
    clearTimer();
    pendingSequence = sequence;
    pendingComplete = complete ?? null;
    callbacks.onPendingChange({
      sequence,
      prefix: formatPendingPrefix(sequence, config.keybindings.leader),
      complete: pendingComplete,
      scope,
      mode,
      options: buildKeybindingOptions(
        resolution,
        sequence,
        scope,
        mode,
        inTextInput,
        (id) => getCommand(id),
      ),
    });
    pendingTimer = setTimeout(() => {
      pendingTimer = null;
      const completeBinding = pendingComplete;
      pendingSequence = [];
      pendingComplete = null;
      callbacks.onPendingChange(null);
      if (completeBinding !== null) {
        void runBinding(completeBinding);
      }
    }, timeoutMs);
  }

  function handleKeydown(event: KeyboardEvent): void {
    if (destroyed) return;
    if (
      callbacks.isBlocked() ||
      callbacks.isCapturing() ||
      isKeybindingEngineSuspended()
    ) {
      clearPending();
      return;
    }
    if (event.isComposing || event.repeat) return;
    if (MODIFIER_ONLY_KEYS.has(event.key)) return;

    const resolution = resolveCurrentKeybindings();
    const scope = callbacks.getScope();
    const mode = callbacks.getEditorMode();
    const inTextInput = callbacks.isTextEntry(event.target);
    const result = nextMatch(
      resolution.bindings,
      pendingSequence,
      event,
      scope,
      mode,
      { inTextInput },
    );

    if (result.kind === "none") {
      if (pendingSequence.length > 0 || pendingTimer !== null) clearPending();
      return;
    }

    stopEvent(event);

    if (result.kind === "execute") {
      clearPending();
      void runBinding(result.binding);
      return;
    }

    const timeoutMs =
      result.complete?.timeoutMs ?? config.keybindings.timeoutMs;
    schedulePending(
      result.sequence,
      result.complete,
      timeoutMs,
      resolution,
      scope,
      mode,
      inTextInput,
    );
  }

  function handleBlur(): void {
    clearPending();
  }

  function handlePointerDown(): void {
    clearPending();
  }

  window.addEventListener("keydown", handleKeydown, { capture: true });
  window.addEventListener("blur", handleBlur);
  window.addEventListener("pointerdown", handlePointerDown, { capture: true });

  return {
    clearPending,
    isPending: () => pendingSequence.length > 0 || pendingComplete !== null,
    destroy: () => {
      if (destroyed) return;
      destroyed = true;
      clearTimer();
      pendingSequence = [];
      pendingComplete = null;
      window.removeEventListener("keydown", handleKeydown, { capture: true });
      window.removeEventListener("blur", handleBlur);
      window.removeEventListener("pointerdown", handlePointerDown, {
        capture: true,
      });
    },
  };
}
