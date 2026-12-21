<script lang="ts">
  import type { GitPushState, GitStatusEntry } from "@chinuu/api";
  import FileIcon from "../icons/FileIcon.svelte";
  import { iconDiscard, iconGitBranch, iconMinus, iconPlus } from "../icons/ui";
  import {
    openContextMenu,
    type ContextMenuItem,
  } from "./contextMenu.svelte.ts";

  type GitGroupId = "staged" | "changes";

  const GIT_GROUPS: { id: GitGroupId; title: string }[] = [
    { id: "staged", title: "Staged changes" },
    { id: "changes", title: "Changes" },
  ];

  interface GitStatusRow {
    key: string;
    entry: GitStatusEntry;
    index: number;
  }

  interface GitStatusSection {
    group: GitGroupId;
    title: string;
    rows: GitStatusRow[];
  }

  const {
    entries,
    pushState,
    noRepository,
    loading,
    activePath,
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
  }: {
    entries: GitStatusEntry[] | null;
    pushState: GitPushState | null;
    noRepository: boolean;
    loading: boolean;
    activePath: string | null;
    onOpenPath: (path: string) => void;
    onStage: (paths: string[]) => void | Promise<void>;
    onUnstage: (paths: string[]) => void | Promise<void>;
    onDiscard: (path: string) => void | Promise<void>;
    onDiscardAll: (paths: string[]) => void | Promise<void>;
    onCommit: (message: string) => Promise<boolean>;
    onPush: () => Promise<string | null>;
    onConfirmDiscard: (path: string) => Promise<boolean>;
    onConfirmDiscardAll: (paths: string[]) => Promise<boolean>;
    onCopy: (text: string, label: string) => void;
  } = $props();

  let selectionIndex = $state(0);
  let container = $state<HTMLDivElement | null>(null);
  let commitMessage = $state("");
  let committing = $state(false);
  let pushing = $state(false);
  let pushMessage = $state<string | null>(null);

  function belongsToGroup(entry: GitStatusEntry, group: GitGroupId): boolean {
    return group === "staged" ? entry.staged : entry.unstaged;
  }

  function buildSections(items: GitStatusEntry[]): GitStatusSection[] {
    const sections: GitStatusSection[] = [];
    let index = 0;
    for (const { id, title } of GIT_GROUPS) {
      const rows: GitStatusRow[] = [];
      for (const entry of items) {
        if (belongsToGroup(entry, id)) {
          rows.push({ key: `${id}:${entry.path}`, entry, index });
          index += 1;
        }
      }
      if (rows.length > 0) {
        sections.push({ group: id, title, rows });
      }
    }
    return sections;
  }

  const sections = $derived(entries ? buildSections(entries) : []);
  const flatRows = $derived(sections.flatMap((section) => section.rows));
  const canCommit = $derived(
    (entries?.length ?? 0) > 0 && commitMessage.trim().length > 0,
  );
  const canPush = $derived(
    !pushing &&
      (pushState?.hasUpstream ?? false) &&
      (pushState?.ahead ?? 0) > 0,
  );
  const pushTitle = $derived.by(() => {
    if (pushing) return "Pushing…";
    if (!pushState) return "Loading Git status…";
    if (!pushState.hasUpstream) {
      return "No upstream configured for this branch";
    }
    if (pushState.ahead === 0) return "Nothing to push";
    return `Push ${pushState.branch ?? "branch"} to ${pushState.remote ?? "remote"}`;
  });

  $effect(() => {
    const maxIndex = Math.max(0, flatRows.length - 1);
    if (selectionIndex > maxIndex) {
      selectionIndex = maxIndex;
    }
  });

  function isDeleted(entry: GitStatusEntry): boolean {
    return entry.status === "deleted";
  }

  function canStage(entry: GitStatusEntry): boolean {
    return entry.unstaged;
  }

  function canDiscard(entry: GitStatusEntry): boolean {
    return entry.unstaged;
  }

  function discardLabel(entry: GitStatusEntry): string {
    return entry.status === "untracked" ? "Delete new file" : "Discard changes";
  }

  async function discardWithConfirm(entry: GitStatusEntry) {
    if (await onConfirmDiscard(entry.path)) await onDiscard(entry.path);
  }

  async function discardAllWithConfirm(paths: string[]) {
    if (paths.length === 0) return;
    if (await onConfirmDiscardAll(paths)) await onDiscardAll(paths);
  }

  function openEntry(entry: GitStatusEntry) {
    if (isDeleted(entry)) return;
    onOpenPath(entry.absPath);
  }

  export function focus() {
    container?.focus();
  }

  export function select(index: number) {
    if (flatRows.length === 0) {
      selectionIndex = 0;
      return;
    }
    selectionIndex = Math.min(Math.max(index, 0), flatRows.length - 1);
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
    select(flatRows.length - 1);
  }

  export function enterSelection() {
    const row = flatRows[selectionIndex];
    if (row) openEntry(row.entry);
  }

  function handleRowContextMenu(
    event: MouseEvent,
    row: GitStatusRow,
    group: GitGroupId,
  ) {
    const entry = row.entry;
    if (group === "staged") {
      openContextMenu(event, [
        {
          id: "unstage",
          label: "Unstage",
          icon: "minus",
          run: () => onUnstage([entry.path]),
        },
        ...(canDiscard(entry)
          ? [
              {
                id: "discard",
                label: discardLabel(entry),
                icon: "discard",
                danger: true,
                run: () => discardWithConfirm(entry),
              },
            ]
          : []),
        {
          id: "copy-path",
          label: "Copy path",
          icon: "copy-path",
          run: () => onCopy(entry.absPath, "path"),
        },
      ]);
      return;
    }
    const items: ContextMenuItem[] = [];
    if (canStage(entry)) {
      items.push({
        id: "stage",
        label: "Stage",
        icon: "plus",
        run: () => onStage([entry.path]),
      });
    }
    if (canDiscard(entry)) {
      items.push({
        id: "discard",
        label: discardLabel(entry),
        icon: "discard",
        danger: true,
        run: () => discardWithConfirm(entry),
      });
    }
    items.push({
      id: "copy-path",
      label: "Copy path",
      icon: "copy-path",
      run: () => onCopy(entry.absPath, "path"),
    });
    openContextMenu(event, items);
  }

  function handleRowClick(index: number, entry: GitStatusEntry) {
    select(index);
    openEntry(entry);
    container?.focus();
  }

  function stageablePaths(section: GitStatusSection): string[] {
    return section.rows
      .filter((row) => canStage(row.entry))
      .map((row) => row.entry.path);
  }

  function discardablePaths(section: GitStatusSection): string[] {
    return section.rows
      .filter((row) => canDiscard(row.entry))
      .map((row) => row.entry.path);
  }

  async function submitCommit() {
    if (committing || !canCommit) return;
    committing = true;
    try {
      const committed = await onCommit(commitMessage);
      if (committed) commitMessage = "";
    } finally {
      committing = false;
    }
  }

  async function submitPush() {
    if (pushing) return;
    pushing = true;
    pushMessage = null;
    try {
      const message = await onPush();
      if (message) pushMessage = message;
    } finally {
      pushing = false;
    }
  }
