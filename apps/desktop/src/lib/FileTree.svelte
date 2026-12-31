<script lang="ts">
  import { tick } from "svelte";
  import type { ChinuuFile } from "@chinuu/api";
  import FileIcon from "../icons/FileIcon.svelte";
  import { openContextMenu } from "./contextMenu.svelte.ts";
  import TreeNameInput from "./TreeNameInput.svelte";
  import {
    encodeTreeDrag,
    parseTreeDrag,
    TREE_DRAG_MIME,
    treeDragEntry,
    validateTreeDrop,
  } from "./treeDrag";
  import { treeDrag } from "./treeDrag.svelte.ts";
  import {
    iconChevronDown,
    iconChevronRight,
    iconFolder,
    iconFolderOpen,
  } from "../icons/ui";
  import { isSingleNormalName, type FolderTree } from "./tree";

  const EXPANDED_STORAGE_PREFIX = "chinuu.expandedFolders:";

  function expandedStorageKey(rootPath: string): string {
    return `${EXPANDED_STORAGE_PREFIX}${rootPath}`;
  }

  function collectFolderPaths(tree: FolderTree): string[] {
    const paths: string[] = [];
    function visit(current: FolderTree) {
      for (const folder of current.folders) {
        paths.push(folder.folder.path);
        visit(folder);
      }
    }
    visit(tree);
    return paths;
  }

  function loadExpandedFolders(
    rootPath: string,
    tree: FolderTree,
  ): Record<string, boolean> {
    const expanded: Record<string, boolean> = {};
    const existingPaths = collectFolderPaths(tree);
    try {
      const raw = localStorage.getItem(expandedStorageKey(rootPath));
      if (!raw) return expanded;
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return expanded;
      for (const path of parsed) {
        if (typeof path === "string" && existingPaths.includes(path)) {
          expanded[path] = true;
        }
      }
    } catch {
      // localStorage unavailable or corrupt; folders stay collapsed.
    }
    return expanded;
  }

  function persistExpandedFolders(
    rootPath: string,
    expanded: Record<string, boolean>,
    tree: FolderTree,
  ) {
    const existingPaths = collectFolderPaths(tree);
    for (const path of Object.keys(expanded)) {
      if (!existingPaths.includes(path)) delete expanded[path];
    }
    try {
      const paths = Object.keys(expanded).filter((path) => expanded[path]);
      localStorage.setItem(expandedStorageKey(rootPath), JSON.stringify(paths));
    } catch {
      // localStorage unavailable; folding still works for this session.
    }
  }

  function isSameOrWithin(path: string, target: string): boolean {
    return (
      path === target ||
      path.startsWith(`${target}/`) ||
      path.startsWith(`${target}\\`)
    );
  }

  const {
    node,
    onOpenFile,
    onConfigureMetadata,
    onCopy,
    onCreateFile,
    onCreateFolder,
    onRename,
    onTrash,
    onDeletePermanently,
    onPaste,
    onMove,
    onError,
    onRefresh,
  }: {
    node: FolderTree;
    onOpenFile: (file: ChinuuFile) => void;
    onConfigureMetadata: (path: string) => void;
    onCopy: (text: string, label: string) => void;
    onCreateFile: (dir: string, name: string) => Promise<string | null>;
    onCreateFolder: (dir: string, name: string) => Promise<string | null>;
    onRename: (
      path: string,
      isFolder: boolean,
      newName: string,
    ) => Promise<string | null>;
    onTrash: (path: string, isFolder: boolean) => Promise<boolean>;
    onDeletePermanently: (path: string, isFolder: boolean) => Promise<boolean>;
    onPaste: (
      mode: "copy" | "cut",
      sourcePath: string,
      destDir: string,
    ) => Promise<string | null>;
    onMove: (
      sourcePath: string,
      isFolder: boolean,
      destDir: string,
    ) => Promise<string | null>;
    onError: (message: string) => void;
    onRefresh: () => void | Promise<void>;
  } = $props();

  type TreeRow =
    | {
        kind: "folder";
        path: string;
        name: string;
        depth: number;
        expanded: boolean;
      }
    | {
        kind: "file";
        path: string;
        parentPath: string;
        name: string;
        depth: number;
        file: ChinuuFile;
      };

  type TreeEditing =
    | { kind: "create"; dir: string; initialValue: string }
    | { kind: "create-folder"; dir: string; initialValue: string }
    | {
        kind: "rename";
        path: string;
        isFolder: boolean;
        initialValue: string;
      };

  type ClipboardMark = {
    mode: "copy" | "cut";
    path: string;
    name: string;
  };

  const TREE_HELP: readonly { keys: string; action: string }[] = [
    { keys: "j / ArrowDown", action: "Select next entry" },
    { keys: "k / ArrowUp", action: "Select previous entry" },
    { keys: "gg / G", action: "Select first / last entry" },
    { keys: "Enter", action: "Open file or toggle folder" },
    { keys: "h / l", action: "Collapse / expand selected folder" },
    { keys: "a", action: "New file (end with / for a folder)" },
    { keys: "A", action: "New folder" },
    { keys: "r", action: "Rename selected file or folder" },
    { keys: "d", action: "Move selected entry to trash" },
    { keys: "D", action: "Delete selected entry permanently" },
    { keys: "c / x", action: "Mark file to copy / cut" },
    { keys: "p", action: "Paste into selected folder or file parent" },
    { keys: "drag", action: "Move entry into a folder" },
    { keys: "y / Y", action: "Yank file name / absolute path" },
    { keys: ".", action: "Set tree root to hovered folder" },
    { keys: "Backspace", action: "Navigate tree root up one folder" },
    { keys: "R", action: "Refresh folder" },
    { keys: "z / Z", action: "Collapse / expand all folders" },
    { keys: "?", action: "Show this help" },
    { keys: "Esc", action: "Cancel input or close help" },
  ];

  let expanded = $state<Record<string, boolean>>({});
  let selectionIndex = $state(0);
  let container = $state<HTMLDivElement | null>(null);
  let lastRootPath: string | null = null;
  let editing = $state<TreeEditing | null>(null);
  let clipboardMark = $state<ClipboardMark | null>(null);
  let helpOpen = $state(false);
  let pendingSelectPath = $state<string | null>(null);
  let hoveredPath = $state<string | null>(null);
  let viewRootPath = $state<string | null>(null);
  let dragOverPath = $state<string | null>(null);
  let dragOverValid = $state(true);

  function findFolderTree(
    current: FolderTree,
    path: string,
  ): FolderTree | null {
    if (current.folder.path === path) return current;
    for (const child of current.folders) {
      const found = findFolderTree(child, path);
      if (found) return found;
    }
    return null;
  }

  const activeRoot = $derived(
    viewRootPath ? (findFolderTree(node, viewRootPath) ?? node) : node,
  );
  const rows = $derived(flattenRows(activeRoot, expanded));

  $effect(() => {
    const rootPath = node.folder.path;
    if (rootPath === lastRootPath) return;
    lastRootPath = rootPath;
    expanded = loadExpandedFolders(rootPath, node);
    selectionIndex = 0;
    editing = null;
    clipboardMark = null;
    helpOpen = false;
    pendingSelectPath = null;
    hoveredPath = null;
    viewRootPath = null;
  });

  $effect(() => {
    if (viewRootPath !== null && findFolderTree(node, viewRootPath) === null) {
      viewRootPath = null;
    }
  });

  let lastViewRootPath: string | null = null;
  $effect(() => {
    const rootPath = activeRoot.folder.path;
    const rootChanged = rootPath !== lastViewRootPath;
    if (rootChanged) {
      lastViewRootPath = rootPath;
      hoveredPath = null;
    }
    const target = pendingSelectPath;
    if (target !== null) {
      const index = rows.findIndex((row) => row.path === target);
      if (index >= 0) {
        selectionIndex = index;
        pendingSelectPath = null;
        container?.focus();
        return;
      }
      if (!rootChanged) return;
      pendingSelectPath = null;
    }
    if (rootChanged) selectionIndex = 0;
  });

  $effect(() => {
    const maxIndex = Math.max(0, rows.length - 1);
    if (selectionIndex > maxIndex) {
      selectionIndex = maxIndex;
    }
  });

  function formatSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function flattenRows(
    tree: FolderTree,
    expandedFolders: Record<string, boolean>,
  ): TreeRow[] {
    const result: TreeRow[] = [];

    function visit(current: FolderTree, depth: number) {
      for (const folder of current.folders) {
        const isExpanded = expandedFolders[folder.folder.path] === true;
        result.push({
          kind: "folder",
          path: folder.folder.path,
          name: folder.folder.name,
          depth,
          expanded: isExpanded,
        });
        if (isExpanded) visit(folder, depth + 1);
      }
      for (const file of current.files) {
        result.push({
          kind: "file",
          path: file.path,
          parentPath: current.folder.path,
          name: file.name,
          depth,
          file,
        });
      }
    }

    visit(tree, 0);
    return result;
  }

  function toggleFolder(path: string) {
    expanded[path] = !expanded[path];
    persistExpandedFolders(node.folder.path, expanded, node);
  }

  function setAllExpanded(value: boolean) {
    const next: Record<string, boolean> = { ...expanded };
    const paths = collectFolderPaths(activeRoot);
    if (activeRoot.folder.path !== node.folder.path) {
      paths.push(activeRoot.folder.path);
    }
    for (const path of paths) {
      if (value) next[path] = true;
      else delete next[path];
    }
    expanded = next;
    persistExpandedFolders(node.folder.path, expanded, node);
  }

  function expandFolder(path: string) {
    if (path === activeRoot.folder.path) return;
    function visit(current: FolderTree, ancestors: string[]): boolean {
      if (current.folder.path === path) {
        for (const ancestor of ancestors) {
          if (ancestor !== activeRoot.folder.path) expanded[ancestor] = true;
        }
        expanded[path] = true;
        return true;
      }
      for (const child of current.folders) {
        if (visit(child, [...ancestors, current.folder.path])) return true;
      }
      return false;
    }
    if (!visit(activeRoot, [])) return;
    persistExpandedFolders(node.folder.path, expanded, node);
  }

  function findTreeEntry(
    targetPath: string,
  ): { name: string; isFolder: boolean; parentPath: string } | null {
    function visit(
      current: FolderTree,
    ): { name: string; isFolder: boolean; parentPath: string } | null {
      if (current.folder.path === targetPath) {
        return {
          name: current.folder.name,
          isFolder: true,
          parentPath: current.folder.path,
        };
      }
      for (const folder of current.folders) {
        if (folder.folder.path === targetPath) {
          return {
            name: folder.folder.name,
            isFolder: true,
            parentPath: current.folder.path,
          };
        }
        const nested = visit(folder);
        if (nested) return nested;
      }
      for (const file of current.files) {
        if (file.path === targetPath) {
          return {
            name: file.name,
            isFolder: false,
            parentPath: current.folder.path,
          };
        }
      }
      return null;
    }
    return visit(node);
  }

  function closeEditing() {
    editing = null;
    void tick().then(() => {
      if (!editing) container?.focus();
    });
  }

  function cancelEditing() {
    closeEditing();
  }

  function closeHelp() {
    helpOpen = false;
    void tick().then(() => container?.focus());
  }

  function selectedRow(): TreeRow | undefined {
    return rows[selectionIndex];
  }

  function creationDir(): string {
    const row = selectedRow();
    if (!row) return activeRoot.folder.path;
    return row.kind === "folder" ? row.path : row.parentPath;
  }

  function isWithinFolder(rootPath: string, path: string): boolean {
    return (
      path === rootPath ||
      path.startsWith(`${rootPath}/`) ||
      path.startsWith(`${rootPath}\\`)
    );
  }

  function setRootToHovered() {
    const row = hoveredPath
      ? rows.find((item) => item.path === hoveredPath)
      : undefined;
    if (!row || row.kind !== "folder") return;
    pendingSelectPath = null;
    viewRootPath = row.path;
  }

  function navigateUp() {
    if (viewRootPath === null) return;
    const currentRootPath = activeRoot.folder.path;
    if (currentRootPath === node.folder.path) return;
    const entry = findTreeEntry(currentRootPath);
    const parentPath = entry?.parentPath;
    if (!parentPath || parentPath === currentRootPath) return;
    pendingSelectPath = currentRootPath;
    viewRootPath = parentPath === node.folder.path ? null : parentPath;
  }

  function openCreate(forceFolder: boolean) {
    openCreateIn(creationDir(), forceFolder);
  }

  function openCreateIn(dir: string, forceFolder: boolean) {
    editing = {
      kind: forceFolder ? "create-folder" : "create",
      dir,
      initialValue: "",
    };
  }

  function openRename() {
    const row = selectedRow();
    if (!row) return;
    if (row.path === node.folder.path) {
      onError("Cannot rename the workspace root");
      return;
    }
    editing = {
      kind: "rename",
      path: row.path,
      isFolder: row.kind === "folder",
      initialValue: row.name,
    };
  }

  function parseCreateName(
    raw: string,
    forceFolder: boolean,
  ): { name: string; folder: boolean } | null {
    const trimmed = raw.trim();
    let folder = forceFolder;
    let name = trimmed;
    if (name.endsWith("/")) {
      folder = true;
      name = name.slice(0, -1);
    }
    if (!isSingleNormalName(name)) return null;
    return { name, folder };
  }

  async function submitEditing(raw: string) {
    const current = editing;
    if (!current) return;
    if (current.kind === "rename") {
      const name = raw.trim();
      if (!isSingleNormalName(name)) {
        onError("Invalid name: enter a single file or folder name");
        return;
      }
      const root = node.folder.path;
      const renamedPath = await onRename(current.path, current.isFolder, name);
      if (node.folder.path !== root || !renamedPath) return;
      if (clipboardMark && isSameOrWithin(clipboardMark.path, current.path)) {
        clipboardMark = null;
      }
      closeEditing();
      pendingSelectPath = renamedPath;
      return;
    }

    const parsed = parseCreateName(raw, current.kind === "create-folder");
    if (!parsed) {
      onError("Invalid name: enter a single file or folder name");
      return;
    }
    const root = node.folder.path;
    const createdPath = parsed.folder
      ? await onCreateFolder(current.dir, parsed.name)
      : await onCreateFile(current.dir, parsed.name);
    if (node.folder.path !== root || !createdPath) return;
    closeEditing();
    expandFolder(current.dir);
    pendingSelectPath = createdPath;
  }

  function markSelected(mode: "copy" | "cut") {
    const row = selectedRow();
    if (!row || row.kind !== "file") return;
    clipboardMark = { mode, path: row.path, name: row.name };
  }

  async function pasteMarked() {
    const mark = clipboardMark;
    if (!mark) return;
    clipboardMark = null;
    const row = selectedRow();
    const destDir = row
      ? row.kind === "folder"
        ? row.path
        : row.parentPath
      : activeRoot.folder.path;
    const root = node.folder.path;
    const pastedPath = await onPaste(mark.mode, mark.path, destDir);
    if (node.folder.path !== root || !pastedPath) return;
    expandFolder(destDir);
    pendingSelectPath = pastedPath;
  }

  async function trashSelected() {
    const row = selectedRow();
    if (!row) return;
    if (row.path === node.folder.path) {
      onError("Cannot delete the workspace root");
      return;
    }
    const root = node.folder.path;
    const ok = await onTrash(row.path, row.kind === "folder");
    if (node.folder.path !== root) return;
    if (ok && clipboardMark && isSameOrWithin(clipboardMark.path, row.path)) {
      clipboardMark = null;
    }
    void tick().then(() => container?.focus());
  }

  async function deleteSelectedPermanently() {
    const row = selectedRow();
    if (!row) return;
    if (row.path === node.folder.path) {
      onError("Cannot delete the workspace root");
      return;
    }
    const root = node.folder.path;
    const ok = await onDeletePermanently(row.path, row.kind === "folder");
    if (node.folder.path !== root) return;
    if (ok && clipboardMark && isSameOrWithin(clipboardMark.path, row.path)) {
      clipboardMark = null;
    }
    void tick().then(() => container?.focus());
  }

  function yank(absolute: boolean) {
    const row = selectedRow();
    if (!row) return;
    onCopy(absolute ? row.path : row.name, absolute ? "path" : "name");
  }

  export function handleKey(event: KeyboardEvent): boolean {
    if (helpOpen) {
      if (!event.repeat && (event.key === "Escape" || event.key === "?")) {
        event.preventDefault();
        closeHelp();
      }
      return true;
    }
    if (editing) {
      if (!event.repeat && event.key === "Escape") cancelEditing();
      return true;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return false;
    const { key } = event;
    const claimed =
      key === "a" ||
      key === "A" ||
      key === "r" ||
      key === "d" ||
      key === "D" ||
      key === "c" ||
      key === "x" ||
      key === "p" ||
      key === "y" ||
      key === "Y" ||
      key === "." ||
      key === "Backspace" ||
      key === "R" ||
      key === "z" ||
      key === "Z" ||
      key === "?";
    if (!claimed) return false;
    if (event.repeat) return true;
    switch (key) {
      case "a":
        openCreate(false);
        return true;
      case "A":
        openCreate(true);
        return true;
      case "r":
        openRename();
        return true;
      case "d":
        void trashSelected();
        return true;
      case "D":
        void deleteSelectedPermanently();
        return true;
      case "c":
        markSelected("copy");
        return true;
      case "x":
        markSelected("cut");
        return true;
      case "p":
        void pasteMarked();
        return true;
      case "y":
        yank(false);
        return true;
      case "Y":
        yank(true);
        return true;
      case ".":
        setRootToHovered();
        return true;
      case "Backspace":
        navigateUp();
        return true;
      case "R":
        void onRefresh();
        return true;
      case "z":
        setAllExpanded(false);
        return true;
      case "Z":
        setAllExpanded(true);
        return true;
      case "?":
        helpOpen = true;
        return true;
      default:
        return false;
    }
  }

  export function startNewNote() {
    openCreate(false);
  }

  export function startNewNoteIn(dir: string) {
    if (!isWithinFolder(activeRoot.folder.path, dir)) viewRootPath = null;
    openCreateIn(dir, false);
  }

  export function startRename(path: string) {
    if (path === node.folder.path) {
      onError("Cannot rename the workspace root");
      return;
    }
    const entry = findTreeEntry(path);
    if (!entry) return;
    if (!isWithinFolder(activeRoot.folder.path, path)) viewRootPath = null;
    if (entry.isFolder) expandFolder(entry.parentPath);
    editing = {
      kind: "rename",
      path,
      isFolder: entry.isFolder,
      initialValue: entry.name,
    };
  }

  export function showHelp() {
    helpOpen = true;
  }

  export function focus() {
    container?.focus();
  }

  export function select(index: number) {
    if (rows.length === 0) {
      selectionIndex = 0;
      return;
    }
    selectionIndex = Math.min(Math.max(index, 0), rows.length - 1);
  }

  export function selectNext() {
    select(selectionIndex + 1);
  }

  export function selectPrevious() {
    select(selectionIndex - 1);
  }

  export function selectFirst() {
    select(0);
  }

  export function selectLast() {
    select(rows.length - 1);
  }

  export function enterSelection() {
    const row = rows[selectionIndex];
    if (!row) return;
    if (row.kind === "folder") {
      toggleFolder(row.path);
    } else {
      onOpenFile(row.file);
    }
  }

  export function collapseSelection() {
    const row = rows[selectionIndex];
    if (row?.kind === "folder") {
      expanded[row.path] = false;
      persistExpandedFolders(node.folder.path, expanded, node);
    }
  }

  export function expandSelection() {
    const row = rows[selectionIndex];
    if (row?.kind === "folder") {
      expanded[row.path] = true;
      persistExpandedFolders(node.folder.path, expanded, node);
    }
  }

  function selectRow(row: TreeRow) {
    const index = rows.findIndex((item) => item.path === row.path);
    if (index >= 0) selectionIndex = index;
  }

  function handleTreeContextMenu(event: MouseEvent) {
    const target = event.target;
    if (
      target instanceof HTMLElement &&
      target.closest(
        ".tree-row, .tree-name-editor, .tree-help-overlay, input, textarea, select, [contenteditable='true']",
      )
    ) {
      return;
    }
    const dir = activeRoot.folder.path;
    openContextMenu(event, [
      {
        id: "new-note-here",
        label: "New note",
        icon: "new-file",
        run: () => openCreateIn(dir, false),
      },
      {
        id: "new-folder-here",
        label: "New folder",
        icon: "new-folder",
        run: () => openCreateIn(dir, true),
      },
      {
        id: "tree-menu-separator",
        label: "",
        separator: true,
      },
      {
        id: "refresh",
        label: "Refresh",
        icon: "refresh",
        run: () => onRefresh(),
      },
    ]);
  }

  function handleRowContextMenu(event: MouseEvent, row: TreeRow) {
    if (row.kind === "file") {
      openContextMenu(event, [
        {
          id: "open",
          label: "Open",
          icon: "file-text",
          run: () => onOpenFile(row.file),
        },
        {
          id: "new-note-in-folder",
          label: "New note",
          icon: "new-file",
          run: () => openCreateIn(row.parentPath, false),
        },
        {
          id: "rename",
          label: "Rename",
          icon: "edit",
          run: () => {
            selectRow(row);
            openRename();
          },
        },
        {
          id: "copy-path",
          label: "Copy path",
          icon: "copy-path",
          run: () => onCopy(row.path, "path"),
        },
        {
          id: "copy-name",
          label: "Copy name",
          icon: "copy",
          run: () => onCopy(row.name, "name"),
        },
        {
          id: "configure-note-metadata",
          label: "Configure metadata",
          icon: "properties",
          run: () => onConfigureMetadata(row.path),
        },
        {
          id: "delete-separator",
          label: "",
          separator: true,
        },
        {
          id: "trash",
          label: "Move to Trash",
          icon: "trash",
          run: () => {
            selectRow(row);
            void trashSelected();
          },
        },
        {
          id: "delete-permanently",
          label: "Delete Permanently",
          icon: "trash",
          danger: true,
          run: () => {
            selectRow(row);
            void deleteSelectedPermanently();
          },
        },
      ]);
      return;
    }
    openContextMenu(event, [
      {
        id: "new-note-here",
        label: "New note",
        icon: "new-file",
        run: () => openCreateIn(row.path, false),
      },
      {
        id: "rename",
        label: "Rename",
        icon: "edit",
        run: () => {
          selectRow(row);
          openRename();
        },
      },
      {
        id: "copy-path",
        label: "Copy path",
        icon: "copy-path",
        run: () => onCopy(row.path, "path"),
      },
      {
        id: "delete-separator",
        label: "",
        separator: true,
      },
      {
        id: "trash",
        label: "Move to Trash",
        icon: "trash",
        run: () => {
          selectRow(row);
          void trashSelected();
        },
      },
      {
        id: "delete-permanently",
        label: "Delete Permanently",
        icon: "trash",
        danger: true,
        run: () => {
          selectRow(row);
          void deleteSelectedPermanently();
        },
      },
    ]);
  }

  function clearDropTarget() {
    dragOverPath = null;
    dragOverValid = true;
  }

  function startRowDrag(event: DragEvent, row: TreeRow) {
    const entry = treeDragEntry(row.path, row.kind === "folder", row.name);
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData(TREE_DRAG_MIME, encodeTreeDrag(entry));
    }
    treeDrag.start(entry);
  }

  function endRowDrag() {
    treeDrag.end();
    clearDropTarget();
  }

  function handleFolderDragOver(event: DragEvent, destDir: string) {
    const entry = treeDrag.entry;
    if (!entry) return;
    const validation = validateTreeDrop(entry, destDir, node.folder.path);
    if (!validation.ok && validation.reason === "same-parent") {
      if (dragOverPath === destDir) clearDropTarget();
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = validation.ok ? "move" : "none";
    }
    dragOverPath = destDir;
    dragOverValid = validation.ok;
  }

  function handleFolderDragLeave(event: DragEvent, destDir: string) {
    const current = event.currentTarget;
    if (current instanceof HTMLElement) {
      const related = event.relatedTarget;
      if (related instanceof Node && current.contains(related)) return;
    }
    if (dragOverPath === destDir) clearDropTarget();
  }

  async function handleFolderDrop(event: DragEvent, destDir: string) {
    event.preventDefault();
    event.stopPropagation();
    const entry =
      treeDrag.entry ??
      parseTreeDrag(event.dataTransfer?.getData(TREE_DRAG_MIME));
    treeDrag.end();
    clearDropTarget();
    if (!entry) return;
    const validation = validateTreeDrop(entry, destDir, node.folder.path);
    if (!validation.ok) {
      if (validation.reason !== "same-parent") onError(validation.message);
      return;
    }
    const root = node.folder.path;
    const movedPath = await onMove(entry.path, entry.isFolder, destDir);
    if (node.folder.path !== root || !movedPath) return;
    expandFolder(destDir);
    pendingSelectPath = movedPath;
  }

  function handleRowClick(index: number, row: TreeRow) {
    select(index);
    if (row.kind === "folder") {
      toggleFolder(row.path);
    } else {
      onOpenFile(row.file);
    }
    container?.focus();
  }
