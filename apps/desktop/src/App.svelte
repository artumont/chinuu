<script lang="ts">
  import type { EditorState } from "@codemirror/state";
  import { onMount, tick } from "svelte";
  import { convertFileSrc } from "@tauri-apps/api/core";
  import { getCurrentWebview } from "@tauri-apps/api/webview";
  import { getCurrentWindow } from "@tauri-apps/api/window";
  import { confirm, message, open } from "@tauri-apps/plugin-dialog";
  import {
    readText as readClipboardText,
    writeText as writeClipboardText,
  } from "@tauri-apps/plugin-clipboard-manager";
  import {
    commitChanges,
    copyNote,
    createFolder,
    createNote,
    deletePermanently,
    discardChanges,
    fileMetadata,
    folderExists,
    getMetadataFields,
    gitPushState,
    gitStatus,
    importMedia,
    indexFolder,
    moveFolder,
    moveNote,
    NOTE_COLORS,
    openDevtools,
    openExternalUrl,
    openNote,
    pushChanges,
    renameFolder,
    renameNote,
    saveNote,
    stagePaths,
    trashPath,
    unstagePaths,
    type ChinuuError,
    type ChinuuFile,
    type ChinuuFsIndex,
    type GitPushState,
    type GitStatusEntry,
    type KeyMode,
    type KeyScope,
  } from "@chinuu/api";
  import {
    builtinThemes,
    initEditor,
    tauriImageResolver,
    type ChinuuTheme,
    type EditorHandle,
    type EditorPendingKeys,
  } from "@chinuu/editor";
  import { iconClose } from "./icons/ui";
  import { NOTE_ICON_IDS } from "./icons/noteIcons";
  import packageJson from "../package.json";
  import "./lib/panels";
  import {
    layout,
    SIDE_ZONE_KEYBOARD_STEP,
    type ZoneId,
  } from "./lib/layout.svelte.ts";
  import Sidebar from "./lib/Sidebar.svelte";
  import MenuBar, { type MenuBarMenu } from "./lib/MenuBar.svelte";
  import CommandPalette from "./lib/CommandPalette.svelte";
  import ContextMenu from "./lib/ContextMenu.svelte";
  import StartScreen from "./lib/StartScreen.svelte";
  import {
    contextMenu,
    openContextMenu,
    type ContextMenuItem,
  } from "./lib/contextMenu.svelte.ts";
  import { registerAppCommands } from "./lib/appCommands";
  import {
    installPanelFocus,
    isPanelFocusChord,
    PANEL_FOCUS_OPTIONS,
    PANEL_FOCUS_PREFIX,
  } from "./lib/panelFocus";
  import {
    installKeybindingRuntime,
    isKeybindingEngineSuspended,
    type KeybindingRuntimeController,
    type PendingKeybindingState,
  } from "./lib/keybindingRuntime";
  import WhichKeyOverlay from "./lib/WhichKeyOverlay.svelte";
  import type { WhichKeyState } from "./lib/keybindingOverlay";
  import { buildFolderTree, findFileByPath } from "./lib/tree";
  import { treeDragEntry, validateTreeDrop } from "./lib/treeDrag";
  import { resolveNoteImagePath } from "./lib/noteImages";
  import {
    decodeMarkdownPath,
    dropPointToCss,
    formatFileReference,
    formatImageEmbed,
    noteReferencePath,
    shouldImportImage,
    type DropPoint,
  } from "./lib/noteDrop";
  import { isImageFile } from "./lib/noteMeta";
  import {
    addRecentFolder,
    loadRecentFolders,
    removeRecentFolder,
    saveRecentFolders,
    type RecentFolder,
  } from "./lib/recentFolders";
  import { ICON_COLOR_NAMES, iconPaletteFor } from "./lib/iconColors";
  import {
    config,
    configErrorState,
    loadWorkspaceConfig,
  } from "./lib/config.svelte.ts";
  import SettingsTab from "./lib/SettingsTab.svelte";
  import NoteMetadataModal from "./lib/NoteMetadataModal.svelte";

  const AUTOSAVE_DELAY_MS = 800;
  const SETTINGS_TAB_ID = "__chinuu_settings__";
  const PANEL_G_OPTIONS = [
    {
      key: "g",
      command: "Go to first item",
      description: "Select the first item in the focused panel",
    },
  ] as const;

  interface NoteTab {
    kind: "note";
    file: ChinuuFile;
    savedContent: string;
    dirty: boolean;
  }

  interface ImageTab {
    kind: "image";
    file: ChinuuFile;
    src: string;
  }

  interface SettingsTabEntry {
    kind: "settings";
  }

  type EditorTab = NoteTab | ImageTab | SettingsTabEntry;

  function tabId(tab: EditorTab): string {
    return tab.kind === "settings" ? SETTINGS_TAB_ID : tab.file.path;
  }

  const activeTheme = $derived(builtinThemes[config.appearance.theme]);
  let fsIndex = $state<ChinuuFsIndex | null>(null);
  const folderTree = $derived(fsIndex ? buildFolderTree(fsIndex) : null);
  let tabs = $state<EditorTab[]>([]);
  let activeTabId = $state<string | null>(null);
  const activeTab = $derived(
    activeTabId === null
      ? null
      : (tabs.find((tab) => tabId(tab) === activeTabId) ?? null),
  );
  const activeNoteTab = $derived(activeTab?.kind === "note" ? activeTab : null);
  const activeImageTab = $derived(
    activeTab?.kind === "image" ? activeTab : null,
  );
  const settingsActive = $derived(activeTab?.kind === "settings");
  const activeFile = $derived(
    activeNoteTab?.file ?? activeImageTab?.file ?? null,
  );
  const dirty = $derived(activeNoteTab?.dirty ?? false);
  let errorMessage = $state<string | null>(null);
  let gitEntries = $state<GitStatusEntry[] | null>(null);
  let gitPushInfo = $state<GitPushState | null>(null);
  let recentFolders = $state<RecentFolder[]>([]);
  let gitNoRepo = $state(false);
  let gitLoading = $state(false);
  let editorPane = $state<HTMLDivElement | null>(null);
  let imagePane = $state<HTMLDivElement | null>(null);
  let dropTargetActive = $state(false);

  type FocusTarget = { kind: "panel"; panelId: string } | { kind: "editor" };

  let focusedPanelId = $state<string | null>(layout.firstSidePanelId());
  let paletteOpen = $state(false);
  let metadataModalPath = $state<string | null>(null);
  let keybindingRuntime: KeybindingRuntimeController | null = null;
  let keybindingPending = $state<PendingKeybindingState | null>(null);
  let editorPending = $state<EditorPendingKeys | null>(null);
  let panelFocusArmed = $state(false);
  let pendingG = $state(false);
  let settingsTab = $state<{
    showAppearance: () => void;
    showKeybindings: () => void;
  } | null>(null);
  let readingMode = $state(config.editor.defaultViewMode === "reading");
  let startScreen = $state<{
    selectNext: () => void;
    selectPrevious: () => void;
    enterSelection: () => void;
  } | null>(null);

  let editor: EditorHandle | null = null;
  let editorVimMode = "normal";
  // Non-reactive cache deliberately outside Svelte state: tabs only read it on
  // switch/close, and cursor restoration must survive tab removal.
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  const editorStates = new Map<string, EditorState>();
  let imageNotePath: string | null = null;
  let stateEpoch = 0;
  let workspaceEpoch = 0;
  let autosaveSuppressed = 0;
  let gitEpoch = 0;
  let lastGitSyncKey: string | null = null;
  const panelFocus = installPanelFocus({
    isBlocked: isKeyboardBlocked,
    isEditorTyping: () =>
      editorVimMode === "insert" || editorVimMode === "replace",
    onPrefixChange: (armed) => {
      panelFocusArmed = armed;
      if (armed) pendingG = false;
    },
    focusLeft,
    focusRight,
    focusEditor,
    cyclePanelFocus,
  });
  const whichKey = $derived.by((): WhichKeyState | null => {
    if (paletteOpen || contextMenu.open || metadataModalPath !== null) {
      return null;
    }
    if (panelFocusArmed) {
      return { prefix: PANEL_FOCUS_PREFIX, options: PANEL_FOCUS_OPTIONS };
    }
    if (keybindingPending !== null) {
      return {
        prefix: keybindingPending.prefix,
        options: keybindingPending.options,
      };
    }
    if (editorPending !== null) {
      return { prefix: editorPending.prefix, options: editorPending.options };
    }
    if (pendingG) {
      return { prefix: "g", options: PANEL_G_OPTIONS };
    }
    return null;
  });
  let autosaveTimer: ReturnType<typeof setTimeout> | null = null;
  let unsavedPromptOpen = false;
  let closingWindow = false;
  let lastConfigErrorId = 0;

  $effect(() => {
    if (activeFile) {
      document.title = `${dirty ? "● " : ""}${activeFile.name} - chinuu`;
    } else if (settingsActive) {
      document.title = "Settings - chinuu";
    } else {
      document.title = "chinuu";
    }
  });

  $effect(() => {
    const panelId = focusedPanelId;
    if (panelId === null) return;
    const zone = layout.zoneForPanel(panelId);
    if (zone) {
      if (zone.activePanelId !== panelId) {
        focusedPanelId = zone.activePanelId ?? null;
      }
      return;
    }
    const hiddenZoneId = layout.hiddenPanels[panelId];
    const hiddenZone =
      hiddenZoneId === undefined
        ? undefined
        : layout.zones.find((item) => item.id === hiddenZoneId);
    focusedPanelId = hiddenZone?.activePanelId ?? null;
  });

  $effect(() => {
    const error = configErrorState.current;
    if (error && error.id !== lastConfigErrorId) {
      lastConfigErrorId = error.id;
      errorMessage = error.message;
    }
  });

  $effect(() => {
    const mode = config.editor.defaultViewMode;
    readingMode = mode === "reading";
    editor?.setMode(mode);
  });

  onMount(() => {
    const target = editorPane;
    if (!target) return;

    const handle = initEditor(target, "", {
      theme: activeTheme,
      mode: readingMode ? "reading" : "live",
      onExPrompt: openCommandPalette,
      frontmatterFieldProvider: () =>
        getMetadataFields().map((field) => ({
          id: field.id,
          label: field.label,
          type: field.type,
          description: field.description,
          options:
            field.options ?? (field.type === "color" ? NOTE_COLORS : undefined),
          aliases: field.aliases,
          multiple: field.multiple,
        })),
      frontmatterIconOptions: NOTE_ICON_IDS,
      vimModeCallback: (mode) => {
        editorVimMode = mode;
      },
      vimPendingCallback: (pending) => {
        editorPending = pending;
        if (pending !== null) pendingG = false;
      },
      clipboard: {
        readText: readClipboardText,
        writeText: writeClipboardText,
      },
      onUpdate: (update) => {
        if (!update.docChanged) return;
        const tab = activeNoteTab;
        if (!tab) return;
        tab.dirty = update.state.doc.toString() !== tab.savedContent;
        if (tab.dirty) scheduleAutosave();
        else clearAutosaveTimer();
      },
      onNextTab: () => cycleTab(1),
      onPreviousTab: () => cycleTab(-1),
      resolveImage: tauriImageResolver({
        resolvePath: (src) => resolveNoteDestination(src),
        convertFileSrc,
      }),
      resolveFileLink: (url) => {
        const path = resolveNoteDestination(url);
        return path ? convertFileSrc(path) : "";
      },
      openFileLink: (url) => {
        const path = resolveNoteDestination(url);
        if (path) void handleOpenPath(path);
      },
      openWebLink: (url) => {
        void openExternalUrl(url).catch((error: unknown) => {
          errorMessage = `Could not open link: ${formatError(error)}`;
        });
      },
      openImage: (src) => {
        const path = resolveNoteDestination(src);
        if (path) void handleOpenPath(path);
      },
    });
    editor = handle;

    return () => {
      panelFocus.clearPrefix();
      handle.destroy();
      editor = null;
    };
  });

  onMount(() => {
    void refreshRecentFolders();
  });

  onMount(() => {
    const syncViewport = () => layout.clampSideZoneWidths();
    const onWindowBlur = () => flushAutosave();
    syncViewport();
    window.addEventListener("resize", syncViewport);
    window.addEventListener("blur", onWindowBlur);
    return () => {
      window.removeEventListener("resize", syncViewport);
      window.removeEventListener("blur", onWindowBlur);
      clearAutosaveTimer();
    };
  });

  onMount(() => {
    const handleLinkActivation = (event: MouseEvent) => {
      if (event.defaultPrevented) return;
      if (event.button !== 0 && event.button !== 1) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest<HTMLAnchorElement>("a[href]");
      if (!anchor || !anchor.closest(".editor-area")) return;
      const href = anchor.getAttribute("href")?.trim();
      if (!href) return;
      if (/^(?:https?|mailto|tel):/i.test(href)) {
        event.preventDefault();
        event.stopPropagation();
        void openExternalUrl(href).catch((error: unknown) => {
          errorMessage = `Could not open link: ${formatError(error)}`;
        });
        return;
      }
      if (
        href.startsWith("#") ||
        /^(?:javascript|data|blob|asset):/i.test(href)
      ) {
        return;
      }
      const path = resolveNoteDestination(href);
      if (!path) return;
      event.preventDefault();
      event.stopPropagation();
      void handleOpenPath(path);
    };
    document.addEventListener("click", handleLinkActivation);
    document.addEventListener("auxclick", handleLinkActivation);
    return () => {
      document.removeEventListener("click", handleLinkActivation);
      document.removeEventListener("auxclick", handleLinkActivation);
    };
  });

  onMount(() => {
    let disposed = false;
    let unlisten: (() => void) | null = null;
    try {
      const currentWindow = getCurrentWindow();
      void currentWindow
        .onCloseRequested(async (event) => {
          if (closingWindow) return;
          const hasDirtyTabs = tabs.some(
            (tab): tab is NoteTab => tab.kind === "note" && tab.dirty,
          );
          if (!hasDirtyTabs) return;
          const confirmed = await confirmDirtyTabs();
          if (!confirmed) event.preventDefault();
        })
        .then((stop) => {
          if (disposed) stop();
          else unlisten = stop;
        })
        .catch(() => {
          // Window-close interception is only available inside a Tauri window.
        });
    } catch {
      // getCurrentWindow throws when running outside Tauri (e.g. browser tests).
    }
    return () => {
      disposed = true;
      unlisten?.();
    };
  });

  onMount(() => {
    let disposed = false;
    let unlisten: (() => void) | null = null;
    try {
      const webview = getCurrentWebview();
      void webview
        .onDragDropEvent((event) => {
          if (disposed) return;
          const payload = event.payload;
          if (payload.type === "leave") {
            dropTargetActive = false;
            return;
          }
          const point = dropPointToCss(
            payload.position,
            window.devicePixelRatio,
          );
          if (payload.type === "enter" || payload.type === "over") {
            dropTargetActive = isDropOverEditor(point);
            return;
          }
          dropTargetActive = false;
          if (!isDropOverEditor(point) || payload.paths.length === 0) return;
          void handleDroppedPaths(payload.paths, point);
        })
        .then((stop) => {
          if (disposed) stop();
          else unlisten = stop;
        })
        .catch(() => {
          // Native drag-drop is only available inside a Tauri webview.
        });
    } catch {
      // getCurrentWebview throws outside Tauri (e.g. browser tests).
    }
    return () => {
      disposed = true;
      unlisten?.();
      dropTargetActive = false;
    };
  });

  $effect(() => {
    if (!config.files.autosave.enabled) clearAutosaveTimer();
  });

  $effect(() => {
    if (!contextMenu.open) return;
    panelFocus.clearPrefix();
    keybindingRuntime?.clearPending();
    editorPending = null;
    pendingG = false;
  });

  $effect(() => {
    if (editorPending === null) return;
    const timeout = config.keybindings.timeoutMs;
    const timer = setTimeout(() => {
      editorPending = null;
    }, timeout);
    return () => clearTimeout(timer);
  });

  $effect(() => {
    if (!pendingG) return;
    const timeout = config.keybindings.timeoutMs;
    const timer = setTimeout(() => {
      pendingG = false;
    }, timeout);
    return () => clearTimeout(timer);
  });

  onMount(() => {
    const runtime = installKeybindingRuntime({
      isBlocked: isKeyboardBlocked,
      isTextEntry: isKeybindingTextEntry,
      getEditorMode: () => editorVimMode as KeyMode,
      getScope: keybindingScope,
      isCapturing: isKeybindingEngineSuspended,
      onPendingChange: (pending) => {
        keybindingPending = pending;
        pendingG = false;
      },
      onError: (error) => {
        errorMessage = formatError(error);
      },
    });
    keybindingRuntime = runtime;
    return () => {
      if (keybindingRuntime === runtime) keybindingRuntime = null;
      runtime.destroy();
    };
  });

  onMount(() =>
    registerAppCommands({
      save: async () => {
        await saveActiveFile();
      },
      saveAll: async () => {
        await saveAllFiles();
      },
      quitWindow: () => requestQuit(false),
      forceQuitWindow: () => requestQuit(true),
      quitApp: () => requestQuit(false),
      forceQuitApp: () => requestQuit(true),
      closeTab: async () => {
        if (activeTabId !== null) await closeTabById(activeTabId);
      },
      nextTab: () => cycleTab(1),
      previousTab: () => cycleTab(-1),
      openSettings: openSettingsTab,
      refreshFolder: () => refreshActiveTab(),
      focusFiles: () => focusExistingPanel("files"),
      focusGit: () => focusExistingPanel("git"),
      toggleFileManager: () => toggleFileManagerMode(),
      openDevtools: openDeveloperTools,
      clearSearchHighlight,
      toggleReadingView,
    }),
  );

  $effect(() => {
    const theme = activeTheme;
    applyShellTheme(theme);
    editor?.setTheme(theme);
  });

  $effect(() => {
    const root = fsIndex?.rootPath ?? null;
    const gitActive = layout.zones.some(
      (zone) => zone.id !== "main" && zone.activePanelId === "git",
    );
    if (!gitActive || !root) {
      lastGitSyncKey = null;
      return;
    }
    if (root === lastGitSyncKey) return;
    lastGitSyncKey = root;
    void loadGitStatus(root);
  });

  function applyShellTheme(theme: ChinuuTheme) {
    const root = document.documentElement;
    root.style.colorScheme = theme.dark ? "dark" : "light";
    root.style.setProperty("--bg", theme.background);
    root.style.setProperty("--bg-panel", theme.codeBackground);
    root.style.setProperty("--bg-elevated", theme.menuBackground);
    root.style.setProperty("--border", theme.menuBorder);
    root.style.setProperty("--text", theme.foreground);
    root.style.setProperty("--text-muted", theme.headingMuted);
    root.style.setProperty("--accent", theme.link);
    root.style.setProperty(
      "--accent-contrast",
      theme.dark ? "#0f1117" : "#ffffff",
    );
    root.style.setProperty("--danger", theme.dark ? "#f7768e" : "#cf222e");
    const iconPalette = iconPaletteFor(theme);
    for (const name of ICON_COLOR_NAMES) {
      root.style.setProperty(`--icon-${name}`, iconPalette[name]);
    }
  }

  function formatError(error: unknown): string {
    if (typeof error === "object" && error !== null && "message" in error) {
      const message = (error as ChinuuError).message;
      if (typeof message === "string") return message;
    }
    return String(error);
  }

  function isNoRepoError(error: unknown): boolean {
    if (typeof error === "object" && error !== null && "message" in error) {
      const message = (error as ChinuuError).message;
      return (
        typeof message === "string" &&
        message.toLowerCase().includes("no git repository")
      );
    }
    return false;
  }

  async function loadGitStatus(
    root: string,
    options: { preserveError?: boolean } = {},
  ) {
    const preserveError = options.preserveError ?? false;
    const epoch = ++gitEpoch;
    gitLoading = true;
    try {
      const [entries, pushInfo] = await Promise.all([
        gitStatus(root),
        gitPushState(root),
      ]);
      if (epoch !== gitEpoch) return;
      gitEntries = entries;
      gitPushInfo = pushInfo;
      gitNoRepo = false;
      if (!preserveError) errorMessage = null;
    } catch (error) {
      if (epoch !== gitEpoch) return;
      if (isNoRepoError(error)) {
        gitEntries = [];
        gitPushInfo = null;
        gitNoRepo = true;
        if (!preserveError) errorMessage = null;
      } else if (!preserveError) {
        errorMessage = formatError(error);
      }
    } finally {
      if (epoch === gitEpoch) gitLoading = false;
    }
  }

  async function runGitOperation(
    operation: (root: string) => Promise<unknown>,
  ): Promise<boolean> {
    if (!fsIndex) return false;
    const root = fsIndex.rootPath;
    const epoch = ++gitEpoch;
    let failure: string | null = null;
    try {
      await operation(root);
    } catch (error) {
      failure = formatError(error);
    }
    if (epoch !== gitEpoch) return false;
    errorMessage = failure;
    await loadGitStatus(root, { preserveError: failure !== null });
    return failure === null;
  }

  async function handleGitStage(paths: string[]) {
    if (paths.length === 0) return;
    await runGitOperation((root) => stagePaths(root, paths));
  }

  async function handleGitUnstage(paths: string[]) {
    if (paths.length === 0) return;
    await runGitOperation((root) => unstagePaths(root, paths));
  }

  async function handleGitDiscardAll(paths: string[]) {
    const unique = paths.filter(
      (path, index, all) => all.indexOf(path) === index,
    );
    if (unique.length === 0 || !fsIndex) return;
    const root = fsIndex.rootPath;
    const workspace = workspaceEpoch;
    const currentEntries = new Map(
      (gitEntries ?? []).map((entry) => [entry.path, entry]),
    );
    const activeTabAffected = tabs.some(
      (tab) =>
        tab.kind !== "settings" &&
        unique.some((path) => {
          const absPath = currentEntries.get(path)?.absPath ?? path;
          return tab.file.path === absPath || tab.file.path === path;
        }),
    );
    if (activeTabAffected) clearAutosaveTimer();
    const discarded = await runGitOperation(async (operationRoot) => {
      for (const path of unique) await discardChanges(operationRoot, path);
    });
    if (!discarded) {
      if (activeTabAffected && activeNoteTab?.dirty) scheduleAutosave();
      return;
    }
    const deletedPaths: string[] = [];
    for (const path of unique) {
      const entry = currentEntries.get(path);
      if (entry?.status === "untracked") {
        deletedPaths.push(entry.absPath);
        continue;
      }
      const absPath = entry?.absPath ?? path;
      const tab = findTab(absPath) ?? findTab(path);
      if (!tab || tab.kind !== "note") continue;
      const epoch = stateEpoch;
      try {
        const note = await openNote(tab.file.path);
        if (epoch !== stateEpoch) return;
        const target = findTab(absPath) ?? findTab(path);
        if (!target || target.kind !== "note") continue;
        editorStates.delete(target.file.path);
        target.file = note.file;
        target.savedContent = note.content;
        target.dirty = false;
        if (activeTabId === target.file.path) showTabInEditor(target);
      } catch (error) {
        if (epoch !== stateEpoch) return;
        errorMessage = formatError(error);
      }
    }
    for (const absPath of deletedPaths) forgetTabsForDeletedPath(absPath);
    if (deletedPaths.length > 0) {
      await refreshTreeAfterMutation(root, workspace);
    }
  }

  async function handleGitDiscard(path: string) {
    await handleGitDiscardAll([path]);
  }

  async function handleGitCommit(message: string): Promise<boolean> {
    const entries = gitEntries ?? [];
    const hasStaged = entries.some((entry) => entry.staged);
    const pathsToStage = hasStaged
      ? []
      : entries.filter((entry) => entry.unstaged).map((entry) => entry.path);
    return runGitOperation(async (root) => {
      if (pathsToStage.length > 0) await stagePaths(root, pathsToStage);
      await commitChanges(root, message);
    });
  }

  async function handleGitPush(): Promise<string | null> {
    if (!fsIndex) return null;
    const root = fsIndex.rootPath;
    const epoch = ++gitEpoch;
    let failure: string | null = null;
    let message: string | null = null;
    try {
      message = await pushChanges(root);
    } catch (error) {
      failure = formatError(error);
    }
    if (epoch !== gitEpoch) return null;
    errorMessage = failure;
    await loadGitStatus(root, { preserveError: failure !== null });
    return failure === null ? message : null;
  }

  function copyToClipboard(text: string, label: string) {
    void writeClipboardText(text).then(
      () => {
        errorMessage = null;
      },
      (error: unknown) => {
        errorMessage = `Could not copy ${label}: ${formatError(error)}`;
      },
    );
  }

  async function confirmDiscard(path: string): Promise<boolean> {
    const entry = gitEntries?.find((item) => item.path === path);
    const isNew = entry?.status === "untracked";
    try {
      return await confirm(
        isNew ? `Delete new file ${path}?` : `Discard changes in ${path}?`,
        {
          title: isNew ? "Delete new file" : "Discard changes",
          kind: "warning",
          okLabel: isNew ? "Delete" : "Discard",
          cancelLabel: "Cancel",
        },
      );
    } catch (error) {
      errorMessage = formatError(error);
      return false;
    }
  }

  async function confirmDiscardAll(paths: string[]): Promise<boolean> {
    const entries = new Map(
      (gitEntries ?? []).map((entry) => [entry.path, entry]),
    );
    const newCount = paths.filter(
      (path) => entries.get(path)?.status === "untracked",
    ).length;
    const deletedNote =
      newCount > 0
        ? ` ${newCount} new ${newCount === 1 ? "file" : "files"} will be deleted.`
        : "";
    try {
      return await confirm(
        `Discard changes in ${paths.length} ${paths.length === 1 ? "file" : "files"}?${deletedNote}`,
        {
          title: "Discard all changes",
          kind: "warning",
          okLabel: "Discard all",
          cancelLabel: "Cancel",
        },
      );
    } catch (error) {
      errorMessage = formatError(error);
      return false;
    }
  }

  function basename(path: string): string {
    const trimmed = path.replace(/[\\/]+$/, "");
    const parts = trimmed.split(/[\\/]/);
    return parts[parts.length - 1] || trimmed;
  }

  function repointPath(
    path: string,
    oldPath: string,
    newPath: string,
  ): string | null {
    if (path === oldPath) return newPath;
    if (path.startsWith(`${oldPath}/`) || path.startsWith(`${oldPath}\\`)) {
      return `${newPath}${path.slice(oldPath.length)}`;
    }
    return null;
  }

  function repointOpenTabs(oldPath: string, newPath: string) {
    const movedStates: [string, EditorState][] = [];
    for (const [statePath, state] of editorStates) {
      const mapped = repointPath(statePath, oldPath, newPath);
      if (mapped === null) continue;
      editorStates.delete(statePath);
      movedStates.push([mapped, state]);
    }
    for (const [mapped, state] of movedStates) {
      editorStates.set(mapped, state);
    }
    let activeMoved: string | null = null;
    for (const tab of tabs) {
      if (tab.kind === "settings") continue;
      const mapped = repointPath(tab.file.path, oldPath, newPath);
      if (mapped === null) continue;
      const oldTabPath = tab.file.path;
      tab.file = {
        ...tab.file,
        path: mapped,
        name: mapped === newPath ? basename(mapped) : tab.file.name,
      };
      if (tab.kind === "image") tab.src = convertFileSrc(mapped);
      if (activeTabId === oldTabPath) activeMoved = mapped;
    }
    if (activeMoved !== null) activeTabId = activeMoved;
    if (imageNotePath !== null) {
      imageNotePath =
        repointPath(imageNotePath, oldPath, newPath) ?? imageNotePath;
    }
  }

  function forgetTabsForDeletedPath(deletedPath: string) {
    const isAffected = (path: string) =>
      path === deletedPath ||
      path.startsWith(`${deletedPath}/`) ||
      path.startsWith(`${deletedPath}\\`);
    const removedPaths: string[] = [];
    for (const tab of tabs) {
      if (tab.kind === "settings") continue;
      if (!isAffected(tab.file.path)) continue;
      removedPaths.push(tab.file.path);
      if (tab.kind === "note") editorStates.delete(tab.file.path);
    }
    if (removedPaths.length === 0) return;
    const activeIndex = tabs.findIndex(
      (tab) => tab.kind !== "settings" && tab.file.path === activeTabId,
    );
    const activeRemoved =
      activeTabId !== null && removedPaths.includes(activeTabId);
    tabs = tabs.filter(
      (tab) => tab.kind === "settings" || !removedPaths.includes(tab.file.path),
    );
    if (!activeRemoved) return;
    const nextIndex = Math.min(Math.max(activeIndex, 0), tabs.length - 1);
    const next = tabs[nextIndex] ?? null;
    if (next) {
      showTab(next);
      return;
    }
    activeTabId = null;
    imageNotePath = null;
    if (editor) editor.setState(editor.createState(""));
  }

  function resumeAutosaveAfterTreeMutation() {
    if (autosaveSuppressed > 0) return;
    if (activeNoteTab?.dirty) scheduleAutosave();
  }

  async function withAutosavePaused<T>(
    operation: () => Promise<T>,
  ): Promise<T> {
    autosaveSuppressed += 1;
    clearAutosaveTimer();
    try {
      return await operation();
    } finally {
      autosaveSuppressed = Math.max(0, autosaveSuppressed - 1);
      resumeAutosaveAfterTreeMutation();
    }
  }

  function isCurrentWorkspace(root: string, workspace: number): boolean {
    return (
      workspaceEpoch === workspace &&
      fsIndex !== null &&
      fsIndex.rootPath === root
    );
  }

  function refuseWorkspaceRoot(path: string): boolean {
    if (!fsIndex || path !== fsIndex.rootPath) return false;
    errorMessage = "The workspace root cannot be modified";
    return true;
  }

  async function refreshTreeAfterMutation(
    root: string,
    workspace: number,
  ): Promise<boolean> {
    await refreshFolder();
    if (!isCurrentWorkspace(root, workspace)) return false;
    const preserveError = errorMessage !== null;
    await loadGitStatus(root, { preserveError });
    return isCurrentWorkspace(root, workspace);
  }

  async function confirmTreeAction(
    prompt: string,
    options: { title: string; okLabel: string },
  ): Promise<boolean> {
    try {
      return await confirm(prompt, {
        title: options.title,
        kind: "warning",
        okLabel: options.okLabel,
        cancelLabel: "Cancel",
      });
    } catch (error) {
      errorMessage = formatError(error);
      return false;
    }
  }

  function noteFilenameWithExtension(name: string): string {
    const trimmed = name.trim();
    if (trimmed.length === 0) return trimmed;
    if (trimmed.endsWith(".") || /\.[^./\\]+$/.test(trimmed)) return trimmed;
    const configured = config.files.defaultNewNoteExtension.trim();
    const extension = configured.replace(/^\.+/, "") || "md";
    return `${trimmed}.${extension}`;
  }

  async function createTreeFile(
    dir: string,
    name: string,
  ): Promise<string | null> {
    if (!fsIndex) return null;
    const root = fsIndex.rootPath;
    const workspace = workspaceEpoch;
    return withAutosavePaused(async () => {
      try {
        const created = await createNote(dir, noteFilenameWithExtension(name));
        if (!isCurrentWorkspace(root, workspace)) return null;
        errorMessage = null;
        if (!(await refreshTreeAfterMutation(root, workspace))) return null;
        return created.path;
      } catch (error) {
        if (!isCurrentWorkspace(root, workspace)) return null;
        errorMessage = formatError(error);
        return null;
      }
    });
  }

  async function createTreeFolder(
    dir: string,
    name: string,
  ): Promise<string | null> {
    if (!fsIndex) return null;
    const root = fsIndex.rootPath;
    const workspace = workspaceEpoch;
    return withAutosavePaused(async () => {
      try {
        const created = await createFolder(dir, name);
        if (!isCurrentWorkspace(root, workspace)) return null;
        errorMessage = null;
        if (!(await refreshTreeAfterMutation(root, workspace))) return null;
        return created.path;
      } catch (error) {
        if (!isCurrentWorkspace(root, workspace)) return null;
        errorMessage = formatError(error);
        return null;
      }
    });
  }

  async function renameTreeEntry(
    path: string,
    isFolder: boolean,
    newName: string,
  ): Promise<string | null> {
    if (!fsIndex) return null;
    if (refuseWorkspaceRoot(path)) return null;
    const root = fsIndex.rootPath;
    const workspace = workspaceEpoch;
    captureActiveEditorState();
    return withAutosavePaused(async () => {
      try {
        const renamed = isFolder
          ? await renameFolder(path, newName)
          : await renameNote(path, newName);
        if (!isCurrentWorkspace(root, workspace)) return null;
        errorMessage = null;
        repointOpenTabs(path, renamed.path);
        if (!(await refreshTreeAfterMutation(root, workspace))) return null;
        return renamed.path;
      } catch (error) {
        if (!isCurrentWorkspace(root, workspace)) return null;
        errorMessage = formatError(error);
        return null;
      }
    });
  }

  async function trashTreeEntry(
    path: string,
    isFolder: boolean,
  ): Promise<boolean> {
    if (!fsIndex) return false;
    if (refuseWorkspaceRoot(path)) return false;
    const root = fsIndex.rootPath;
    const workspace = workspaceEpoch;
    return withAutosavePaused(async () => {
      if (config.files.confirmOnDelete) {
        const confirmed = await confirmTreeAction(
          `Move "${basename(path)}" to trash?`,
          { title: "Move to trash", okLabel: "Move to Trash" },
        );
        if (!confirmed || !isCurrentWorkspace(root, workspace)) return false;
      }
      try {
        await trashPath(path, isFolder);
        if (!isCurrentWorkspace(root, workspace)) return false;
        errorMessage = null;
        forgetTabsForDeletedPath(path);
        return await refreshTreeAfterMutation(root, workspace);
      } catch (error) {
        if (!isCurrentWorkspace(root, workspace)) return false;
        errorMessage = formatError(error);
        return false;
      }
    });
  }

  async function deleteTreeEntryPermanently(
    path: string,
    isFolder: boolean,
  ): Promise<boolean> {
    if (!fsIndex) return false;
    if (refuseWorkspaceRoot(path)) return false;
    const root = fsIndex.rootPath;
    const workspace = workspaceEpoch;
    return withAutosavePaused(async () => {
      const kindLabel = isFolder ? "folder" : "file";
      const confirmed = await confirmTreeAction(
        `Permanently delete ${kindLabel} "${basename(path)}"? This cannot be undone.`,
        { title: "Delete permanently", okLabel: "Delete permanently" },
      );
      if (!confirmed || !isCurrentWorkspace(root, workspace)) return false;
      try {
        await deletePermanently(path, isFolder);
        if (!isCurrentWorkspace(root, workspace)) return false;
        errorMessage = null;
        forgetTabsForDeletedPath(path);
        return await refreshTreeAfterMutation(root, workspace);
      } catch (error) {
        if (!isCurrentWorkspace(root, workspace)) return false;
        errorMessage = formatError(error);
        return false;
      }
    });
  }

  async function pasteTreeEntry(
    mode: "copy" | "cut",
    sourcePath: string,
    destDir: string,
  ): Promise<string | null> {
    if (!fsIndex) return null;
    if (mode === "cut" && refuseWorkspaceRoot(sourcePath)) return null;
    const root = fsIndex.rootPath;
    const workspace = workspaceEpoch;
    if (mode === "cut") captureActiveEditorState();
    return withAutosavePaused(async () => {
      try {
        const pasted =
          mode === "copy"
            ? await copyNote(sourcePath, destDir)
            : await moveNote(sourcePath, destDir);
        if (!isCurrentWorkspace(root, workspace)) return null;
        errorMessage = null;
        if (mode === "cut") repointOpenTabs(sourcePath, pasted.path);
        if (!(await refreshTreeAfterMutation(root, workspace))) return null;
        return pasted.path;
      } catch (error) {
        if (!isCurrentWorkspace(root, workspace)) return null;
        errorMessage = formatError(error);
        return null;
      }
    });
  }

  async function moveTreeEntry(
    sourcePath: string,
    isFolder: boolean,
    destDir: string,
  ): Promise<string | null> {
    if (!fsIndex) return null;
    if (refuseWorkspaceRoot(sourcePath)) return null;
    const root = fsIndex.rootPath;
    const validation = validateTreeDrop(
      treeDragEntry(sourcePath, isFolder),
      destDir,
      root,
    );
    if (!validation.ok) {
      if (validation.reason !== "same-parent") {
        errorMessage = validation.message;
      }
      return null;
    }
    const workspace = workspaceEpoch;
    captureActiveEditorState();
    return withAutosavePaused(async () => {
      try {
        const moved = isFolder
          ? await moveFolder(sourcePath, destDir)
          : await moveNote(sourcePath, destDir);
        if (!isCurrentWorkspace(root, workspace)) return null;
        errorMessage = null;
        repointOpenTabs(sourcePath, moved.path);
        if (!(await refreshTreeAfterMutation(root, workspace))) return null;
        return moved.path;
      } catch (error) {
        if (!isCurrentWorkspace(root, workspace)) return null;
        errorMessage = formatError(error);
        return null;
      }
    });
  }

  function handleTreeError(message: string) {
    errorMessage = message;
  }

  async function openFolderDialog() {
    try {
      const selected = await open({ directory: true, multiple: false });
      if (!selected) return;
      const root = typeof selected === "string" ? selected : selected[0];
      if (!root) return;
      await loadNewFolder(root);
    } catch (error) {
      errorMessage = formatError(error);
    }
  }

  async function refreshRecentFolders() {
    const stored = loadRecentFolders();
    if (stored.length === 0) {
      recentFolders = [];
      return;
    }
    const checked = await Promise.all(
      stored.map(async (folder) => ({
        folder,
        exists: await folderExists(folder.path).catch(() => false),
      })),
    );
    const existing = checked
      .filter((entry) => entry.exists)
      .map((entry) => entry.folder);
    recentFolders =
      existing.length === stored.length
        ? existing
        : saveRecentFolders(existing);
  }

  async function openRecentFolder(path: string) {
    const exists = await folderExists(path).catch(() => false);
    if (!exists) {
      recentFolders = removeRecentFolder(path);
      errorMessage = `Recent folder no longer exists: ${path}`;
      return;
    }
    await loadNewFolder(path);
  }

  function claimEpoch(): number {
    stateEpoch += 1;
    return stateEpoch;
  }

  async function loadNewFolder(root: string): Promise<boolean> {
    if (!(await confirmDirtyTabs())) return false;
    const epoch = claimEpoch();
    workspaceEpoch += 1;
    clearAutosaveTimer();
    gitEpoch += 1;
    gitLoading = false;
    try {
      const index = await indexFolder(root);
      if (epoch !== stateEpoch) return false;
      const workspaceResult = await loadWorkspaceConfig(index.rootPath);
      if (epoch !== stateEpoch || workspaceResult.status === "stale") {
        return false;
      }
      layout.applyConfigLayout();
      fsIndex = index;
      clearAutosaveTimer();
      tabs = [];
      activeTabId = null;
      editorStates.clear();
      imageNotePath = null;
      errorMessage =
        workspaceResult.status === "invalid" ||
        workspaceResult.status === "error"
          ? (workspaceResult.error ?? null)
          : null;
      gitEntries = null;
      gitPushInfo = null;
      gitNoRepo = false;
      lastGitSyncKey = null;
      recentFolders = addRecentFolder(index.rootPath);
      if (editor) editor.setState(editor.createState(""));
      return true;
    } catch (error) {
      if (epoch !== stateEpoch) return false;
      errorMessage = formatError(error);
      return false;
    }
  }

  async function refreshFolder() {
    if (!fsIndex) return;
    const root = fsIndex.rootPath;
    const epoch = claimEpoch();
    clearAutosaveTimer();
    try {
      const index = await indexFolder(root);
      if (epoch !== stateEpoch) return;
      const workspaceResult = await loadWorkspaceConfig(index.rootPath);
      if (epoch !== stateEpoch || workspaceResult.status === "stale") return;
      layout.applyConfigLayout();
      fsIndex = index;
      errorMessage =
        workspaceResult.status === "invalid" ||
        workspaceResult.status === "error"
          ? (workspaceResult.error ?? null)
          : null;
      for (const tab of tabs) {
        if (tab.kind !== "note") continue;
        const refreshed = findFileByPath(index, tab.file.path);
        if (refreshed) tab.file = refreshed;
      }
    } catch (error) {
      if (epoch !== stateEpoch) return;
      errorMessage = formatError(error);
    }
  }

  async function refreshActiveTab() {
    if (!fsIndex) return;
    const sideZones = layout.zones.filter((zone) => zone.id !== "main");
    const gitActive = sideZones.some((zone) => zone.activePanelId === "git");
    const filesActive = sideZones.some(
      (zone) =>
        zone.activePanelId === "files" || zone.activePanelId === "manager",
    );
    if (gitActive) await loadGitStatus(fsIndex.rootPath);
    if (filesActive || !gitActive) await refreshFolder();
  }

  async function handleOpenFile(file: ChinuuFile) {
    await handleOpenPath(file.path);
  }

  function findTab(path: string): NoteTab | undefined {
    return tabs.find(
      (tab): tab is NoteTab => tab.kind === "note" && tab.file.path === path,
    );
  }

  function clearAutosaveTimer() {
    if (autosaveTimer !== null) {
      clearTimeout(autosaveTimer);
      autosaveTimer = null;
    }
  }

  function scheduleAutosave() {
    if (!config.files.autosave.enabled || autosaveSuppressed > 0) {
      clearAutosaveTimer();
      return;
    }
    clearAutosaveTimer();
    autosaveTimer = setTimeout(() => {
      autosaveTimer = null;
      flushAutosave();
    }, AUTOSAVE_DELAY_MS);
  }

  function flushAutosave() {
    clearAutosaveTimer();
    if (
      !config.files.autosave.enabled ||
      unsavedPromptOpen ||
      autosaveSuppressed > 0
    ) {
      return;
    }
    const tab = activeNoteTab;
    if (!tab || !tab.dirty || !editor) return;
    void saveActiveFile();
  }

  function focusEditorAfterDisplay() {
    void tick().then(() => {
      if (!settingsActive) focusEditor();
    });
  }

  function captureActiveEditorState() {
    const note = activeNoteTab;
    if (!editor || !note) return;
    editorStates.set(note.file.path, editor.view.state);
  }

  function showTabInEditor(tab: NoteTab) {
    if (!editor) return;
    activeTabId = tab.file.path;
    imageNotePath = tab.file.path;
    const state =
      editorStates.get(tab.file.path) ?? editor.createState(tab.savedContent);
    editor.setState(state);
    editorStates.set(tab.file.path, editor.view.state);
  }

  function showTab(tab: EditorTab) {
    if (tab.kind === "settings") {
      activeTabId = SETTINGS_TAB_ID;
      return;
    }
    if (tab.kind === "image") {
      activeTabId = tab.file.path;
      imageNotePath = null;
      return;
    }
    showTabInEditor(tab);
  }

  function activateTab(id: string, options: { focusEditor?: boolean } = {}) {
    const tab = tabs.find((item) => tabId(item) === id);
    if (!tab) return;
    if (activeTabId === id) {
      if (options.focusEditor && tab.kind !== "settings") focusEditor();
      return;
    }
    const wasSettings = settingsActive;
    flushAutosave();
    captureActiveEditorState();
    showTab(tab);
    if (options.focusEditor) {
      if (wasSettings && tab.kind !== "image") focusEditorAfterDisplay();
      else focusEditor();
    }
  }

  function openSettingsTab() {
    panelFocus.clearPrefix();
    keybindingRuntime?.clearPending();
    pendingG = false;
    const existing = tabs.find((tab) => tab.kind === "settings");
    if (existing) {
      activateTab(SETTINGS_TAB_ID, { focusEditor: true });
      return;
    }
    flushAutosave();
    captureActiveEditorState();
    tabs.push({ kind: "settings" });
    activeTabId = SETTINGS_TAB_ID;
  }

  function cycleTab(
    direction: 1 | -1,
    options: { focusEditor?: boolean } = {},
  ) {
    if (tabs.length === 0) return;
    const currentIndex = tabs.findIndex((tab) => tabId(tab) === activeTabId);
    const nextIndex =
      currentIndex < 0
        ? 0
        : (currentIndex + direction + tabs.length) % tabs.length;
    const nextTab = tabs[nextIndex];
    if (!nextTab) return;
    const fromSettings = settingsActive;
    activateTab(tabId(nextTab), fromSettings ? { focusEditor: true } : options);
  }

  function tabContent(tab: NoteTab): string {
    if (activeNoteTab?.file.path === tab.file.path && editor) {
      return editor.getValue();
    }
    return editorStates.get(tab.file.path)?.doc.toString() ?? tab.savedContent;
  }

  async function saveTab(tab: NoteTab, epoch: number): Promise<boolean> {
    const content = tabContent(tab);
    const path = tab.file.path;
    const root = fsIndex?.rootPath ?? null;
    try {
      const saved = await saveNote(path, content);
      if (epoch !== stateEpoch) return false;
      const target = findTab(path);
      if (target) {
        target.savedContent = content;
        target.dirty = tabContent(target) !== content;
        target.file = saved;
      }
      errorMessage = null;
      if (root) {
        try {
          const index = await indexFolder(root);
          if (epoch !== stateEpoch) return false;
          fsIndex = index;
          const refreshed = findFileByPath(index, path);
          if (refreshed) {
            const currentTarget = findTab(path);
            if (currentTarget) currentTarget.file = refreshed;
          }
        } catch (error) {
          if (epoch !== stateEpoch) return false;
          errorMessage = `Saved, but could not refresh folder: ${formatError(error)}`;
        }
      }
      return true;
    } catch (error) {
      if (epoch !== stateEpoch) return false;
      errorMessage = formatError(error);
      return false;
    }
  }

  async function saveActiveFile(): Promise<boolean> {
    const tab = activeNoteTab;
    if (!tab || !editor) return false;
    const epoch = claimEpoch();
    clearAutosaveTimer();
    return saveTab(tab, epoch);
  }

  async function saveAllFiles(): Promise<boolean> {
    if (!editor) return false;
    const epoch = claimEpoch();
    clearAutosaveTimer();
    for (const tab of [...tabs]) {
      if (tab.kind !== "note" || !tab.dirty) continue;
      const saved = await saveTab(tab, epoch);
      if (epoch !== stateEpoch || !saved) return false;
    }
    return true;
  }

  function resolveNoteDestination(destination: string): string | null {
    const trimmed = decodeMarkdownPath(destination.trim());
    if (trimmed.length === 0) return null;
    const hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed);
    const isWindowsDrive = /^[a-zA-Z]:[\\/]/.test(trimmed);
    if (hasScheme && !isWindowsDrive) return null;
    return resolveNoteImagePath(imageNotePath, trimmed, {
      exists: (path) =>
        fsIndex !== null && findFileByPath(fsIndex, path) !== null,
    });
  }

  async function openImageTab(path: string, epoch: number) {
    try {
      const file = await fileMetadata(path);
      if (epoch !== stateEpoch) return;
      const alreadyOpen = tabs.find(
        (tab): tab is ImageTab =>
          tab.kind === "image" && tab.file.path === file.path,
      );
      if (alreadyOpen) {
        activateTab(alreadyOpen.file.path, { focusEditor: false });
        return;
      }
      flushAutosave();
      captureActiveEditorState();
      const newTab: ImageTab = {
        kind: "image",
        file,
        src: convertFileSrc(file.path),
      };
      tabs.push(newTab);
      activateTab(newTab.file.path, { focusEditor: false });
      errorMessage = null;
    } catch (error) {
      if (epoch !== stateEpoch) return;
      errorMessage = formatError(error);
    }
  }

  function isDropOverEditor(point: DropPoint): boolean {
    if (
      !editorPane ||
      activeNoteTab === null ||
      settingsActive ||
      readingMode
    ) {
      return false;
    }
    const rect = editorPane.getBoundingClientRect();
    return (
      point.x >= rect.left &&
      point.x <= rect.right &&
      point.y >= rect.top &&
      point.y <= rect.bottom
    );
  }

  async function handleDroppedPaths(
    paths: readonly string[],
    point: DropPoint,
  ): Promise<void> {
    const handle = editor;
    const tab = activeNoteTab;
    if (!handle || !tab || paths.length === 0) return;

    return withAutosavePaused(async () => {
      const notePath = tab.file.path;
      const root = fsIndex?.rootPath ?? null;
      const workspace = workspaceEpoch;
      const position =
        handle.view.posAtCoords(point) ?? handle.view.posAtCoords(point, false);
      const snippets: string[] = [];
      let imported = false;
      let failure: string | null = null;

      for (const path of paths) {
        try {
          const source = await fileMetadata(path);
          if (workspaceEpoch !== workspace) return;
          const image = isImageFile(source.path);
          let destination: string;
          if (image && shouldImportImage(source.path, notePath, root)) {
            const copied = await importMedia(source.path, notePath);
            if (workspaceEpoch !== workspace) return;
            destination = noteReferencePath(notePath, copied.path, root);
            imported = true;
          } else {
            destination = noteReferencePath(notePath, source.path, root);
          }
          snippets.push(
            image
              ? formatImageEmbed(destination)
              : formatFileReference(source.name, destination),
          );
        } catch (error) {
          if (workspaceEpoch !== workspace) return;
          failure = formatError(error);
        }
      }

      if (
        activeNoteTab?.file.path === notePath &&
        editor === handle &&
        snippets.length > 0
      ) {
        handle.insertAt(snippets.join("\n"), position);
        errorMessage = failure;
      } else if (failure !== null) {
        errorMessage = failure;
      }

      if (imported && root !== null) {
        await refreshTreeAfterMutation(root, workspace);
      }
    });
  }

  async function handleOpenPath(path: string) {
    if (!editor) return;
    const epoch = claimEpoch();
    clearAutosaveTimer();
    if (isImageFile(path)) {
      await openImageTab(path, epoch);
      return;
    }
    const existing = findTab(path);
    if (existing) {
      activateTab(existing.file.path, { focusEditor: false });
      return;
    }
    try {
      const note = await openNote(path);
      if (epoch !== stateEpoch) return;
      const alreadyOpen = findTab(note.file.path);
      if (alreadyOpen) {
        activateTab(alreadyOpen.file.path, { focusEditor: false });
        return;
      }
      flushAutosave();
      captureActiveEditorState();
      const newTab: NoteTab = {
        kind: "note",
        file: note.file,
        savedContent: note.content,
        dirty: false,
      };
      const cached = editorStates.get(note.file.path);
      if (cached && cached.doc.toString() !== note.content) {
        editorStates.delete(note.file.path);
      }
      tabs.push(newTab);
      showTabInEditor(newTab);
      errorMessage = null;
    } catch (error) {
      if (epoch !== stateEpoch) return;
      errorMessage = formatError(error);
    }
  }

  function openNoteMetadata(path: string): void {
    metadataModalPath = path;
  }

  function closeNoteMetadata(): void {
    metadataModalPath = null;
  }

  async function loadMetadataContent(path: string): Promise<string> {
    if (activeNoteTab?.file.path === path && editor) {
      return editor.getValue();
    }
    const note = await openNote(path);
    return note.content;
  }

  function loadModalMetadataContent(): Promise<string> {
    if (metadataModalPath === null) return Promise.resolve("");
    return loadMetadataContent(metadataModalPath);
  }

  function saveModalMetadataContent(content: string): Promise<void> {
    if (metadataModalPath === null) return Promise.resolve();
    return saveMetadataContent(metadataModalPath, content);
  }

  async function saveMetadataContent(
    path: string,
    content: string,
  ): Promise<void> {
    const existing = findTab(path);
    if (existing) {
      const epoch = claimEpoch();
      clearAutosaveTimer();
      if (activeNoteTab?.file.path === path && editor) {
        editor.setValue(content);
        existing.dirty = editor.getValue() !== existing.savedContent;
      } else {
        editorStates.delete(path);
        existing.savedContent = content;
        existing.dirty = false;
      }
      const saved = await saveTab(existing, epoch);
      clearAutosaveTimer();
      if (!saved) {
        throw new Error(errorMessage ?? "Could not save note metadata");
      }
      return;
    }
    const epoch = claimEpoch();
    clearAutosaveTimer();
    try {
      await saveNote(path, content);
    } catch (error) {
      if (epoch === stateEpoch) errorMessage = formatError(error);
      throw error instanceof Error ? error : new Error(formatError(error));
    }
    if (epoch !== stateEpoch) return;
    errorMessage = null;
    await refreshActiveTab();
  }

  function openCommandPalette() {
    if (paletteOpen) return;
    panelFocus.clearPrefix();
    keybindingRuntime?.clearPending();
    editorPending = null;
    pendingG = false;
    paletteOpen = true;
  }

  function closeCommandPalette() {
    if (!paletteOpen) return;
    paletteOpen = false;
    queueMicrotask(() => {
      if (!paletteOpen && !settingsActive && folderTree) editor?.view.focus();
    });
  }

  async function focusExistingPanel(panelId: string) {
    if (!folderTree) return;
    if (!layout.isPanelVisible(panelId)) {
      layout.togglePanelVisibility(panelId);
      await tick();
    }
    await focusPanel(panelId);
  }

  async function toggleFileManagerMode(): Promise<void> {
    if (!folderTree) return;
    const managerActive = layout.zones.some(
      (zone) => zone.id !== "main" && zone.activePanelId === "manager",
    );
    if (!layout.isPanelVisible("manager")) {
      layout.setPanelVisible("manager", true);
      layout.setZoneWidth("left", Math.max(layout.getZoneWidth("left"), 320));
      await focusPanel("manager");
      return;
    }
    if (managerActive) {
      layout.setPanelVisible("files", true);
      await focusPanel("files");
      return;
    }
    await focusPanel("manager");
  }

  function clearSearchHighlight() {
    const view = editor?.view;
    if (!view) return;
    view.contentDOM.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Escape",
        code: "Escape",
        bubbles: true,
        cancelable: true,
      }),
    );
  }

  function toggleReadingView() {
    readingMode = !readingMode;
    editor?.setMode(readingMode ? "reading" : "live");
  }

  const UNSAVED_SAVE = "Save";
  const UNSAVED_DISCARD = "Don't Save";
  const UNSAVED_CANCEL = "Cancel";

  function dialogChoiceLabel(result: unknown): string {
    if (typeof result === "string") return result;
    if (typeof result === "object" && result !== null && "Custom" in result) {
      const custom = (result as { Custom?: unknown }).Custom;
      if (typeof custom === "string") return custom;
    }
    return "";
  }

  async function closeCurrentWindow() {
    closingWindow = true;
    try {
      await getCurrentWindow().close();
    } catch (error) {
      closingWindow = false;
      errorMessage = formatError(error);
    }
  }

  async function promptUnsavedChanges(
    fileName: string,
  ): Promise<"save" | "discard" | "cancel"> {
    clearAutosaveTimer();
    unsavedPromptOpen = true;
    try {
      const label = dialogChoiceLabel(
        await message(
          `"${fileName}" has unsaved changes. Save before closing?`,
          {
            title: "Unsaved changes",
            kind: "warning",
            buttons: {
              yes: UNSAVED_SAVE,
              no: UNSAVED_DISCARD,
              cancel: UNSAVED_CANCEL,
            },
          },
        ),
      );
      if (label === UNSAVED_SAVE || label === "Yes") return "save";
      if (label === UNSAVED_DISCARD || label === "No") return "discard";
      return "cancel";
    } catch (error) {
      errorMessage = formatError(error);
      return "cancel";
    } finally {
      unsavedPromptOpen = false;
    }
  }

  async function confirmDirtyTabs(): Promise<boolean> {
    const dirtyTabs = tabs.filter(
      (tab): tab is NoteTab => tab.kind === "note" && tab.dirty,
    );
    if (dirtyTabs.length === 0) return true;
    const epoch = claimEpoch();
    captureActiveEditorState();
    for (const tab of dirtyTabs) {
      if (epoch !== stateEpoch) return false;
      const choice = await promptUnsavedChanges(tab.file.name);
      if (epoch !== stateEpoch) return false;
      if (choice === "cancel") return false;
      if (choice === "save") {
        const saved = await saveTab(tab, epoch);
        if (epoch !== stateEpoch || !saved) return false;
      } else {
        editorStates.delete(tab.file.path);
      }
    }
    return true;
  }

  async function closeTabByPath(path: string): Promise<void> {
    if (!editor) return;
    captureActiveEditorState();
    const initialTab = tabs.find(
      (tab) => tab.kind !== "settings" && tab.file.path === path,
    );
    if (!initialTab) return;
    if (initialTab.kind === "note" && initialTab.dirty) {
      const epoch = claimEpoch();
      const choice = await promptUnsavedChanges(initialTab.file.name);
      if (epoch !== stateEpoch) return;
      if (choice === "cancel") return;
      if (choice === "save") {
        const saved = await saveTab(initialTab, epoch);
        if (epoch !== stateEpoch || !saved) return;
      } else {
        editorStates.delete(path);
      }
    }
    const index = tabs.findIndex(
      (tab) => tab.kind !== "settings" && tab.file.path === path,
    );
    if (index === -1) return;
    const wasActive = activeTabId === path;
    if (!wasActive) {
      tabs.splice(index, 1);
      return;
    }
    tabs.splice(index, 1);
    const nextTab = tabs[Math.min(index, tabs.length - 1)] ?? null;
    if (nextTab) {
      showTab(nextTab);
      focusEditor();
    } else {
      activeTabId = null;
      imageNotePath = null;
      if (editor) editor.setState(editor.createState(""));
    }
  }

  async function closeOtherTabs(keepId: string) {
    const otherIds = tabs
      .filter((tab) => tabId(tab) !== keepId)
      .map((tab) => tabId(tab));
    for (const otherId of otherIds) {
      if (!tabs.some((tab) => tabId(tab) === otherId)) continue;
      await closeTabById(otherId);
      if (tabs.some((tab) => tabId(tab) === otherId)) return;
    }
  }

  function handleTabContextMenu(event: MouseEvent, tab: EditorTab) {
    const id = tabId(tab);
    const items: ContextMenuItem[] = [
      {
        id: "close-tab",
        label: "Close",
        icon: "close",
        run: () => closeTabById(id),
      },
      {
        id: "close-other-tabs",
        label: "Close others",
        icon: "close",
        disabled: tabs.length <= 1,
        run: () => closeOtherTabs(id),
      },
    ];
    if (tab.kind !== "settings") {
      items.push({
        id: "copy-path",
        label: "Copy path",
        icon: "copy-path",
        run: () => copyToClipboard(tab.file.path, "path"),
      });
    }
    if (tab.kind === "note") {
      items.push(
        {
          id: "configure-metadata-separator",
          label: "",
          separator: true,
        },
        {
          id: "configure-note-metadata",
          label: "Configure metadata",
          icon: "properties",
          run: () => openNoteMetadata(tab.file.path),
        },
      );
    }
    openContextMenu(event, items);
  }

  function handleWindowContextMenu(event: MouseEvent) {
    if (event.defaultPrevented) return;
    event.preventDefault();
  }

  async function closeTabById(id: string): Promise<void> {
    if (id !== SETTINGS_TAB_ID) {
      await closeTabByPath(id);
      return;
    }
    const index = tabs.findIndex((tab) => tab.kind === "settings");
    if (index === -1) return;
    const wasActive = activeTabId === SETTINGS_TAB_ID;
    tabs.splice(index, 1);
    if (!wasActive) return;
    const nextTab = tabs[Math.min(index, tabs.length - 1)] ?? null;
    if (nextTab) {
      showTab(nextTab);
      focusEditorAfterDisplay();
      return;
    }
    activeTabId = null;
    imageNotePath = null;
    if (editor) editor.setState(editor.createState(""));
  }

  async function requestQuit(force: boolean) {
    if (!force && !(await confirmDirtyTabs())) return;
    await closeCurrentWindow();
  }

  async function openDeveloperTools(): Promise<void> {
    try {
      await openDevtools();
    } catch (error) {
      errorMessage = formatError(error);
    }
  }

  function isEditorMenuOpen(): boolean {
    return (
      editor !== null &&
      editor.view.dom.querySelector(".cm-md-menu:not([hidden])") !== null
    );
  }

  function isKeyboardBlocked(): boolean {
    return contextMenu.open || paletteOpen || isEditorMenuOpen();
  }

  async function focusPanel(panelId: string) {
    if (!folderTree) return;
    const zone = layout.zoneForPanel(panelId);
    if (!zone) return;
    pendingG = false;
    editorPending = null;
    layout.setActivePanel(zone.id, panelId);
    focusedPanelId = panelId;
    await tick();
    layout.getPanelHandle(panelId)?.focus?.();
  }

  function handleFocusPanel(panelId: string) {
    void focusPanel(panelId);
  }

  function focusEditor() {
    pendingG = false;
    focusedPanelId = null;
    if (settingsActive) {
      document
        .querySelector<HTMLElement>(".settings-nav-item[aria-selected='true']")
        ?.focus();
      return;
    }
    if (!folderTree) return;
    if (activeImageTab) {
      imagePane?.focus();
      return;
    }
    editor?.view.focus();
  }

  function handleFocusZone(zoneId: ZoneId) {
    const zone = layout.zones.find((item) => item.id === zoneId);
    const panelId = zone?.activePanelId ?? null;
    if (panelId === null) return;
    pendingG = false;
    editorPending = null;
    focusedPanelId = panelId;
  }

  function focusAdjacentZone(direction: -1 | 1) {
    if (!folderTree) return;
    const currentZoneId =
      focusedPanelId === null
        ? "main"
        : (layout.zoneForPanel(focusedPanelId)?.id ?? "main");
    if (!currentZoneId) return;
    const currentIndex = layout.zones.findIndex(
      (zone) => zone.id === currentZoneId,
    );
    if (currentIndex === -1) return;
    for (
      let index = currentIndex + direction;
      index >= 0 && index < layout.zones.length;
      index += direction
    ) {
      const zone = layout.zones[index];
      if (zone.id === "main") {
        focusEditor();
        return;
      }
      if (zone.panels.length === 0) continue;
      const panelId =
        zone.activePanelId !== null && zone.panels.includes(zone.activePanelId)
          ? zone.activePanelId
          : zone.panels[0];
      if (panelId) {
        void focusPanel(panelId);
        return;
      }
    }
  }

  function focusLeft() {
    focusAdjacentZone(-1);
  }

  function focusRight() {
    focusAdjacentZone(1);
  }

  function focusActiveEditor(): EditorHandle | null {
    if (!activeNoteTab || !editor) return null;
    editor.view.focus();
    return editor;
  }

  function selectedEditorText(editorHandle: EditorHandle): string | null {
    const range = editorHandle.view.state.selection.main;
    if (range.empty) return null;
    return editorHandle.view.state.sliceDoc(range.from, range.to);
  }

  function undoEditor() {
    focusActiveEditor()?.undo();
  }

  function redoEditor() {
    focusActiveEditor()?.redo();
  }

  function selectAllEditor() {
    focusActiveEditor()?.selectAll();
  }

  async function copyEditorSelection(): Promise<void> {
    const target = focusActiveEditor();
    if (!target) return;
    const text = selectedEditorText(target);
    if (text === null) return;
    try {
      await writeClipboardText(text);
      errorMessage = null;
    } catch (error) {
      errorMessage = `Could not copy selection: ${formatError(error)}`;
    }
  }

  async function cutEditorSelection(): Promise<void> {
    const target = focusActiveEditor();
    if (!target) return;
    const text = selectedEditorText(target);
    if (text === null) return;
    const tabPath = activeNoteTab?.file.path;
    try {
      await writeClipboardText(text);
    } catch (error) {
      errorMessage = `Could not cut selection: ${formatError(error)}`;
      return;
    }
    if (activeNoteTab?.file.path !== tabPath) return;
    const range = target.view.state.selection.main;
    if (range.empty) return;
    target.view.dispatch({
      changes: { from: range.from, to: range.to, insert: "" },
      selection: { anchor: range.from },
      userEvent: "delete.cut",
    });
    errorMessage = null;
  }

  async function pasteEditorSelection(): Promise<void> {
    const target = focusActiveEditor();
    if (!target) return;
    const tabPath = activeNoteTab?.file.path;
    try {
      const text = await readClipboardText();
      if (!text || activeNoteTab?.file.path !== tabPath) return;
      target.view.dispatch({
        ...target.view.state.replaceSelection(text),
        userEvent: "input.paste",
      });
      errorMessage = null;
    } catch (error) {
      errorMessage = `Could not paste: ${formatError(error)}`;
    }
  }

  async function openSettingsAppearance() {
    openSettingsTab();
    await tick();
    settingsTab?.showAppearance();
  }

  async function openSettingsKeybindings() {
    openSettingsTab();
    await tick();
    settingsTab?.showKeybindings();
  }

  async function startTreeNewNote(dir?: string) {
    if (!folderTree) return;
    await focusExistingPanel("files");
    const handle = layout.getPanelHandle("files");
    if (dir) handle?.startNewNoteIn?.(dir);
    else handle?.startNewNote?.();
  }

  async function showTreeKeybindings() {
    if (!folderTree) return;
    await focusExistingPanel("files");
    layout.getPanelHandle("files")?.showHelp?.();
  }

  async function showAboutDialog() {
    try {
      await message(`chinuu ${packageJson.version}`, {
        title: "About chinuu",
        kind: "info",
        buttons: { ok: "OK" },
      });
    } catch (error) {
      errorMessage = formatError(error);
    }
  }

  const menus = $derived.by((): MenuBarMenu[] => [
    {
      id: "file",
      label: "File",
      items: [
        {
          id: "new-note",
          label: "New note",
          icon: "new-file",
          hint: "a in tree",
          disabled: folderTree === null,
          run: startTreeNewNote,
        },
        {
          id: "open-folder",
          label: "Open folder...",
          icon: "folder-open",
          hint: "Ctrl+O",
          run: openFolderDialog,
        },
        {
          id: "save-note",
          label: "Save note",
          icon: "save",
          hint: "Ctrl+S",
          disabled: activeNoteTab === null,
          run: async () => {
            await saveActiveFile();
          },
        },
        {
          id: "save-all",
          label: "Save all",
          icon: "save",
          disabled: !tabs.some((tab) => tab.kind === "note"),
          run: async () => {
            await saveAllFiles();
          },
        },
        {
          id: "close-tab",
          label: "Close tab",
          icon: "close",
          disabled: activeTabId === null,
          run: async () => {
            if (activeTabId !== null) await closeTabById(activeTabId);
          },
        },
        { id: "file-separator", label: "", separator: true },
        {
          id: "quit",
          label: "Quit",
          icon: "quit",
          run: () => requestQuit(false),
        },
      ],
    },
    {
      id: "edit",
      label: "Edit",
      items: [
        {
          id: "undo",
          label: "Undo",
          icon: "undo",
          hint: "Ctrl+Z",
          disabled: activeNoteTab === null,
          run: undoEditor,
        },
        {
          id: "redo",
          label: "Redo",
          icon: "redo",
          hint: "Ctrl+Y / Ctrl+Shift+Z",
          disabled: activeNoteTab === null,
          run: redoEditor,
        },
        { id: "edit-separator-1", label: "", separator: true },
        {
          id: "cut",
          label: "Cut",
          icon: "cut",
          hint: "Ctrl+X",
          disabled: activeNoteTab === null,
          run: cutEditorSelection,
        },
        {
          id: "copy",
          label: "Copy",
          icon: "copy",
          hint: "Ctrl+C",
          disabled: activeNoteTab === null,
          run: copyEditorSelection,
        },
        {
          id: "paste",
          label: "Paste",
          icon: "paste",
          hint: "Ctrl+V",
          disabled: activeNoteTab === null,
          run: pasteEditorSelection,
        },
        {
          id: "select-all",
          label: "Select all",
          icon: "select-all",
          hint: "Ctrl+A",
          disabled: activeNoteTab === null,
          run: selectAllEditor,
        },
        { id: "edit-separator-2", label: "", separator: true },
        {
          id: "command-palette",
          label: "Command palette",
          icon: "command",
          hint: ":",
          run: openCommandPalette,
        },
      ],
    },
    {
      id: "view",
      label: "View",
      items: [
        {
          id: "toggle-files-panel",
          label: "Files panel",
          icon: "folder",
          run: () => togglePanelVisibility("files"),
        },
        {
          id: "toggle-git-panel",
          label: "Git panel",
          icon: "git-branch",
          run: () => togglePanelVisibility("git"),
        },
        {
          id: "toggle-file-manager",
          label: "File manager",
          icon: "layout",
          hint: "Ctrl+Shift+M",
          disabled: folderTree === null,
          run: toggleFileManagerMode,
        },
        {
          id: "refresh",
          label: "Refresh",
          icon: "refresh",
          hint: "R in tree",
          disabled: folderTree === null,
          run: async () => {
            await refreshActiveTab();
          },
        },
        { id: "view-separator", label: "", separator: true },
        {
          id: "theme",
          label: "Theme",
          icon: "theme-swatch",
          run: openSettingsAppearance,
        },
        {
          id: "keybindings",
          label: "Keybindings",
          icon: "keyboard",
          run: openSettingsKeybindings,
        },
        {
          id: "settings",
          label: "Settings",
          icon: "properties",
          hint: "Ctrl+,",
          run: openSettingsTab,
        },
      ],
    },
    {
      id: "help",
      label: "Help",
      items: [
        {
          id: "tree-keybindings",
          label: "Tree keybindings",
          icon: "keyboard",
          hint: "? in tree",
          disabled: folderTree === null,
          run: showTreeKeybindings,
        },
        {
          id: "about",
          label: "About",
          icon: "info",
          run: showAboutDialog,
        },
      ],
    },
  ]);

  function focusTargets(): FocusTarget[] {
    const targets: FocusTarget[] = [];
    for (const zone of layout.zones) {
      if (zone.id === "main") {
        targets.push({ kind: "editor" });
        continue;
      }
      for (const panelId of zone.panels) {
        targets.push({ kind: "panel", panelId });
      }
    }
    return targets;
  }

  async function cyclePanelFocus() {
    if (!folderTree) {
      focusEditor();
      return;
    }
    const targets = focusTargets();
    if (targets.length === 0) return;
    const currentIndex = targets.findIndex((target) =>
      target.kind === "editor"
        ? focusedPanelId === null
        : target.panelId === focusedPanelId,
    );
    const next = targets[(currentIndex + 1) % targets.length];
    if (next.kind === "editor") {
      focusEditor();
    } else {
      await focusPanel(next.panelId);
    }
  }

  function isTextEntryTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    return (
      target.closest("a, input, textarea, select, [contenteditable='true']") !==
      null
    );
  }

  function isKeybindingTextEntry(target: EventTarget | null): boolean {
    let element: HTMLElement | null =
      target instanceof HTMLElement ? target : null;
    if (
      element === null ||
      element === document.body ||
      element === document.documentElement
    ) {
      element =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
    }
    if (element === null) return false;
    if (element.closest(".cm-content") !== null) {
      return editorVimMode === "insert" || editorVimMode === "replace";
    }
    return (
      element.closest("input, textarea, select, [contenteditable='true']") !==
        null || isTextEntryTarget(target)
    );
  }

  function keybindingScope(): KeyScope {
    if (settingsActive) return "settings";
    if (focusedPanelId === "files") return "files";
    if (focusedPanelId === "manager") return "manager";
    if (focusedPanelId !== null) return "panel";
    return folderTree ? "editor" : "global";
  }

  function isButtonTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    return target.closest("button") !== null;
  }

  function handlePanelKey(event: KeyboardEvent) {
    const panelId = focusedPanelId;
    if (!panelId) return;
    const panelHandle = layout.getPanelHandle(panelId);
    if (!panelHandle) return;
    if (panelHandle.handleKey?.(event)) {
      pendingG = false;
      event.preventDefault();
      return;
    }
    const { key } = event;
    if (key === "g") {
      event.preventDefault();
      if (pendingG) {
        pendingG = false;
        panelHandle.selectFirst?.();
      } else {
        pendingG = true;
      }
      return;
    }
    if (key === "G") {
      event.preventDefault();
      pendingG = false;
      panelHandle.selectLast?.();
      return;
    }
    pendingG = false;
    if (key === "j" || key === "ArrowDown") {
      event.preventDefault();
      panelHandle.selectNext?.();
    } else if (key === "k" || key === "ArrowUp") {
      event.preventDefault();
      panelHandle.selectPrevious?.();
    } else if (key === "Enter") {
      event.preventDefault();
      panelHandle.enterSelection?.();
    } else if (key === "h") {
      event.preventDefault();
      panelHandle.collapseSelection?.();
    } else if (key === "l") {
      event.preventDefault();
      panelHandle.expandSelection?.();
    }
  }

  function togglePanelVisibility(panelId: string) {
    const wasVisible = layout.isPanelVisible(panelId);
    layout.togglePanelVisibility(panelId);
    if (wasVisible && focusedPanelId === panelId) {
      focusedPanelId = null;
    }
  }

  /**
   * Table handles, borders, cells and menus own their focus.
   *
   * Calling `focusEditor()` on pointerdown inside them makes the root editor
   * regain focus, and `codemirror-markdown-tables` reacts to that focus change
   * by rebuilding the table widget (`table.focus`). The element under the
   * pointer is replaced mid-gesture, so pointer capture and the pointerup
   * listener are lost: handle menus never open and append/drag handles do
   * nothing.
   */
  function isTableControlTarget(target: HTMLElement): boolean {
    return (
      target.closest(".tbl-table-widget, .tbl-menu-tooltip, .tbl-menu") !== null
    );
  }

  function handlePointerDown(event: PointerEvent) {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    editorPending = null;
    if (paletteOpen) {
      if (!target.closest(".command-palette")) closeCommandPalette();
      return;
    }
    if (target.closest(".zone-resize-handle")) return;
    if (target.closest(".editor-tab-strip")) return;
    if (target.closest(".settings-pane")) return;
    const zoneElement = target.closest<HTMLElement>("[data-zone-id]");
    if (zoneElement) {
      if (target.closest(".zone-tabs")) return;
      const zoneId = zoneElement.dataset.zoneId;
      const zone = layout.zones.find((item) => item.id === zoneId);
      const activePanelId = zone?.activePanelId ?? null;
      if (activePanelId) {
        focusedPanelId = activePanelId;
        pendingG = false;
        if (!isTextEntryTarget(target)) {
          layout.getPanelHandle(activePanelId)?.focus?.();
        }
      }
      return;
    }
    if (target.closest(".editor-area")) {
      if (isTableControlTarget(target)) {
        // Leave panel-focus state behind without stealing focus from the table.
        focusedPanelId = null;
        pendingG = false;
        return;
      }
      focusEditor();
    }
  }

  function handleKeydown(event: KeyboardEvent) {
    if (
      (event.ctrlKey || event.metaKey) &&
      event.shiftKey &&
      !event.altKey &&
      (event.key.toLowerCase() === "i" || event.key.toLowerCase() === "c")
    ) {
      event.preventDefault();
      void openDeveloperTools();
      return;
    }
    if (isKeyboardBlocked()) return;
    if (panelFocus.isArmed() && !isPanelFocusChord(event)) {
      panelFocus.clearPrefix();
    }
    if (
      (event.ctrlKey || event.metaKey) &&
      event.shiftKey &&
      !event.altKey &&
      event.key.toLowerCase() === "m"
    ) {
      event.preventDefault();
      void toggleFileManagerMode();
      return;
    }
    if (
      event.key === "Tab" &&
      event.ctrlKey &&
      !event.metaKey &&
      !event.altKey
    ) {
      event.preventDefault();
      cycleTab(event.shiftKey ? -1 : 1);
      return;
    }
    if (
      event.key.toLowerCase() === "o" &&
      (event.ctrlKey || event.metaKey) &&
      !event.altKey
    ) {
      event.preventDefault();
      void openFolderDialog();
      return;
    }

    if (
      event.key === "," &&
      (event.ctrlKey || event.metaKey) &&
      !event.altKey
    ) {
      event.preventDefault();
      openSettingsTab();
      return;
    }

    const modifier = event.metaKey || event.ctrlKey;
    if (modifier && !event.altKey && event.key.toLowerCase() === "s") {
      event.preventDefault();
      void saveActiveFile();
      return;
    }

    const resizeHandle =
      event.target instanceof HTMLElement
        ? event.target.closest<HTMLElement>(".zone-resize-handle")
        : null;
    if (resizeHandle && !event.ctrlKey && !event.metaKey && !event.altKey) {
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        const zoneId = resizeHandle.dataset.resizeZone;
        if (zoneId === "left" || zoneId === "right") {
          const direction = zoneId === "left" ? 1 : -1;
          const step =
            (event.key === "ArrowRight" ? direction : -direction) *
            SIDE_ZONE_KEYBOARD_STEP;
          layout.setZoneWidth(zoneId, layout.getZoneWidth(zoneId) + step);
        }
        return;
      }
    }

    if (settingsActive) {
      if (event.key === "Escape") keybindingRuntime?.clearPending();
      if (
        event.key === "Escape" &&
        focusedPanelId !== null &&
        layout.getPanelHandle(focusedPanelId)?.handleKey?.(event)
      ) {
        event.preventDefault();
      }
      return;
    }
    if (!folderTree) {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (isTextEntryTarget(event.target)) return;
      const onStartAction =
        event.target instanceof HTMLElement &&
        event.target.closest(".start-action") !== null;
      if (
        event.key === "Enter" &&
        isButtonTarget(event.target) &&
        !onStartAction
      ) {
        return;
      }
      if (event.key === "j" || event.key === "ArrowDown") {
        event.preventDefault();
        startScreen?.selectNext();
      } else if (event.key === "k" || event.key === "ArrowUp") {
        event.preventDefault();
        startScreen?.selectPrevious();
      } else if (event.key === "Enter") {
        event.preventDefault();
        startScreen?.enterSelection();
      }
      return;
    }
    if (focusedPanelId === null) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (isTextEntryTarget(event.target)) return;
    if (event.key === "Enter" && isButtonTarget(event.target)) return;
    handlePanelKey(event);
  }
