<script lang="ts">
  import { tick } from "svelte";
  import { SvelteMap, SvelteSet } from "svelte/reactivity";
  import { openNote, type ChinuuFile } from "@chinuu/api";
  import FileIcon from "../icons/FileIcon.svelte";
  import NoteIcon from "../icons/NoteIcon.svelte";
  import TreeNameInput from "./TreeNameInput.svelte";
  import {
    iconArrowLeft,
    iconChevronDown,
    iconChevronRight,
    iconFileText,
    iconFolder,
    iconFolderOpen,
    iconLayout,
    iconNewFile,
    iconNewFolder,
    iconPin,
    iconProperties,
    iconRefresh,
    iconSearch,
    iconTag,
  } from "../icons/ui";
  import { getPinnedNotes, setPinnedNotes } from "./config.svelte.ts";
  import { openContextMenu } from "./contextMenu.svelte.ts";
  import {
    formatNoteDate,
    isMarkdownFile,
    noteTitle,
    parseNoteMeta,
    type NoteColor,
    type ParsedNoteMeta,
  } from "./noteMeta";
  import {
    loadExpandedFolders,
    loadRecentNotes,
    recordRecentNote,
    saveExpandedFolders,
  } from "./fileManagerPrefs";
  import {
    encodeTreeDrag,
    parseTreeDrag,
    TREE_DRAG_MIME,
    treeDragEntry,
    validateTreeDrop,
  } from "./treeDrag";
  import { treeDrag } from "./treeDrag.svelte.ts";
  import { isSingleNormalName, type FolderTree } from "./tree";

  const {
    node,
    activeFilePath,
    active = true,
    onOpenFile,
    onConfigureMetadata,
    onCreateFile,
    onCreateFolder,
    onRename,
    onCopy,
    onTrash,
    onDeletePermanently,
    onMove,
    onRefresh,
    onError,
  }: {
    node: FolderTree;
    activeFilePath: string | null;
    active?: boolean;
    onOpenFile: (file: ChinuuFile) => void;
    onConfigureMetadata: (path: string) => void;
    onCreateFile: (dir: string, name: string) => Promise<string | null>;
    onCreateFolder: (dir: string, name: string) => Promise<string | null>;
    onRename: (
      path: string,
      isFolder: boolean,
      newName: string,
    ) => Promise<string | null>;
    onCopy: (text: string, label: string) => void;
    onTrash: (path: string, isFolder: boolean) => Promise<boolean>;
    onDeletePermanently: (path: string, isFolder: boolean) => Promise<boolean>;
    onMove: (
      sourcePath: string,
      isFolder: boolean,
      destDir: string,
    ) => Promise<string | null>;
    onRefresh: () => void | Promise<void>;
    onError: (message: string) => void;
  } = $props();

  type ToggleSection = "shortcuts" | "notes" | "tags" | "properties";
  type OverviewSection = ToggleSection | "recent";
  type ViewMode = "overview" | "browse";

  type ManagerEditing =
    | { kind: "create-note"; dir: string }
    | { kind: "create-folder"; dir: string }
    | {
        kind: "rename";
        path: string;
        isFolder: boolean;
        initialValue: string;
      };

  type Scope =
    | { kind: "folder"; path: string }
    | { kind: "pinned" }
    | { kind: "tag"; tag: string | null }
    | { kind: "property"; key: string }
    | { kind: "search"; query: string };

  interface TreeFileEntry {
    file: ChinuuFile;
    folderPath: string;
  }

  interface NoteEntry {
    path: string;
    file: ChinuuFile;
    meta: ParsedNoteMeta;
    title: string;
    folderHint: string;
    pinned: boolean;
    color: NoteColor | null;
    propertyChips: PropertyChip[];
  }

  interface PropertyChip {
    key: string;
    value: string;
  }

  interface FolderRow {
    id: string;
    path: string;
    name: string;
    depth: number;
    count: number;
    expanded: boolean;
  }

  interface FolderSection {
    id: string;
    path: string;
    label: string;
    notes: NoteEntry[];
  }

  interface ShortcutItem {
    id: string;
    target: "all" | "pinned";
    label: string;
    count: number;
  }

  interface TagItem {
    id: string;
    key: string;
    name: string;
    count: number;
  }

  interface PropertyItem {
    id: string;
    key: string;
    count: number;
  }

  type NavItem =
    | {
        id: string;
        kind: "folder";
        path: string;
        section: OverviewSection | null;
      }
    | {
        id: string;
        kind: "note";
        entry: NoteEntry;
        section: OverviewSection | null;
      }
    | {
        id: string;
        kind: "tag";
        tag: string | null;
        section: OverviewSection | null;
      }
    | {
        id: string;
        kind: "property";
        key: string;
        section: OverviewSection | null;
      }
    | {
        id: string;
        kind: "shortcut";
        target: "all" | "pinned";
        section: OverviewSection | null;
      }
    | {
        id: string;
        kind: "recent";
        entry: NoteEntry;
        section: OverviewSection | null;
      };

  const EMPTY_META: ParsedNoteMeta = parseNoteMeta("");
  const MAX_CARD_PROPERTIES = 4;

  function tagKey(value: string): string {
    return value.trim().replace(/^#+/, "").trim().toLowerCase();
  }

  function tagLabel(value: string): string {
    const stripped = value.trim().replace(/^#+/, "").trim();
    return stripped.length > 0 ? `#${stripped}` : value;
  }

  const FM_HELP: readonly { keys: string; action: string }[] = [
    { keys: "j / ArrowDown", action: "Select next item" },
    { keys: "k / ArrowUp", action: "Select previous item" },
    { keys: "g / G", action: "Select first / last item" },
    { keys: "Enter", action: "Open note or enter folder" },
    { keys: "l", action: "Enter folder or open note" },
    { keys: "h", action: "Go back or collapse section" },
    { keys: "/", action: "Focus search" },
    { keys: "p", action: "Pin or unpin selected note" },
    { keys: "drag", action: "Move a note or folder into a folder" },
    { keys: "R", action: "Refresh workspace" },
    { keys: "?", action: "Toggle this help" },
    { keys: "Esc", action: "Close help, search, or return to overview" },
  ];

  let view = $state<ViewMode>("overview");
  let scope = $state<Scope>({ kind: "folder", path: "" });
  let recentPaths = $state<string[]>([]);
  let expandedFolders = $state<Record<string, boolean>>({});
  let metaByPath = $state<Record<string, ParsedNoteMeta>>({});
  let sectionsOpen = $state<Record<ToggleSection, boolean>>({
    shortcuts: true,
    notes: true,
    tags: true,
    properties: true,
  });
  let recentExpanded = $state<boolean | null>(null);
  let searchOpen = $state(false);
  let searchQuery = $state("");
  let searchInput = $state<HTMLInputElement | null>(null);
  let searchReturnView = $state<ViewMode>("overview");
  let searchReturnScope = $state<Scope>({ kind: "folder", path: "" });
  let helpOpen = $state(false);
  let selectionIndex = $state(0);
  let container = $state<HTMLDivElement | null>(null);
  let editing = $state<ManagerEditing | null>(null);
  let dragOverPath = $state<string | null>(null);
  let dragOverValid = $state(true);

  let scanEpoch = 0;
  let lastRootPath: string | null = null;
  let lastScanRoot = "";
  let lastViewKey = "";
  let lastRecordedRoot = "";
  let lastRecordedActive = "";

  function collectFileEntries(tree: FolderTree): TreeFileEntry[] {
    const entries: TreeFileEntry[] = [];
    function visit(current: FolderTree): void {
      for (const file of current.files) {
        entries.push({ file, folderPath: current.folder.path });
      }
      for (const child of current.folders) visit(child);
    }
    visit(tree);
    return entries;
  }

  function collectFolderPaths(tree: FolderTree): string[] {
    const paths: string[] = [];
    function visit(current: FolderTree): void {
      for (const child of current.folders) {
        paths.push(child.folder.path);
        visit(child);
      }
    }
    visit(tree);
    return paths;
  }

  function findFolderChain(
    tree: FolderTree,
    path: string,
  ): FolderTree[] | null {
    if (tree.folder.path === path) return [tree];
    for (const child of tree.folders) {
      const chain = findFolderChain(child, path);
      if (chain !== null) return [tree, ...chain];
    }
    return null;
  }

  function countFolderNotes(
    tree: FolderTree,
    counts: Map<string, number>,
  ): number {
    let count = tree.files.filter((file) => isMarkdownFile(file.path)).length;
    for (const child of tree.folders) {
      count += countFolderNotes(child, counts);
    }
    counts.set(tree.folder.path, count);
    return count;
  }

  function flattenFolderRows(
    tree: FolderTree,
    expanded: Record<string, boolean>,
    counts: Map<string, number>,
  ): FolderRow[] {
    const rows: FolderRow[] = [];
    function visit(current: FolderTree, depth: number): void {
      for (const child of current.folders) {
        const path = child.folder.path;
        const count = counts.get(path) ?? 0;
        const isExpanded = expanded[path] === true;
        rows.push({
          id: `overview-folder:${path}`,
          path,
          name: child.folder.name,
          depth,
          count,
          expanded: isExpanded,
        });
        if (isExpanded) visit(child, depth + 1);
      }
    }
    visit(tree, 1);
    return rows;
  }

  function scopeKey(value: Scope): string {
    switch (value.kind) {
      case "folder":
        return `folder:${value.path}`;
      case "pinned":
        return "pinned";
      case "tag":
        return `tag:${value.tag ?? ""}`;
      case "property":
        return `property:${value.key}`;
      case "search":
        return `search:${value.query.trim()}`;
    }
  }

  function byTitle(a: NoteEntry, b: NoteEntry): number {
    return a.title.localeCompare(b.title);
  }

  const allFiles = $derived.by<TreeFileEntry[]>(() => collectFileEntries(node));
  const markdownFiles = $derived(
    allFiles
      .filter((entry) => isMarkdownFile(entry.file.path))
      .map((entry) => entry.file),
  );
  const allFilesByPath = $derived(
    new SvelteMap(allFiles.map((entry) => [entry.file.path, entry.file])),
  );
  const folderCounts = $derived.by(() => {
    const counts = new SvelteMap<string, number>();
    countFolderNotes(node, counts);
    return counts;
  });

  const folderChain = $derived.by<FolderTree[]>(() => {
    if (scope.kind !== "folder") return [node];
    return findFolderChain(node, scope.path) ?? [node];
  });
  const currentFolderTree = $derived(
    folderChain[folderChain.length - 1] ?? node,
  );
  const currentFolderPath = $derived(
    scope.kind === "folder" ? currentFolderTree.folder.path : node.folder.path,
  );
  const breadcrumbSegments = $derived(
    folderChain.map((tree, index) => ({
      name: index === 0 ? "Notes" : tree.folder.name || "Notes",
      path: tree.folder.path,
    })),
  );

  function normalizeSlashes(value: string): string {
    return value.replace(/\\/g, "/");
  }

  function workspaceRelativePath(root: string, path: string): string | null {
    const normalizedRoot = normalizeSlashes(root).replace(/\/+$/, "");
    const normalizedPath = normalizeSlashes(path);
    const prefix = `${normalizedRoot}/`;
    if (!normalizedPath.startsWith(prefix)) return null;
    const relative = normalizedPath.slice(prefix.length).replace(/^\/+/, "");
    return relative.length > 0 ? relative : null;
  }

  function absolutePinnedPath(root: string, relativePath: string): string {
    const separator = root.includes("\\") && !root.includes("/") ? "\\" : "/";
    const trimmedRoot = root.replace(/[\\/]+$/, "");
    const relative = normalizeSlashes(relativePath)
      .replace(/^\/+/, "")
      .replace(/\//g, separator);
    return `${trimmedRoot}${separator}${relative}`;
  }

  function folderHintFor(file: ChinuuFile): string {
    const root = node.folder.path.replace(/[\\/]+$/, "");
    const index = Math.max(
      file.path.lastIndexOf("/"),
      file.path.lastIndexOf("\\"),
    );
    const parent = index >= 0 ? file.path.slice(0, index) : "";
    if (parent === root) return node.folder.name || "Notes";
    if (parent.startsWith(`${root}/`) || parent.startsWith(`${root}\\`)) {
      return parent.slice(root.length + 1).replace(/[\\/]+/g, " / ");
    }
    return parent.replace(/[\\/]+/g, " / ") || node.folder.name || "Notes";
  }

  function folderSectionLabel(path: string): string {
    const root = node.folder.path.replace(/[\\/]+$/, "");
    const trimmed = path.replace(/[\\/]+$/, "");
    if (trimmed === root || trimmed.length === 0) {
      return node.folder.name || "Notes";
    }
    if (trimmed.startsWith(`${root}/`)) {
      return trimmed.slice(root.length + 1).replace(/[\\/]+/g, " / ");
    }
    if (trimmed.startsWith(`${root}\\`)) {
      return trimmed.slice(root.length + 1).replace(/[\\/]+/g, " / ");
    }
    return trimmed.replace(/[\\/]+/g, " / ") || node.folder.name || "Notes";
  }

  function propertyChipsFor(meta: ParsedNoteMeta): PropertyChip[] {
    const chips: PropertyChip[] = [];
    for (const [key, value] of Object.entries(meta.properties)) {
      if (chips.length >= MAX_CARD_PROPERTIES) break;
      const chipKey = key.trim();
      const chipValue = value.trim();
      if (chipKey.length === 0 || chipValue.length === 0) continue;
      chips.push({ key: chipKey, value: chipValue });
    }
    return chips;
  }

  const pinnedRelativePaths = $derived.by<string[]>(() => {
    const normalized: string[] = [];
    const seen = new SvelteSet<string>();
    for (const raw of getPinnedNotes("workspace")) {
      const relative = normalizeSlashes(raw).replace(/^\/+/, "");
      if (relative.length === 0 || seen.has(relative)) continue;
      seen.add(relative);
      normalized.push(relative);
    }
    return normalized;
  });

  const pinnedPaths = $derived.by(() => {
    const paths = new SvelteSet<string>();
    for (const relative of pinnedRelativePaths) {
      paths.add(absolutePinnedPath(node.folder.path, relative));
    }
    return paths;
  });

  const allNoteEntries = $derived.by<NoteEntry[]>(() =>
    markdownFiles.map((file) => {
      const meta = metaByPath[file.path] ?? EMPTY_META;
      return {
        path: file.path,
        file,
        meta,
        title: noteTitle(file),
        folderHint: folderHintFor(file),
        pinned: pinnedPaths.has(file.path),
        color: meta.color,
        propertyChips: propertyChipsFor(meta),
      };
    }),
  );
  const allNoteEntriesByPath = $derived(
    new SvelteMap(allNoteEntries.map((entry) => [entry.path, entry])),
  );
  const pinnedNotes = $derived(
    [...allNoteEntries].filter((entry) => entry.pinned).sort(byTitle),
  );

  const recentEntries = $derived.by<NoteEntry[]>(() => {
    const entries: NoteEntry[] = [];
    for (const path of recentPaths) {
      if (entries.length >= 5) break;
      const entry = allNoteEntriesByPath.get(path);
      if (entry) entries.push(entry);
    }
    return entries;
  });
  const recentOpen = $derived(
    recentExpanded ?? (recentEntries.length > 0 && recentEntries.length <= 3),
  );

  const folderSections = $derived.by<FolderSection[]>(() => {
    if (scope.kind !== "folder") return [];
    const sections: FolderSection[] = [];
    function collect(current: FolderTree): void {
      const notes: NoteEntry[] = [];
      for (const file of current.files) {
        if (!isMarkdownFile(file.path)) continue;
        const entry = allNoteEntriesByPath.get(file.path);
        if (entry && !entry.pinned) notes.push(entry);
      }
      sections.push({
        id: `section:${current.folder.path}`,
        path: current.folder.path,
        label: folderSectionLabel(current.folder.path),
        notes,
      });
      for (const child of current.folders) collect(child);
    }
    collect(currentFolderTree);
    return sections;
  });

  const scopeNotes = $derived.by<NoteEntry[]>(() => {
    if (scope.kind === "tag") {
      const target = scope.tag === null ? null : tagKey(scope.tag);
      return allNoteEntries
        .filter((entry) =>
          target === null
            ? entry.meta.tags.length === 0
            : entry.meta.tags.some((tag) => tagKey(tag) === target),
        )
        .sort(byTitle);
    }
    if (scope.kind === "property") {
      const key = scope.key.toLowerCase();
      return allNoteEntries
        .filter((entry) =>
          Object.keys(entry.meta.properties).some(
            (property) => property.toLowerCase() === key,
          ),
        )
        .sort(byTitle);
    }
    if (scope.kind === "search") {
      const query = scope.query.trim().toLowerCase();
      if (query.length === 0) return [];
      const tagQuery = query.replace(/^#+/, "");
      return allNoteEntries
        .filter((entry) => {
          if (entry.title.toLowerCase().includes(query)) return true;
          if (entry.file.name.toLowerCase().includes(query)) return true;
          if (
            entry.meta.description !== null &&
            entry.meta.description.toLowerCase().includes(query)
          ) {
            return true;
          }
          if (
            entry.meta.aliases.some((alias) =>
              alias.toLowerCase().includes(query),
            )
          ) {
            return true;
          }
          return entry.meta.tags.some((tag) => {
            const key = tagKey(tag);
            return (
              key.includes(query) ||
              (tagQuery.length > 0 && key.includes(tagQuery))
            );
          });
        })
        .sort(byTitle);
    }
    return [];
  });

  const tagStats = $derived.by<{ items: TagItem[]; untagged: number }>(() => {
    const counts = new SvelteMap<string, { name: string; count: number }>();
    let untagged = 0;
    for (const entry of allNoteEntries) {
      if (entry.meta.tags.length === 0) untagged += 1;
      for (const tag of entry.meta.tags) {
        const key = tagKey(tag);
        if (key.length === 0) continue;
        const existing = counts.get(key);
        if (existing) existing.count += 1;
        else counts.set(key, { name: tagLabel(tag), count: 1 });
      }
    }
    const items = [...counts.entries()]
      .map(([key, value]) => ({
        id: `tag:name:${key}`,
        key,
        name: value.name,
        count: value.count,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
    return { items, untagged };
  });
  const tagItems = $derived(tagStats.items);
  const untaggedCount = $derived(tagStats.untagged);

  const propertyItems = $derived.by<PropertyItem[]>(() => {
    const counts = new SvelteMap<string, { key: string; count: number }>();
    for (const entry of allNoteEntries) {
      const seen = new SvelteSet<string>();
      for (const property of Object.keys(entry.meta.properties)) {
        const lower = property.toLowerCase();
        if (seen.has(lower)) continue;
        seen.add(lower);
        const existing = counts.get(lower);
        if (existing) existing.count += 1;
        else counts.set(lower, { key: property, count: 1 });
      }
    }
    return [...counts.entries()]
      .map(([lower, value]) => ({
        id: `property:${lower}`,
        key: value.key,
        count: value.count,
      }))
      .sort((a, b) => a.key.localeCompare(b.key));
  });

  const overviewFolderRows = $derived(
    flattenFolderRows(node, expandedFolders, folderCounts),
  );

  const shortcutItems = $derived.by<ShortcutItem[]>(() => {
    const items: ShortcutItem[] = [
      {
        id: "shortcut:all",
        target: "all",
        label: "All notes",
        count: allNoteEntries.length,
      },
    ];
    if (pinnedNotes.length > 0) {
      items.push({
        id: "shortcut:pinned",
        target: "pinned",
        label: "Pinned",
        count: pinnedNotes.length,
      });
    }
    return items;
  });

  const scopeTitle = $derived.by(() => {
    switch (scope.kind) {
      case "folder":
        return currentFolderTree.folder.name || "Notes";
      case "tag":
        return scope.tag === null ? "Untagged" : tagLabel(scope.tag);
      case "property":
        return scope.key;
      case "pinned":
        return "Pinned";
      case "search":
        return "Search";
    }
  });

  const scopePillText = $derived.by(() => {
    switch (scope.kind) {
      case "tag":
        return scope.tag === null ? "Untagged notes" : tagLabel(scope.tag);
      case "property":
        return `Property: ${scope.key}`;
      case "search":
        return `Search: "${searchQuery.trim()}"`;
      case "pinned":
        return "Pinned notes";
      default:
        return "";
    }
  });

  const editingLabel = $derived.by(() => {
    if (!editing) return "";
    if (editing.kind === "rename") return `Rename ${editing.initialValue}`;
    const target = folderSectionLabel(editing.dir);
    return editing.kind === "create-folder"
      ? `New folder in ${target}`
      : `New note in ${target}`;
  });

  const emptyMessage = $derived.by(() => {
    if (scope.kind === "tag") {
      return scope.tag === null
        ? "No untagged notes"
        : "No files match this tag";
    }
    if (scope.kind === "property") return "No notes with this property";
    if (scope.kind === "search") return "No matches";
    if (scope.kind === "pinned") return "No pinned notes";
    return "No notes in this folder";
  });

  const pinnedSectionVisible = $derived(
    scope.kind !== "tag" &&
      scope.kind !== "property" &&
      scope.kind !== "search" &&
      pinnedNotes.length > 0,
  );

  const filesSectionCount = $derived.by(() => {
    if (scope.kind === "folder") {
      return folderSections.reduce(
        (total, section) => total + section.notes.length,
        0,
      );
    }
    if (scope.kind === "pinned") return pinnedNotes.length;
    return scopeNotes.length;
  });

  const navItems = $derived.by<NavItem[]>(() => {
    const items: NavItem[] = [];
    if (view === "overview") {
      if (sectionsOpen.shortcuts) {
        for (const item of shortcutItems) {
          items.push({
            id: item.id,
            kind: "shortcut",
            target: item.target,
            section: "shortcuts",
          });
        }
      }
      if (recentOpen) {
        for (const entry of recentEntries) {
          items.push({
            id: `recent:${entry.path}`,
            kind: "recent",
            entry,
            section: "recent",
          });
        }
      }
      if (sectionsOpen.notes) {
        items.push({
          id: "folder-root",
          kind: "folder",
          path: node.folder.path,
          section: "notes",
        });
        for (const row of overviewFolderRows) {
          items.push({
            id: row.id,
            kind: "folder",
            path: row.path,
            section: "notes",
          });
        }
      }
      if (sectionsOpen.tags) {
        for (const tag of tagItems) {
          items.push({
            id: tag.id,
            kind: "tag",
            tag: tag.name,
            section: "tags",
          });
        }
        if (untaggedCount > 0) {
          items.push({
            id: "tag:none",
            kind: "tag",
            tag: null,
            section: "tags",
          });
        }
      }
      if (sectionsOpen.properties) {
        for (const property of propertyItems) {
          items.push({
            id: property.id,
            kind: "property",
            key: property.key,
            section: "properties",
          });
        }
      }
    } else {
      if (pinnedSectionVisible) {
        for (const entry of pinnedNotes) {
          items.push({
            id: `pinned:${entry.path}`,
            kind: "note",
            entry,
            section: null,
          });
        }
      }
      if (scope.kind === "folder") {
        for (const section of folderSections) {
          for (const entry of section.notes) {
            items.push({
              id: `card:${entry.path}`,
              kind: "note",
              entry,
              section: null,
            });
          }
        }
      } else if (scope.kind !== "pinned") {
        for (const entry of scopeNotes) {
          items.push({
            id: `scope-note:${entry.path}`,
            kind: "note",
            entry,
            section: null,
          });
        }
      }
    }
    return items;
  });

  const navIndexById = $derived(
    new SvelteMap(navItems.map((item, index) => [item.id, index])),
  );

  const viewKey = $derived(
    view === "overview"
      ? `overview:${node.folder.path}`
      : `browse:${node.folder.path}:${scopeKey(scope)}`,
  );

  function navIndex(id: string): number {
    return navIndexById.get(id) ?? -1;
  }

  function isSelected(id: string): boolean {
    return navIndexById.get(id) === selectionIndex;
  }

  function selectNavId(id: string): void {
    const index = navIndexById.get(id);
    if (index !== undefined) selectionIndex = index;
  }

  function selectedNavItem(): NavItem | undefined {
    return navItems[selectionIndex];
  }

  function selectedNote(): NoteEntry | null {
    const item = selectedNavItem();
    if (!item) return null;
    if (item.kind === "note" || item.kind === "recent") return item.entry;
    return null;
  }

  function runAction(action: () => unknown, errorMessage: string): void {
    try {
      void Promise.resolve(action()).catch(() => onError(errorMessage));
    } catch {
      onError(errorMessage);
    }
  }

  function runRefresh(): void {
    runAction(() => onRefresh(), "Could not refresh workspace");
  }

  function openCreateNote(dir: string): void {
    editing = { kind: "create-note", dir };
  }

  function openCreateFolder(dir: string): void {
    editing = { kind: "create-folder", dir };
  }

  function openRenameNote(entry: NoteEntry): void {
    editing = {
      kind: "rename",
      path: entry.path,
      isFolder: false,
      initialValue: entry.file.name,
    };
  }

  function openRenameFolder(path: string): void {
    if (path === node.folder.path) {
      onError("Cannot rename the workspace root");
      return;
    }
    const chain = findFolderChain(node, path);
    const folder = chain?.[chain.length - 1];
    if (!folder) return;
    editing = {
      kind: "rename",
      path,
      isFolder: true,
      initialValue: folder.folder.name,
    };
  }

  function closeEditing(): void {
    editing = null;
    void tick().then(() => {
      if (!editing) container?.focus();
    });
  }

  function cancelEditing(): void {
    closeEditing();
  }

  function expandFolderForCreation(path: string): void {
    if (path === node.folder.path) return;
    const chain = findFolderChain(node, path);
    if (!chain) return;
    const next = { ...expandedFolders };
    for (const item of chain) {
      if (item.folder.path !== node.folder.path) {
        next[item.folder.path] = true;
      }
    }
    expandedFolders = next;
    const paths = collectFolderPaths(node).filter(
      (folderPath) => next[folderPath] === true,
    );
    saveExpandedFolders(node.folder.path, paths);
  }

  async function submitEditing(raw: string): Promise<void> {
    const current = editing;
    if (!current) return;
    const name = raw.trim();
    if (!isSingleNormalName(name)) {
      onError("Invalid name: enter a single file or folder name");
      return;
    }
    const root = node.folder.path;
    if (current.kind === "rename") {
      if (current.path === root) {
        onError("Cannot rename the workspace root");
        return;
      }
      const renamed = await onRename(current.path, current.isFolder, name);
      if (node.folder.path !== root || !renamed) return;
      closeEditing();
      return;
    }
    const created =
      current.kind === "create-folder"
        ? await onCreateFolder(current.dir, name)
        : await onCreateFile(current.dir, name);
    if (node.folder.path !== root || !created) return;
    closeEditing();
    expandFolderForCreation(current.dir);
  }

  function clearDropTarget(): void {
    dragOverPath = null;
    dragOverValid = true;
  }

  function startEntryDrag(
    event: DragEvent,
    path: string,
    name: string,
    isFolder: boolean,
  ): void {
    const entry = treeDragEntry(path, isFolder, name);
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData(TREE_DRAG_MIME, encodeTreeDrag(entry));
    }
    treeDrag.start(entry);
  }

  function endEntryDrag(): void {
    treeDrag.end();
    clearDropTarget();
  }

  function isDropTarget(path: string): boolean {
    return dragOverPath === path && dragOverValid;
  }

  function isDropInvalid(path: string): boolean {
    return dragOverPath === path && !dragOverValid;
  }

  function handleFolderDragOver(event: DragEvent, destDir: string): void {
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

  function handleFolderDragLeave(event: DragEvent, destDir: string): void {
    const current = event.currentTarget;
    if (current instanceof HTMLElement) {
      const related = event.relatedTarget;
      if (related instanceof Node && current.contains(related)) return;
    }
    if (dragOverPath === destDir) clearDropTarget();
  }

  function handleFolderDrop(event: DragEvent, destDir: string): void {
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
    runAction(
      () => onMove(entry.path, entry.isFolder, destDir),
      "Could not move item",
    );
  }

  export function startNewNote(): void {
    openCreateNote(currentFolderPath);
  }

  function togglePinned(path: string): void {
    const relative = workspaceRelativePath(node.folder.path, path);
    if (relative === null) return;
    const current = pinnedRelativePaths;
    const next = pinnedPaths.has(path)
      ? current.filter((entry) => entry !== relative)
      : current.includes(relative)
        ? current
        : [...current, relative];
    setPinnedNotes("workspace", next);
  }

  function toggleFolderExpanded(path: string): void {
    const next = { ...expandedFolders, [path]: expandedFolders[path] !== true };
    expandedFolders = next;
    const paths = collectFolderPaths(node).filter(
      (folderPath) => next[folderPath] === true,
    );
    saveExpandedFolders(node.folder.path, paths);
  }

  function toggleSection(section: ToggleSection): void {
    sectionsOpen = { ...sectionsOpen, [section]: !sectionsOpen[section] };
  }

  function toggleRecent(): void {
    recentExpanded = !recentOpen;
  }

  function collapseSection(section: OverviewSection): void {
    if (section === "recent") {
      if (recentOpen) recentExpanded = false;
      return;
    }
    if (sectionsOpen[section]) {
      sectionsOpen = { ...sectionsOpen, [section]: false };
    }
  }

  function goOverview(): void {
    view = "overview";
    scope = { kind: "folder", path: node.folder.path };
    searchOpen = false;
    searchQuery = "";
    searchReturnView = "overview";
    searchReturnScope = { kind: "folder", path: node.folder.path };
    helpOpen = false;
    selectionIndex = 0;
    container?.focus();
  }

  function navigateTo(next: Scope): void {
    view = "browse";
    scope = next;
    searchOpen = false;
    searchQuery = "";
    searchReturnView = "overview";
    searchReturnScope = { kind: "folder", path: node.folder.path };
    helpOpen = false;
    selectionIndex = 0;
    container?.focus();
  }

  function openSearch(): void {
    if (!searchOpen) {
      searchReturnView = view;
      searchReturnScope = scope;
      searchOpen = true;
    }
    void tick().then(() => {
      searchInput?.focus();
      searchInput?.select();
    });
  }

  function closeSearch(): void {
    if (!searchOpen) return;
    searchOpen = false;
    searchQuery = "";
    view = searchReturnView;
    scope = searchReturnScope;
    selectionIndex = 0;
    container?.focus();
  }

  function toggleSearch(): void {
    if (searchOpen) closeSearch();
    else openSearch();
  }

  function updateSearch(value: string): void {
    const hadQuery = searchQuery.trim().length > 0;
    searchQuery = value;
    if (value.trim().length > 0) {
      view = "browse";
      scope = { kind: "search", query: value };
    } else if (hadQuery) {
      view = searchReturnView;
      scope = searchReturnScope;
    }
  }

  function handleSearchKeydown(event: KeyboardEvent): void {
    if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      if (scope.kind !== "search") return;
      const first = scopeNotes[0];
      if (!first) return;
      selectNavId(`scope-note:${first.path}`);
      onOpenFile(first.file);
      container?.focus();
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeSearch();
    }
  }

  function openHelp(): void {
    helpOpen = true;
  }

  function closeHelp(): void {
    if (!helpOpen) return;
    helpOpen = false;
    void tick().then(() => container?.focus());
  }

  function toggleHelp(): void {
    if (helpOpen) closeHelp();
    else openHelp();
  }

  export function showHelp(): void {
    openHelp();
  }

  function activateShortcut(target: "all" | "pinned", navId: string): void {
    selectNavId(navId);
    if (target === "all") {
      navigateTo({ kind: "folder", path: node.folder.path });
    } else {
      navigateTo({ kind: "pinned" });
    }
  }

  function openEntry(entry: NoteEntry, navId: string): void {
    selectNavId(navId);
    onOpenFile(entry.file);
    container?.focus();
  }

  function selectTag(tag: string | null, navId: string): void {
    selectNavId(navId);
    navigateTo({ kind: "tag", tag: tag === null ? null : tagLabel(tag) });
  }

  function selectProperty(key: string, navId: string): void {
    selectNavId(navId);
    navigateTo({ kind: "property", key });
  }

  function handleNoteContextMenu(event: MouseEvent, entry: NoteEntry): void {
    event.stopPropagation();
    const pinned = pinnedPaths.has(entry.path);
    openContextMenu(event, [
      {
        id: "open-note",
        label: "Open",
        icon: "file-text",
        run: () => onOpenFile(entry.file),
      },
      {
        id: "toggle-pin",
        label: pinned ? "Unpin" : "Pin",
        icon: pinned ? "unpin" : "pin",
        run: () => togglePinned(entry.path),
      },
      {
        id: "rename",
        label: "Rename",
        icon: "edit",
        run: () => openRenameNote(entry),
      },
      {
        id: "copy-path",
        label: "Copy path",
        icon: "copy-path",
        run: () => onCopy(entry.path, "path"),
      },
      {
        id: "copy-name",
        label: "Copy name",
        icon: "copy",
        run: () => onCopy(entry.file.name, "name"),
      },
      {
        id: "configure-note-metadata",
        label: "Configure metadata",
        icon: "properties",
        run: () => onConfigureMetadata(entry.path),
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
        run: () =>
          runAction(
            () => onTrash(entry.path, false),
            "Could not move note to trash",
          ),
      },
      {
        id: "delete-permanently",
        label: "Delete Permanently",
        icon: "trash",
        danger: true,
        run: () =>
          runAction(
            () => onDeletePermanently(entry.path, false),
            "Could not delete note",
          ),
      },
    ]);
  }

  function handleFolderContextMenu(event: MouseEvent, path: string): void {
    event.stopPropagation();
    const isRoot = path === node.folder.path;
    const items = [
      {
        id: "open-folder",
        label: "Open folder",
        icon: "folder-open",
        run: () => navigateTo({ kind: "folder", path }),
      },
      {
        id: "new-note-here",
        label: "New note",
        icon: "new-file",
        run: () => openCreateNote(path),
      },
      {
        id: "new-folder-here",
        label: "New folder",
        icon: "new-folder",
        run: () => openCreateFolder(path),
      },
      ...(isRoot
        ? []
        : [
            {
              id: "rename",
              label: "Rename",
              icon: "edit",
              run: () => openRenameFolder(path),
            },
          ]),
      {
        id: "copy-path",
        label: "Copy path",
        icon: "copy-path",
        run: () => onCopy(path, "path"),
      },
      ...(isRoot
        ? []
        : [
            {
              id: "delete-separator",
              label: "",
              separator: true,
            },
            {
              id: "trash",
              label: "Move to Trash",
              icon: "trash",
              run: () =>
                runAction(
                  () => onTrash(path, true),
                  "Could not move folder to trash",
                ),
            },
            {
              id: "delete-permanently",
              label: "Delete Permanently",
              icon: "trash",
              danger: true,
              run: () =>
                runAction(
                  () => onDeletePermanently(path, true),
                  "Could not delete folder",
                ),
            },
          ]),
    ];
    openContextMenu(event, items);
  }

  function handleBackgroundContextMenu(event: MouseEvent): void {
    if (event.defaultPrevented) return;
    if (
      event.target instanceof HTMLElement &&
      event.target.closest("input, textarea") !== null
    ) {
      return;
    }
    const dir = currentFolderPath;
    openContextMenu(event, [
      {
        id: "new-note-here",
        label: "New note",
        icon: "new-file",
        run: () => openCreateNote(dir),
      },
      {
        id: "new-folder-here",
        label: "New folder",
        icon: "new-folder",
        run: () => openCreateFolder(dir),
      },
      {
        id: "new-separator",
        label: "",
        separator: true,
      },
      {
        id: "refresh",
        label: "Refresh",
        icon: "refresh",
        run: () => runRefresh(),
      },
    ]);
  }

  $effect(() => {
    const root = node.folder.path;
    if (root === lastRootPath) return;
    lastRootPath = root;
    recentPaths = loadRecentNotes(root);
    const allPaths = collectFolderPaths(node);
    const saved = loadExpandedFolders(root);
    const expanded: Record<string, boolean> = {};
    for (const path of allPaths) {
      if (saved.includes(path)) expanded[path] = true;
    }
    expandedFolders = expanded;
    recentExpanded = null;
    view = "overview";
    scope = { kind: "folder", path: root };
    searchOpen = false;
    searchQuery = "";
    searchReturnView = "overview";
    searchReturnScope = { kind: "folder", path: root };
    helpOpen = false;
    editing = null;
    selectionIndex = 0;
    lastRecordedRoot = "";
    lastRecordedActive = "";
  });

  $effect(() => {
    if (!active) return;
    const root = node.folder.path;
    const files = markdownFiles;
    const epoch = ++scanEpoch;
    let cancelled = false;
    if (root !== lastScanRoot) {
      lastScanRoot = root;
      metaByPath = {};
    }
    if (files.length === 0) {
      metaByPath = {};
      return () => {
        cancelled = true;
      };
    }
    const localMeta = new SvelteMap<string, ParsedNoteMeta>();
    let cursor = 0;
    const workerCount = Math.min(4, files.length);
    const runWorker = async (): Promise<void> => {
      while (cursor < files.length) {
        if (cancelled || epoch !== scanEpoch) return;
        const file = files[cursor];
        cursor += 1;
        let meta: ParsedNoteMeta;
        try {
          const note = await openNote(file.path);
          if (cancelled || epoch !== scanEpoch) return;
          meta = parseNoteMeta(note.content);
        } catch {
          if (cancelled || epoch !== scanEpoch) return;
          meta = parseNoteMeta("");
        }
        localMeta.set(file.path, meta);
      }
    };
    void Promise.all(
      Array.from({ length: workerCount }, () => runWorker()),
    ).then(() => {
      if (cancelled || epoch !== scanEpoch) return;
      metaByPath = Object.fromEntries(localMeta);
    });
    return () => {
      cancelled = true;
    };
  });

  $effect(() => {
    const root = node.folder.path;
    const active = activeFilePath;
    if (!active) {
      lastRecordedActive = "";
      return;
    }
    if (!allFilesByPath.has(active)) return;
    if (root === lastRecordedRoot && active === lastRecordedActive) return;
    lastRecordedRoot = root;
    lastRecordedActive = active;
    const next = recordRecentNote(root, active);
    recentPaths = next;
  });

  $effect(() => {
    const maxIndex = Math.max(0, navItems.length - 1);
    if (selectionIndex > maxIndex) selectionIndex = maxIndex;
    else if (selectionIndex < 0) selectionIndex = 0;
  });

  $effect(() => {
    const key = viewKey;
    if (key === lastViewKey) return;
    lastViewKey = key;
    selectionIndex = 0;
  });

  $effect(() => {
    const index = selectionIndex;
    const items = navItems;
    if (items.length === 0) return;
    const elementContainer = container;
    void tick().then(() => {
      if (selectionIndex !== index) return;
      elementContainer
        ?.querySelector<HTMLElement>(`[data-nav-index="${index}"]`)
        ?.scrollIntoView({ block: "nearest" });
    });
  });

  export function focus(): void {
    container?.focus();
  }

  export function select(index: number): void {
    if (navItems.length === 0) {
      selectionIndex = 0;
      return;
    }
    selectionIndex = Math.min(Math.max(index, 0), navItems.length - 1);
  }

  export function selectNext(): void {
    select(selectionIndex + 1);
  }

  export function selectPrevious(): void {
    select(selectionIndex - 1);
  }

  export function selectFirst(): void {
    select(0);
  }

  export function selectLast(): void {
    select(navItems.length - 1);
  }

  export function enterSelection(): void {
    const item = selectedNavItem();
    if (!item) return;
    switch (item.kind) {
      case "folder":
        navigateTo({ kind: "folder", path: item.path });
        return;
      case "note":
      case "recent":
        onOpenFile(item.entry.file);
        return;
      case "tag":
        navigateTo({ kind: "tag", tag: item.tag });
        return;
      case "property":
        navigateTo({ kind: "property", key: item.key });
        return;
      case "shortcut":
        if (item.target === "all") {
          navigateTo({ kind: "folder", path: node.folder.path });
        } else {
          navigateTo({ kind: "pinned" });
        }
        return;
    }
  }

  export function expandSelection(): void {
    enterSelection();
  }

  export function collapseSelection(): void {
    if (searchOpen && searchQuery.trim().length > 0) {
      closeSearch();
      return;
    }
    if (view === "overview") {
      const item = selectedNavItem();
      if (item?.section) collapseSection(item.section);
      return;
    }
    if (scope.kind === "folder") {
      if (currentFolderTree.folder.path === node.folder.path) {
        goOverview();
        return;
      }
      const parent = folderChain[folderChain.length - 2];
      if (parent) navigateTo({ kind: "folder", path: parent.folder.path });
      else goOverview();
      return;
    }
    goOverview();
  }

  export function handleKey(event: KeyboardEvent): boolean {
    if (event.ctrlKey || event.metaKey || event.altKey) return false;
    const target = event.target;
    if (
      target instanceof HTMLElement &&
      target !== container &&
      target.closest("input, textarea, select, [contenteditable='true']") !==
        null
    ) {
      if (event.key === "Escape" && searchOpen) {
        closeSearch();
        return true;
      }
      return false;
    }
    if (editing) {
      if (!event.repeat && event.key === "Escape") cancelEditing();
      return true;
    }
    if (helpOpen) {
      if (!event.repeat && (event.key === "Escape" || event.key === "?")) {
        event.preventDefault();
        closeHelp();
      }
      return true;
    }
    const { key } = event;
    if (key === "/") {
      if (!event.repeat) openSearch();
      return true;
    }
    if (key === "?") {
      if (!event.repeat) toggleHelp();
      return true;
    }
    if (key === "R") {
      if (!event.repeat) runRefresh();
      return true;
    }
    if (key === "p") {
      const note = selectedNote();
      if (!note) return false;
      if (!event.repeat) togglePinned(note.path);
      return true;
    }
    if (key === "Escape") {
      if (searchOpen) {
        closeSearch();
        return true;
      }
      if (view === "browse") {
        goOverview();
        return true;
      }
      return false;
    }
    return false;
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
  class="file-manager"
  role="region"
  aria-label="Notes file manager"
  tabindex="0"
  bind:this={container}
  oncontextmenu={handleBackgroundContextMenu}
>
  <header class={`fm-header${scope.kind === "tag" ? " fm-tag-scope" : ""}`}>
    <div class="fm-header-bar">
      {#if view === "overview"}
        <span class="fm-header-icon" aria-hidden="true">
          {@render iconLayout()}
        </span>
        <span class="fm-header-title">Notes</span>
        <span class="fm-header-count">{allNoteEntries.length}</span>
      {:else}
        <button
          type="button"
          class="fm-icon-btn"
          aria-label="Back to overview"
          title="Back to overview"
          onclick={goOverview}
        >
          {@render iconArrowLeft()}
        </button>
        <span class="fm-header-icon" aria-hidden="true">
          {#if scope.kind === "folder"}
            {@render iconFolderOpen()}
          {:else if scope.kind === "tag"}
            {@render iconTag()}
          {:else if scope.kind === "property"}
            {@render iconProperties()}
          {:else if scope.kind === "pinned"}
            {@render iconPin()}
          {:else}
            {@render iconSearch()}
          {/if}
        </span>
        <span class="fm-header-title" title={scopeTitle}>{scopeTitle}</span>
      {/if}
      <div class="fm-header-actions">
        <button
          type="button"
          class="fm-icon-btn"
          aria-label="New note"
          title="New note"
          onclick={() => openCreateNote(currentFolderPath)}
        >
          {@render iconNewFile()}
        </button>
        <button
          type="button"
          class="fm-icon-btn"
          aria-label="New folder"
          title="New folder"
          onclick={() => openCreateFolder(currentFolderPath)}
        >
          {@render iconNewFolder()}
        </button>
        <button
          type="button"
          class="fm-icon-btn"
          class:active={searchOpen}
          aria-label="Search notes"
          title="Search notes"
          aria-pressed={searchOpen}
          onclick={toggleSearch}
        >
          {@render iconSearch()}
        </button>
        <button
          type="button"
          class="fm-icon-btn"
          aria-label="Refresh workspace"
          title="Refresh"
          onclick={runRefresh}
        >
          {@render iconRefresh()}
        </button>
      </div>
    </div>
    {#if searchOpen}
      <div class="fm-search-row">
        <span class="fm-search-icon" aria-hidden="true">
          {@render iconSearch()}
        </span>
        <input
          bind:this={searchInput}
          class="fm-search-input"
          type="search"
          placeholder="Search notes"
          aria-label="Search notes"
          value={searchQuery}
          oninput={(event) => updateSearch(event.currentTarget.value)}
          onkeydown={handleSearchKeydown}
        />
      </div>
    {/if}
  </header>

  {#if editing}
    {@const edit = editing}
    <div class="fm-name-editor">
      <span class="fm-name-editor-label">{editingLabel}</span>
      {#key edit}
        <TreeNameInput
          initialValue={edit.kind === "rename" ? edit.initialValue : ""}
          placeholder={edit.kind === "rename"
            ? ""
            : edit.kind === "create-folder"
              ? "Folder name"
              : "Note name"}
          ariaLabel={edit.kind === "rename"
            ? "Rename"
            : edit.kind === "create-folder"
              ? "New folder name"
              : "New note name"}
          onSubmit={submitEditing}
          onCancel={cancelEditing}
        />
      {/key}
    </div>
  {/if}

  <div class="fm-body">
    {#if view === "overview"}
      <section class="fm-section">
        <button
          type="button"
          class="fm-section-header"
          aria-expanded={sectionsOpen.shortcuts}
          onclick={() => toggleSection("shortcuts")}
        >
          <span class="fm-section-chevron" aria-hidden="true">
            {#if sectionsOpen.shortcuts}
              {@render iconChevronDown()}
            {:else}
              {@render iconChevronRight()}
            {/if}
          </span>
          <span class="fm-section-title">Shortcuts</span>
        </button>
        {#if sectionsOpen.shortcuts}
          <div class="fm-section-list">
            {#each shortcutItems as item (item.id)}
              <button
                type="button"
                class="fm-row"
                class:selected={isSelected(item.id)}
                data-nav-index={navIndex(item.id)}
                onclick={() => activateShortcut(item.target, item.id)}
              >
                <span class="fm-row-icon" aria-hidden="true">
                  {#if item.target === "all"}
                    {@render iconFileText()}
                  {:else}
                    {@render iconPin()}
                  {/if}
                </span>
                <span class="fm-row-label">{item.label}</span>
                <span class="fm-row-count">{item.count}</span>
              </button>
            {/each}
          </div>
        {/if}
      </section>

      <section class="fm-section">
        <button
          type="button"
          class="fm-section-header"
          aria-expanded={recentOpen}
          onclick={toggleRecent}
        >
          <span class="fm-section-chevron" aria-hidden="true">
            {#if recentOpen}
              {@render iconChevronDown()}
            {:else}
              {@render iconChevronRight()}
            {/if}
          </span>
          <span class="fm-section-title">Recent files</span>
          {#if recentEntries.length > 0}
            <span class="fm-section-count">{recentEntries.length}</span>
          {/if}
        </button>
        {#if recentOpen}
          <div class="fm-section-list">
            {#if recentEntries.length === 0}
              <div class="fm-muted-line">No recent files</div>
            {:else}
              {#each recentEntries as entry (entry.path)}
                {@const navId = `recent:${entry.path}`}
                <button
                  type="button"
                  class="fm-row fm-recent-row"
                  class:selected={isSelected(navId)}
                  class:dragging={treeDrag.entry?.path === entry.path}
                  data-nav-index={navIndex(navId)}
                  draggable="true"
                  onclick={() => openEntry(entry, navId)}
                  oncontextmenu={(event) => handleNoteContextMenu(event, entry)}
                  ondragstart={(event) =>
                    startEntryDrag(event, entry.path, entry.file.name, false)}
                  ondragend={endEntryDrag}
                >
                  <span class="fm-row-icon" aria-hidden="true">
                    <FileIcon filePath={entry.file.name} />
                  </span>
                  <span class="fm-recent-text">
                    <span class="fm-row-label">{entry.title}</span>
                    <span class="fm-row-hint">{entry.folderHint}</span>
                  </span>
                </button>
              {/each}
            {/if}
          </div>
        {/if}
      </section>

      <section class="fm-section">
        <button
          type="button"
          class="fm-section-header"
          aria-expanded={sectionsOpen.notes}
          onclick={() => toggleSection("notes")}
        >
          <span class="fm-section-chevron" aria-hidden="true">
            {#if sectionsOpen.notes}
              {@render iconChevronDown()}
            {:else}
              {@render iconChevronRight()}
            {/if}
          </span>
          <span class="fm-section-title">Notes</span>
        </button>
        {#if sectionsOpen.notes}
          <div class="fm-section-list">
            <button
              type="button"
              class="fm-row fm-root-row"
              class:selected={isSelected("folder-root")}
              class:drop-target={isDropTarget(node.folder.path)}
              class:drop-invalid={isDropInvalid(node.folder.path)}
              data-nav-index={navIndex("folder-root")}
              onclick={() => {
                selectNavId("folder-root");
                navigateTo({ kind: "folder", path: node.folder.path });
              }}
              oncontextmenu={(event) =>
                handleFolderContextMenu(event, node.folder.path)}
              ondragover={(event) =>
                handleFolderDragOver(event, node.folder.path)}
              ondragleave={(event) =>
                handleFolderDragLeave(event, node.folder.path)}
              ondrop={(event) => handleFolderDrop(event, node.folder.path)}
            >
              <span class="fm-row-icon" aria-hidden="true">
                {@render iconFolderOpen()}
              </span>
              <span class="fm-row-label">{node.folder.name || "Notes"}</span>
              <span class="fm-row-count">
                {folderCounts.get(node.folder.path) ?? 0}
              </span>
            </button>
            {#each overviewFolderRows as row (row.path)}
              {@const navId = row.id}
              <div
                class="fm-folder-row"
                role="group"
                class:selected={isSelected(navId)}
                class:dragging={treeDrag.entry?.path === row.path}
                class:drop-target={isDropTarget(row.path)}
                class:drop-invalid={isDropInvalid(row.path)}
                style={`--fm-depth: ${row.depth}`}
                oncontextmenu={(event) =>
                  handleFolderContextMenu(event, row.path)}
                ondragover={(event) => handleFolderDragOver(event, row.path)}
                ondragleave={(event) => handleFolderDragLeave(event, row.path)}
                ondrop={(event) => handleFolderDrop(event, row.path)}
              >
                <button
                  type="button"
                  class="fm-chevron-btn"
                  aria-label={row.expanded
                    ? `Collapse ${row.name}`
                    : `Expand ${row.name}`}
                  aria-expanded={row.expanded}
                  onclick={() => toggleFolderExpanded(row.path)}
                >
                  {#if row.expanded}
                    {@render iconChevronDown()}
                  {:else}
                    {@render iconChevronRight()}
                  {/if}
                </button>
                <button
                  type="button"
                  class="fm-row fm-folder-row-main"
                  data-nav-index={navIndex(navId)}
                  draggable="true"
                  onclick={() => {
                    selectNavId(navId);
                    navigateTo({ kind: "folder", path: row.path });
                  }}
                  ondragstart={(event) =>
                    startEntryDrag(event, row.path, row.name, true)}
                  ondragend={endEntryDrag}
                >
                  <span class="fm-row-icon" aria-hidden="true">
                    {#if row.expanded}
                      {@render iconFolderOpen()}
                    {:else}
                      {@render iconFolder()}
                    {/if}
                  </span>
                  <span class="fm-row-label">{row.name}</span>
                  <span class="fm-row-count">{row.count}</span>
                </button>
              </div>
            {/each}
          </div>
        {/if}
      </section>

      <section class="fm-section">
        <button
          type="button"
          class="fm-section-header"
          aria-expanded={sectionsOpen.tags}
          onclick={() => toggleSection("tags")}
        >
          <span class="fm-section-chevron" aria-hidden="true">
            {#if sectionsOpen.tags}
              {@render iconChevronDown()}
            {:else}
              {@render iconChevronRight()}
            {/if}
          </span>
          <span class="fm-section-title">Tags</span>
        </button>
        {#if sectionsOpen.tags}
          <div class="fm-section-list">
            {#if tagItems.length === 0 && untaggedCount === 0}
              <div class="fm-muted-line">No tags</div>
            {:else}
              {#each tagItems as tag (tag.id)}
                <button
                  type="button"
                  class="fm-row fm-row-tag"
                  class:selected={isSelected(tag.id)}
                  data-nav-index={navIndex(tag.id)}
                  onclick={() => selectTag(tag.name, tag.id)}
                >
                  <span class="fm-row-icon" aria-hidden="true">
                    {@render iconTag()}
                  </span>
                  <span class="fm-row-label">{tag.name}</span>
                  <span class="fm-row-count">{tag.count}</span>
                </button>
              {/each}
              {#if untaggedCount > 0}
                {@const navId = "tag:none"}
                <button
                  type="button"
                  class="fm-row"
                  class:selected={isSelected(navId)}
                  data-nav-index={navIndex(navId)}
                  onclick={() => selectTag(null, navId)}
                >
                  <span class="fm-row-icon" aria-hidden="true">
                    {@render iconFileText()}
                  </span>
                  <span class="fm-row-label">Untagged</span>
                  <span class="fm-row-count">{untaggedCount}</span>
                </button>
              {/if}
            {/if}
          </div>
        {/if}
      </section>

      <section class="fm-section">
        <button
          type="button"
          class="fm-section-header"
          aria-expanded={sectionsOpen.properties}
          onclick={() => toggleSection("properties")}
        >
          <span class="fm-section-chevron" aria-hidden="true">
            {#if sectionsOpen.properties}
              {@render iconChevronDown()}
            {:else}
              {@render iconChevronRight()}
            {/if}
          </span>
          <span class="fm-section-title">Properties</span>
        </button>
        {#if sectionsOpen.properties}
          <div class="fm-section-list">
            {#if propertyItems.length === 0}
              <div class="fm-muted-line">No properties</div>
            {:else}
              {#each propertyItems as property (property.id)}
                <button
                  type="button"
                  class="fm-row"
                  class:selected={isSelected(property.id)}
                  data-nav-index={navIndex(property.id)}
                  onclick={() => selectProperty(property.key, property.id)}
                >
                  <span class="fm-row-icon" aria-hidden="true">
                    {@render iconProperties()}
                  </span>
                  <span class="fm-row-label">{property.key}</span>
                  <span class="fm-row-count">{property.count}</span>
                </button>
              {/each}
            {/if}
          </div>
        {/if}
      </section>
    {:else}
      {#if scope.kind === "folder"}
        <nav class="fm-breadcrumbs" aria-label="Folder path">
          {#each breadcrumbSegments as segment, index (segment.path)}
            {#if index > 0}
              <span class="fm-breadcrumb-sep" aria-hidden="true"> / </span>
            {/if}
            <button
              type="button"
              class="fm-breadcrumb"
              class:current={index === breadcrumbSegments.length - 1}
              class:drop-target={isDropTarget(segment.path)}
              class:drop-invalid={isDropInvalid(segment.path)}
              onclick={() => navigateTo({ kind: "folder", path: segment.path })}
              ondragover={(event) => handleFolderDragOver(event, segment.path)}
              ondragleave={(event) =>
                handleFolderDragLeave(event, segment.path)}
              ondrop={(event) => handleFolderDrop(event, segment.path)}
            >
              {segment.name}
            </button>
          {/each}
        </nav>
      {:else}
        <div class="fm-scope-pill-row">
          <span
            class={`fm-scope-pill${scope.kind === "tag" ? " fm-scope-pill-tag" : ""}`}
          >
            {scopePillText}
          </span>
        </div>
      {/if}

      {#if pinnedSectionVisible}
        <section class="fm-section fm-pinned-section">
          <div class="fm-browse-section-heading">
            <span class="fm-browse-heading-icon" aria-hidden="true">
              {@render iconPin()}
            </span>
            <span class="fm-browse-heading-title">Pinned</span>
            <span class="fm-browse-heading-count">{pinnedNotes.length}</span>
          </div>
          <div class="fm-pinned-grid">
            {#each pinnedNotes as entry (entry.path)}
              {@render pinnedCard(entry, `pinned:${entry.path}`)}
            {/each}
          </div>
        </section>
      {/if}

      {#if scope.kind === "folder"}
        <section class="fm-section fm-files-section">
          <div class="fm-browse-section-heading">
            <span class="fm-browse-heading-title">Files</span>
            <span class="fm-browse-heading-count">{filesSectionCount}</span>
          </div>
          {#if folderSections.length === 0}
            <div class="fm-empty-state">
              {pinnedNotes.length > 0
                ? "No other notes in this folder"
                : "No notes in this folder"}
            </div>
          {:else}
            <div class="fm-folder-sections">
              {#each folderSections as section (section.id)}
                <div class="fm-folder-section">
                  <div
                    class="fm-browse-section-heading fm-folder-section-heading"
                    class:drop-target={isDropTarget(section.path)}
                    class:drop-invalid={isDropInvalid(section.path)}
                    role="heading"
                    aria-level="3"
                    title={section.label}
                    oncontextmenu={(event) =>
                      handleFolderContextMenu(event, section.path)}
                    ondragover={(event) =>
                      handleFolderDragOver(event, section.path)}
                    ondragleave={(event) =>
                      handleFolderDragLeave(event, section.path)}
                    ondrop={(event) => handleFolderDrop(event, section.path)}
                  >
                    <span class="fm-browse-heading-icon" aria-hidden="true">
                      {@render iconFolder()}
                    </span>
                    <span class="fm-browse-heading-title">{section.label}</span>
                    <span class="fm-browse-heading-count">
                      {section.notes.length}
                    </span>
                  </div>
                  {#if section.notes.length === 0}
                    <div class="fm-muted-line">No notes in this folder</div>
                  {:else}
                    <div class="fm-note-grid">
                      {#each section.notes as entry (entry.path)}
                        {@render noteCard(entry, `card:${entry.path}`, false)}
                      {/each}
                    </div>
                  {/if}
                </div>
              {/each}
            </div>
          {/if}
        </section>
      {:else if scope.kind !== "pinned"}
        <section class="fm-section fm-files-section">
          <div class="fm-browse-section-heading">
            <span class="fm-browse-heading-title">Files</span>
            <span class="fm-browse-heading-count">{filesSectionCount}</span>
          </div>
          {#if scopeNotes.length === 0}
            <div class="fm-empty-state">{emptyMessage}</div>
          {:else}
            <div class="fm-note-grid">
              {#each scopeNotes as entry (entry.path)}
                {@render noteCard(entry, `scope-note:${entry.path}`, true)}
              {/each}
            </div>
          {/if}
        </section>
      {:else if pinnedNotes.length === 0}
        <div class="fm-empty-state">{emptyMessage}</div>
      {/if}
    {/if}
  </div>

  {#if helpOpen}
    <div class="fm-help-overlay" role="dialog" aria-label="Notes keybindings">
      <div class="fm-help-title">Notes keybindings</div>
      <div class="fm-help-list">
        {#each FM_HELP as entry (entry.keys)}
          <div class="fm-help-row">
            <kbd class="fm-help-key">{entry.keys}</kbd>
            <span class="fm-help-action">{entry.action}</span>
          </div>
        {/each}
      </div>
      <div class="fm-help-hint">Press Esc or ? to close</div>
    </div>
  {/if}
</div>

{#snippet taskProgress(meta: ParsedNoteMeta)}
  {#if meta.tasksTotal > 0}
    <span
      class="fm-task-row"
      aria-label={`${meta.tasksDone} of ${meta.tasksTotal} tasks done`}
    >
      <span class="fm-task-check" aria-hidden="true">
        {meta.tasksDone >= meta.tasksTotal ? "☑" : "☐"}
      </span>
      <span class="fm-task-bar" aria-hidden="true">
        <span
          class="fm-task-fill"
          style={`width: ${Math.round((meta.tasksDone / meta.tasksTotal) * 100)}%`}
        ></span>
      </span>
      <span class="fm-task-count">{meta.tasksDone}/{meta.tasksTotal}</span>
    </span>
  {/if}
{/snippet}

{#snippet propertyPills(chips: PropertyChip[])}
  {#if chips.length > 0}
    <span class="fm-property-pills">
      {#each chips as property (property.key)}
        <span
          class="fm-property-pill"
          title={`${property.key}: ${property.value}`}
        >
          <span class="fm-property-key">{property.key}:</span>
          <span class="fm-property-value">{property.value}</span>
        </span>
      {/each}
    </span>
  {/if}
{/snippet}

{#snippet pinnedCard(entry: NoteEntry, navId: string)}
  <article
    class={`fm-card fm-pinned-card${entry.color === null ? "" : ` fm-color-${entry.color}`}`}
    class:selected={isSelected(navId)}
    class:active={activeFilePath === entry.path}
    class:dragging={treeDrag.entry?.path === entry.path}
    aria-label={`Pinned note ${entry.title}`}
    oncontextmenu={(event) => handleNoteContextMenu(event, entry)}
  >
    <button
      type="button"
      class="fm-card-main"
      data-nav-index={navIndex(navId)}
      draggable="true"
      onclick={() => openEntry(entry, navId)}
      ondragstart={(event) =>
        startEntryDrag(event, entry.path, entry.file.name, false)}
      ondragend={endEntryDrag}
    >
      <span class="fm-card-glyph" aria-hidden="true">
        <NoteIcon icon={entry.meta.icon} filePath={entry.file.name} />
      </span>
      <span class="fm-card-content">
        <span class="fm-card-title">{entry.title}</span>
        {#if entry.meta.description}
          <span class="fm-card-desc">{entry.meta.description}</span>
        {/if}
        {#if entry.meta.tags.length > 0}
          <span class="fm-tag-pills">
            {#each entry.meta.tags as tag (tag)}
              <span class="fm-tag-pill">{tagLabel(tag)}</span>
            {/each}
          </span>
        {/if}
        {@render propertyPills(entry.propertyChips)}
        {@render taskProgress(entry.meta)}
      </span>
    </button>
    <button
      type="button"
      class="fm-pin-btn"
      class:pinned={entry.pinned}
      aria-label={entry.pinned ? "Unpin note" : "Pin note"}
      aria-pressed={entry.pinned}
      title={entry.pinned ? "Unpin note" : "Pin note"}
      onclick={(event) => {
        event.stopPropagation();
        togglePinned(entry.path);
      }}
    >
      {@render iconPin()}
    </button>
  </article>
{/snippet}

{#snippet noteCard(entry: NoteEntry, navId: string, showFolderHint: boolean)}
  <article
    class={`fm-card fm-note-card${entry.color === null ? "" : ` fm-color-${entry.color}`}`}
    class:selected={isSelected(navId)}
    class:active={activeFilePath === entry.path}
    class:dragging={treeDrag.entry?.path === entry.path}
    aria-label={`Note ${entry.title}`}
    oncontextmenu={(event) => handleNoteContextMenu(event, entry)}
  >
    <button
      type="button"
      class="fm-note-main"
      data-nav-index={navIndex(navId)}
      draggable="true"
      onclick={() => openEntry(entry, navId)}
      ondragstart={(event) =>
        startEntryDrag(event, entry.path, entry.file.name, false)}
      ondragend={endEntryDrag}
    >
      <span class="fm-note-top">
        <span class="fm-note-glyph" aria-hidden="true">
          <NoteIcon icon={entry.meta.icon} filePath={entry.file.name} />
        </span>
        <span class="fm-note-title">{entry.title}</span>
      </span>
      {#if entry.meta.description}
        <span class="fm-note-desc">{entry.meta.description}</span>
      {/if}
      {#if showFolderHint}
        <span class="fm-note-folder">{entry.folderHint}</span>
      {/if}
      {#if entry.meta.tags.length > 0}
        <span class="fm-tag-pills">
          {#each entry.meta.tags as tag (tag)}
            <span class="fm-tag-pill">{tagLabel(tag)}</span>
          {/each}
        </span>
      {/if}
      {@render propertyPills(entry.propertyChips)}
      {#if entry.meta.tasksTotal > 0 || entry.meta.date !== null}
        <span class="fm-note-meta-row">
          {@render taskProgress(entry.meta)}
          {#if entry.meta.date !== null}
            <span class="fm-note-date">{formatNoteDate(entry.meta.date)}</span>
          {/if}
        </span>
      {/if}
    </button>
    <button
      type="button"
      class="fm-pin-btn"
      class:pinned={entry.pinned}
      aria-label={entry.pinned ? "Unpin note" : "Pin note"}
      aria-pressed={entry.pinned}
      title={entry.pinned ? "Unpin note" : "Pin note"}
      onclick={(event) => {
        event.stopPropagation();
        togglePinned(entry.path);
      }}
    >
      {@render iconPin()}
    </button>
  </article>
{/snippet}