</script>

<div
  class="tree-view"
  role="tree"
  aria-label="Files"
  tabindex="0"
  bind:this={container}
  onpointerleave={() => (hoveredPath = null)}
  oncontextmenu={handleTreeContextMenu}
>
  <div
    class="tree-root-header"
    class:drop-target={dragOverPath === activeRoot.folder.path && dragOverValid}
    class:drop-invalid={dragOverPath === activeRoot.folder.path &&
      !dragOverValid}
    role="group"
    aria-label={`Root folder ${activeRoot.folder.name}`}
    title={activeRoot.folder.path}
    ondragover={(event) => handleFolderDragOver(event, activeRoot.folder.path)}
    ondragleave={(event) =>
      handleFolderDragLeave(event, activeRoot.folder.path)}
    ondrop={(event) => void handleFolderDrop(event, activeRoot.folder.path)}
  >
    <span class="tree-icon" aria-hidden="true">
      {@render iconFolderOpen()}
    </span>
    <span class="tree-root-name">{activeRoot.folder.name}</span>
  </div>

  {#if editing}
    <div class="tree-name-editor">
      <TreeNameInput
        initialValue={editing.initialValue}
        placeholder={editing.kind === "rename"
          ? ""
          : editing.kind === "create-folder"
            ? "Folder name"
            : "Name or folder/"}
        ariaLabel={editing.kind === "rename"
          ? "Rename"
          : editing.kind === "create-folder"
            ? "New folder name"
            : "New file or folder name"}
        onSubmit={submitEditing}
        onCancel={cancelEditing}
      />
    </div>
  {/if}

  {#if helpOpen}
    <div
      class="tree-help-overlay"
      role="dialog"
      aria-label="Files panel keybindings"
    >
      <div class="tree-help-title">Files keybindings</div>
      <div class="tree-help-list">
        {#each TREE_HELP as entry (entry.keys)}
          <div class="tree-help-row">
            <kbd class="tree-help-key">{entry.keys}</kbd>
            <span class="tree-help-action">{entry.action}</span>
          </div>
        {/each}
      </div>
      <div class="tree-help-hint">Press Esc to close</div>
    </div>
  {/if}

  {#each rows as row, index (row.path)}
    <button
      type="button"
      role="treeitem"
      tabindex="-1"
      class="tree-row"
      class:selected={index === selectionIndex}
      class:dragging={treeDrag.entry?.path === row.path}
      class:drop-target={row.kind === "folder" &&
        dragOverPath === row.path &&
        dragOverValid}
      class:drop-invalid={row.kind === "folder" &&
        dragOverPath === row.path &&
        !dragOverValid}
      aria-selected={index === selectionIndex}
      aria-expanded={row.kind === "folder" ? row.expanded : undefined}
      draggable="true"
      onclick={() => handleRowClick(index, row)}
      oncontextmenu={(event) => handleRowContextMenu(event, row)}
      onpointerenter={() => (hoveredPath = row.path)}
      ondragstart={(event) => startRowDrag(event, row)}
      ondragend={endRowDrag}
      ondragover={row.kind === "folder"
        ? (event) => handleFolderDragOver(event, row.path)
        : undefined}
      ondragleave={row.kind === "folder"
        ? (event) => handleFolderDragLeave(event, row.path)
        : undefined}
      ondrop={row.kind === "folder"
        ? (event) => void handleFolderDrop(event, row.path)
        : undefined}
    >
      <span
        class="tree-indent"
        style={`--depth: ${row.depth}`}
        aria-hidden="true"
      ></span>
      {#if row.kind === "folder"}
        <span class="tree-chevron" aria-hidden="true">
          {#if row.expanded}
            {@render iconChevronDown()}
          {:else}
            {@render iconChevronRight()}
          {/if}
        </span>
        <span class="tree-icon" aria-hidden="true">
          {#if row.expanded}
            {@render iconFolderOpen()}
          {:else}
            {@render iconFolder()}
          {/if}
        </span>
      {:else}
        <span class="tree-chevron-spacer" aria-hidden="true"></span>
        <span class="tree-icon" aria-hidden="true">
          <FileIcon filePath={row.name} />
        </span>
      {/if}
      <span class="tree-name">{row.name}</span>
      {#if clipboardMark && clipboardMark.path === row.path}
        <span
          class="tree-mark"
          title={clipboardMark.mode === "copy"
            ? "Marked for copy"
            : "Marked for cut"}
        >
          {clipboardMark.mode === "copy" ? "copy" : "cut"}
        </span>
      {/if}
      {#if row.kind === "file"}
        <span class="tree-size">{formatSize(row.file.size)}</span>
      {/if}
    </button>
  {/each}
</div>
