<script lang="ts">
  import type { ChinuuFile, GitPushState, GitStatusEntry } from "@chinuu/api";
  import type { FolderTree } from "./tree";
  import { layout, type ZoneId } from "./layout.svelte.ts";
  import PanelSlot from "./PanelSlot.svelte";
  import ZoneResizeHandle from "./ZoneResizeHandle.svelte";
  import { openContextMenu } from "./contextMenu.svelte.ts";
  import { uiIcon } from "../icons/ui";

  const {
    zoneId,
    focusedPanelId,
    folderTree,
    activeFilePath,
    gitEntries,
    gitPushState,
    gitNoRepo,
    gitLoading,
    onOpenFile,
    onConfigureMetadata,
    onOpenPath,
    onStage,
    onUnstage,
    onDiscard,
    onDiscardAll,
    onCommit,
    onPush,
    onCopy,
    onCreateFile,
    onCreateFolder,
    onRename,
    onTrash,
    onDeletePermanently,
    onPaste,
    onMove,
    onTreeError,
    onConfirmDiscard,
    onConfirmDiscardAll,
    onRefresh,
    onOpenFolder,
    onFocusPanel,
    onFocusZone,
  }: {
    zoneId: ZoneId;
    focusedPanelId: string | null;
    folderTree: FolderTree;
    activeFilePath: string | null;
    gitEntries: GitStatusEntry[] | null;
    gitPushState: GitPushState | null;
    gitNoRepo: boolean;
    gitLoading: boolean;
    onOpenFile: (file: ChinuuFile) => void;
    onConfigureMetadata: (path: string) => void;
    onOpenPath: (path: string) => void;
    onStage: (paths: string[]) => void | Promise<void>;
    onUnstage: (paths: string[]) => void | Promise<void>;
    onDiscard: (path: string) => void | Promise<void>;
    onDiscardAll: (paths: string[]) => void | Promise<void>;
    onCommit: (message: string) => Promise<boolean>;
    onPush: () => Promise<string | null>;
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
    onTreeError: (message: string) => void;
    onConfirmDiscard: (path: string) => Promise<boolean>;
    onConfirmDiscardAll: (paths: string[]) => Promise<boolean>;
    onRefresh: () => void | Promise<void>;
    onOpenFolder: () => void | Promise<void>;
    onFocusPanel: (panelId: string) => void;
    onFocusZone: (zoneId: ZoneId) => void;
  } = $props();

  const zone = $derived(
    layout.zones.find((item) => item.id === zoneId) ?? null,
  );
  const panels = $derived(zone?.panels ?? []);
  const activePanelId = $derived(zone?.activePanelId ?? null);
  const zoneEmpty = $derived(panels.length === 0);
  const focused = $derived(
    focusedPanelId !== null && activePanelId === focusedPanelId,
  );
  const zoneWidth = $derived(layout.getZoneWidth(zoneId));
  // Drag hover is shared through the layout store so both zones clear it together.
  const dragOver = $derived(layout.dragOverZoneId === zoneId);

  function panelPropsFor(panelId: string): Record<string, unknown> {
    switch (panelId) {
      case "files":
        return {
          node: folderTree,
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
          onError: onTreeError,
          onRefresh,
        };
      case "git":
        return {
          entries: gitEntries,
          pushState: gitPushState,
          noRepository: gitNoRepo,
          loading: gitLoading,
          activePath: activeFilePath,
          onOpenPath,
          onStage,
          onUnstage,
          onDiscard,
          onDiscardAll,
          onCommit,
          onPush,
          onConfirmDiscard,
          onConfirmDiscardAll,
          onCopy,
        };
      case "manager":
        return {
          node: folderTree,
          activeFilePath,
          active: activePanelId === "manager",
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
          onError: onTreeError,
        };
      default:
        return {};
    }
  }

  function handleSidebarContextMenu(event: MouseEvent) {
    const target = event.target;
    if (
      target instanceof HTMLElement &&
      target.closest(
        ".file-manager, button, input, textarea, select, a, [contenteditable='true'], .zone-tabs, .zone-resize-handle, .git-commit-form, .git-group-header, .tree-root-header",
      )
    ) {
      return;
    }
    openContextMenu(event, [
      {
        id: "refresh",
        label: "Refresh",
        icon: "refresh",
        run: () => onRefresh(),
      },
      {
        id: "open-folder",
        label: "Open folder",
        icon: "folder-open",
        run: () => onOpenFolder(),
      },
    ]);
  }

  function draggedPanelId(event: DragEvent): string | null {
    return (
      layout.draggingPanelId ??
      event.dataTransfer?.getData("text/plain") ??
      null
    );
  }

  function completeDrop(
    panelId: string,
    targetZoneId: ZoneId,
    insertIndex: number,
  ) {
    layout.movePanel(panelId, targetZoneId, insertIndex);
    layout.endPanelDrag();
    onFocusPanel(panelId);
  }

  function handleTabDragStart(event: DragEvent, panelId: string) {
    if (!event.dataTransfer) return;
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", panelId);
    layout.startPanelDrag(panelId);
  }

  function handleTabDragEnd() {
    layout.endPanelDrag();
  }

  function handleTabDragOver(event: DragEvent) {
    if (!layout.draggingPanelId) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
    layout.setDragOverZone(zoneId);
  }

  function handleTabDrop(event: DragEvent, targetIndex: number) {
    event.preventDefault();
    event.stopPropagation();
    const panelId = draggedPanelId(event);
    if (!panelId) {
      layout.endPanelDrag();
      return;
    }
    const target = event.currentTarget;
    let insertIndex = targetIndex;
    if (target instanceof HTMLElement) {
      const rect = target.getBoundingClientRect();
      if (event.clientX > rect.left + rect.width / 2) {
        insertIndex = targetIndex + 1;
      }
    }
    completeDrop(panelId, zoneId, insertIndex);
  }

  function handleZoneDragOver(event: DragEvent) {
    if (!layout.draggingPanelId) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
    layout.setDragOverZone(zoneId);
  }

  function handleZoneDragLeave(event: DragEvent) {
    const current = event.currentTarget;
    if (current instanceof HTMLElement) {
      const related = event.relatedTarget;
      if (related instanceof Node && current.contains(related)) return;
    }
    if (layout.dragOverZoneId === zoneId) {
      layout.setDragOverZone(null);
    }
  }

  function handleZoneDrop(event: DragEvent) {
    event.preventDefault();
    const panelId = draggedPanelId(event);
    if (!panelId) {
      layout.endPanelDrag();
      return;
    }
    completeDrop(panelId, zoneId, panels.length);
  }