</script>

<svelte:window
  onkeydown={handleKeydown}
  onpointerdown={handlePointerDown}
  oncontextmenu={handleWindowContextMenu}
/>

<div class="app">
  <MenuBar
    appName="chinuu"
    {menus}
    folderName={folderTree?.folder.name ?? null}
    folderPath={folderTree?.folder.path ?? null}
    noteName={activeFile?.name ?? null}
    {dirty}
    {settingsActive}
  />

  {#if errorMessage}
    <div class="error-bar" role="alert">
      <span>{errorMessage}</span>
      <button
        type="button"
        class="error-dismiss"
        title="Dismiss error"
        aria-label="Dismiss error"
        onclick={() => (errorMessage = null)}
      >
        {@render iconClose()}
      </button>
    </div>
  {/if}

  <div class="workspace">
    {#if folderTree && layout.shouldRenderZone("left")}
      <Sidebar
        zoneId="left"
        {focusedPanelId}
        {folderTree}
        activeFilePath={activeFile?.path ?? null}
        {gitEntries}
        gitPushState={gitPushInfo}
        {gitNoRepo}
        {gitLoading}
        onOpenFile={handleOpenFile}
        onConfigureMetadata={openNoteMetadata}
        onOpenPath={handleOpenPath}
        onStage={handleGitStage}
        onUnstage={handleGitUnstage}
        onDiscard={handleGitDiscard}
        onDiscardAll={handleGitDiscardAll}
        onCommit={handleGitCommit}
        onPush={handleGitPush}
        onCopy={copyToClipboard}
        onCreateFile={createTreeFile}
        onCreateFolder={createTreeFolder}
        onRename={renameTreeEntry}
        onTrash={trashTreeEntry}
        onDeletePermanently={deleteTreeEntryPermanently}
        onPaste={pasteTreeEntry}
        onMove={moveTreeEntry}
        onTreeError={handleTreeError}
        onConfirmDiscard={confirmDiscard}
        onConfirmDiscardAll={confirmDiscardAll}
        onRefresh={refreshActiveTab}
        onOpenFolder={openFolderDialog}
        onFocusPanel={handleFocusPanel}
        onFocusZone={handleFocusZone}
      />
    {/if}

    <main class="editor-area" class:focused={focusedPanelId === null}>
      {#if tabs.length > 0}
        <div class="editor-tab-strip" role="tablist" aria-label="Open tabs">
          {#each tabs as tab (tabId(tab))}
            {@const isActive = tabId(tab) === activeTabId}
            <div
              class="editor-tab"
              class:active={isActive}
              class:settings-tab={tab.kind === "settings"}
              role="tab"
              aria-selected={isActive}
              tabindex={isActive ? 0 : -1}
              title={tab.kind === "settings" ? "Settings" : tab.file.path}
              onclick={() => activateTab(tabId(tab), { focusEditor: true })}
              oncontextmenu={(event) => handleTabContextMenu(event, tab)}
              onkeydown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  activateTab(tabId(tab), { focusEditor: true });
                }
              }}
              onmousedown={(event) => {
                if (event.button === 1) event.preventDefault();
              }}
              onauxclick={(event) => {
                if (event.button === 1) {
                  event.preventDefault();
                  event.stopPropagation();
                  void closeTabById(tabId(tab));
                }
              }}
            >
              {#if tab.kind === "settings"}
                <span class="editor-tab-name">Settings</span>
              {:else}
                <span class="editor-tab-name">{tab.file.name}</span>
                {#if tab.kind === "note" && tab.dirty}
                  <span
                    class="editor-tab-dirty dirty-dot"
                    title="Unsaved changes"
                  >
                    ●
                  </span>
                {/if}
              {/if}
              <button
                type="button"
                class="editor-tab-close"
                title="Close tab"
                aria-label={tab.kind === "settings"
                  ? "Close Settings"
                  : `Close ${tab.file.name}`}
                onclick={(event) => {
                  event.stopPropagation();
                  void closeTabById(tabId(tab));
                }}
              >
                {@render iconClose()}
              </button>
            </div>
          {/each}
        </div>
      {/if}
      <div
        class="editor-pane"
        class:settings-hidden={settingsActive}
        class:image-hidden={activeImageTab !== null}
        bind:this={editorPane}
      ></div>
      {#if activeImageTab}
        <div class="image-pane" bind:this={imagePane} tabindex="-1">
          <img
            class="image-preview"
            src={activeImageTab.src}
            alt={activeImageTab.file.name}
            draggable="false"
          />
        </div>
      {/if}
      {#if settingsActive}
        <div class="settings-pane">
          <SettingsTab bind:this={settingsTab} />
        </div>
      {/if}

      {#if !settingsActive}
        {#if !folderTree}
          <StartScreen
            bind:this={startScreen}
            {recentFolders}
            onOpenFolder={openFolderDialog}
            onOpenRecent={openRecentFolder}
            onSettings={openSettingsTab}
            onQuit={() => requestQuit(false)}
          />
        {:else if !activeFile}
          <div class="placeholder">
            <p>Select a note or image in the sidebar.</p>
          </div>
        {/if}
      {/if}
      {#if dropTargetActive}
        <div class="editor-drop-overlay" aria-hidden="true">
          Drop to embed or link
        </div>
      {/if}
    </main>

    {#if folderTree && layout.shouldRenderZone("right")}
      <Sidebar
        zoneId="right"
        {focusedPanelId}
        {folderTree}
        activeFilePath={activeFile?.path ?? null}
        {gitEntries}
        gitPushState={gitPushInfo}
        {gitNoRepo}
        {gitLoading}
        onOpenFile={handleOpenFile}
        onConfigureMetadata={openNoteMetadata}
        onOpenPath={handleOpenPath}
        onStage={handleGitStage}
        onUnstage={handleGitUnstage}
        onDiscard={handleGitDiscard}
        onDiscardAll={handleGitDiscardAll}
        onCommit={handleGitCommit}
        onPush={handleGitPush}
        onCopy={copyToClipboard}
        onCreateFile={createTreeFile}
        onCreateFolder={createTreeFolder}
        onRename={renameTreeEntry}
        onTrash={trashTreeEntry}
        onDeletePermanently={deleteTreeEntryPermanently}
        onPaste={pasteTreeEntry}
        onMove={moveTreeEntry}
        onTreeError={handleTreeError}
        onConfirmDiscard={confirmDiscard}
        onConfirmDiscardAll={confirmDiscardAll}
        onRefresh={refreshActiveTab}
        onOpenFolder={openFolderDialog}
        onFocusPanel={handleFocusPanel}
        onFocusZone={handleFocusZone}
      />
    {/if}
  </div>
</div>

{#if metadataModalPath !== null}
  {@const modalPath = metadataModalPath}
  <NoteMetadataModal
    path={modalPath}
    loadContent={loadModalMetadataContent}
    onSave={saveModalMetadataContent}
    onClose={closeNoteMetadata}
  />
{/if}

{#if paletteOpen}
  <CommandPalette onClose={closeCommandPalette} />
{/if}

<ContextMenu />

<WhichKeyOverlay pending={whichKey} />