</script>

<div class="git-view">
  {#if noRepository}
    <p class="sidebar-empty">Not a git repository.</p>
  {:else}
    <form
      class="git-commit-form"
      onsubmit={(event) => {
        event.preventDefault();
        void submitCommit();
      }}
    >
      <input
        class="git-commit-input"
        type="text"
        aria-label="Commit message"
        placeholder="Message"
        bind:value={commitMessage}
      />
      <div class="git-commit-actions">
        <button
          type="submit"
          class="btn primary git-commit-button"
          disabled={!canCommit || committing}
        >
          {committing ? "Committing…" : "Commit"}
        </button>
        <button
          type="button"
          class="btn git-push-button"
          disabled={!canPush}
          title={pushTitle}
          onclick={() => void submitPush()}
        >
          {pushing ? "Pushing…" : "Push"}
        </button>
      </div>
      {#if pushMessage}
        <span class="git-push-feedback" role="status">{pushMessage}</span>
      {/if}
    </form>

    <div
      class="git-list"
      role="listbox"
      aria-label="Git changes"
      tabindex="0"
      bind:this={container}
    >
      {#if sections.length > 0}
        {#each sections as section (section.group)}
          <section class="git-group" role="group" aria-label={section.title}>
            <h3 class="git-group-header">
              <span class="git-group-icon" aria-hidden="true">
                {@render iconGitBranch()}
              </span>
              <span class="git-group-title">{section.title}</span>
              {#if section.group === "staged"}
                <button
                  type="button"
                  class="git-group-action"
                  title="Unstage all"
                  aria-label="Unstage all"
                  onclick={() => {
                    void onUnstage(section.rows.map((row) => row.entry.path));
                  }}
                >
                  {@render iconMinus()}
                </button>
              {:else}
                {#if discardablePaths(section).length > 0}
                  <button
                    type="button"
                    class="git-group-action"
                    title="Discard all changes (new files are deleted)"
                    aria-label="Discard all changes"
                    onclick={() => {
                      void discardAllWithConfirm(discardablePaths(section));
                    }}
                  >
                    {@render iconDiscard()}
                  </button>
                {/if}
                <button
                  type="button"
                  class="git-group-action"
                  title="Stage all"
                  aria-label="Stage all"
                  disabled={stageablePaths(section).length === 0}
                  onclick={() => {
                    void onStage(stageablePaths(section));
                  }}
                >
                  {@render iconPlus()}
                </button>
              {/if}
            </h3>
            {#each section.rows as row (row.key)}
              <div
                class="git-row-shell"
                class:selected={row.index === selectionIndex}
                class:active={activePath === row.entry.absPath}
                role="group"
                aria-label={row.entry.path}
                oncontextmenu={(event) =>
                  handleRowContextMenu(event, row, section.group)}
              >
                <button
                  type="button"
                  role="option"
                  tabindex="-1"
                  class="git-row"
                  aria-selected={row.index === selectionIndex}
                  disabled={isDeleted(row.entry)}
                  title={row.entry.path}
                  onclick={() => handleRowClick(row.index, row.entry)}
                >
                  <span class="git-row-icon" aria-hidden="true">
                    <FileIcon filePath={row.entry.path} />
                  </span>
                  <span class="git-row-path">{row.entry.path}</span>
                </button>
                <span class="git-row-actions">
                  {#if section.group === "staged"}
                    <button
                      type="button"
                      class="git-row-action"
                      title={`Unstage ${row.entry.path}`}
                      aria-label={`Unstage ${row.entry.path}`}
                      onclick={() => void onUnstage([row.entry.path])}
                    >
                      {@render iconMinus()}
                    </button>
                  {:else}
                    {#if canStage(row.entry)}
                      <button
                        type="button"
                        class="git-row-action"
                        title={`Stage ${row.entry.path}`}
                        aria-label={`Stage ${row.entry.path}`}
                        onclick={() => void onStage([row.entry.path])}
                      >
                        {@render iconPlus()}
                      </button>
                    {/if}
                    {#if canDiscard(row.entry)}
                      <button
                        type="button"
                        class="git-row-action"
                        title={`${discardLabel(row.entry)} in ${row.entry.path}`}
                        aria-label={`${discardLabel(row.entry)} in ${row.entry.path}`}
                        onclick={() => void discardWithConfirm(row.entry)}
                      >
                        {@render iconDiscard()}
                      </button>
                    {/if}
                  {/if}
                </span>
              </div>
            {/each}
          </section>
        {/each}
      {:else if entries !== null}
        <p class="sidebar-empty">Working tree clean.</p>
      {:else if loading}
        <p class="sidebar-empty">Loading Git status…</p>
      {/if}
    </div>
  {/if}
</div>