</script>

{#if zone}
  <aside
    class="sidebar panel-zone"
    class:focused
    class:empty-zone={zoneEmpty}
    class:drag-over={dragOver}
    data-zone-id={zoneId}
    aria-label={`${zoneId} panels`}
    style={`width: ${zoneWidth}px`}
    ondragover={handleZoneDragOver}
    ondragleave={handleZoneDragLeave}
    ondrop={handleZoneDrop}
    oncontextmenu={handleSidebarContextMenu}
  >
    {#if zoneId === "right"}
      <ZoneResizeHandle {zoneId} onHandleFocus={() => onFocusZone(zoneId)} />
    {/if}
    <div class="sidebar-shell" class:empty-zone={zoneEmpty}>
      {#if zoneEmpty}
        <div class="zone-drop-hint">Drop panel here</div>
      {:else}
        <div
          class="sidebar-tabs zone-tabs"
          role="tablist"
          aria-label={`${zoneId} panels`}
        >
          {#each panels as panelId, index (panelId)}
            {@const panel = layout.getPanel(panelId)}
            {#if panel}
              {@const Glyph = uiIcon(panel.iconId)}
              <button
                type="button"
                id={`panel-tab-${panelId}`}
                role="tab"
                class="sidebar-tab zone-tab"
                class:active={activePanelId === panelId}
                class:dragging={layout.draggingPanelId === panelId}
                aria-selected={activePanelId === panelId}
                aria-controls={`panel-content-${panelId}`}
                draggable="true"
                ondragstart={(event) => handleTabDragStart(event, panelId)}
                ondragend={handleTabDragEnd}
                ondragover={handleTabDragOver}
                ondrop={(event) => handleTabDrop(event, index)}
                onclick={() => onFocusPanel(panelId)}
              >
                <span class="zone-tab-icon" aria-hidden="true">
                  {@render Glyph()}
                </span>
                <span class="zone-tab-title">{panel.title}</span>
              </button>
            {/if}
          {/each}
        </div>

        {#each panels as panelId (panelId)}
          {@const panel = layout.getPanel(panelId)}
          {#if panel}
            <div
              id={`panel-content-${panelId}`}
              class="sidebar-panel"
              role="tabpanel"
              aria-labelledby={`panel-tab-${panelId}`}
              hidden={activePanelId !== panelId}
            >
              <PanelSlot {panel} panelProps={panelPropsFor(panelId)} />
            </div>
          {/if}
        {/each}
      {/if}
    </div>
    {#if zoneId === "left"}
      <ZoneResizeHandle {zoneId} onHandleFocus={() => onFocusZone(zoneId)} />
    {/if}
  </aside>
{/if}
