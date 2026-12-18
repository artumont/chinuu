<script lang="ts">
  import { StateEffect } from "@codemirror/state";
  import { EditorView } from "@codemirror/view";
  import { onMount } from "svelte";
  import { open } from "@tauri-apps/plugin-dialog";
  import {
    indexFolder,
    openNote,
    saveNote,
    type ChinuuError,
    type ChinuuFile,
    type ChinuuFsIndex,
  } from "@chinuu/api";
  import { chinuuDark, initEditor, type EditorHandle } from "@chinuu/editor";
  import FileTree from "./lib/FileTree.svelte";
  import { buildFolderTree, findFileByPath } from "./lib/tree";

  let fsIndex = $state<ChinuuFsIndex | null>(null);
  let folderTree = $derived(fsIndex ? buildFolderTree(fsIndex) : null);
  let activeFile = $state<ChinuuFile | null>(null);
  let dirty = $state(false);
  let errorMessage = $state<string | null>(null);
  let loading = $state(false);
  let editorPane = $state<HTMLDivElement | null>(null);

  let editor: EditorHandle | null = null;
  let savedContent = "";
  let stateEpoch = 0;

  $effect(() => {
    if (activeFile) {
      document.title = `${dirty ? "● " : ""}${activeFile.name} - chinuu`;
    } else {
      document.title = "chinuu";
    }
  });

  onMount(() => {
    const target = editorPane;
    if (!target) return;

    const handle = initEditor(target, "", { theme: chinuuDark });
    handle.view.dispatch({
      effects: StateEffect.appendConfig.of(
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            dirty = update.state.doc.toString() !== savedContent;
          }
        }),
      ),
    });
    editor = handle;

    return () => {
      handle.destroy();
      editor = null;
    };
  });

  function formatError(error: unknown): string {
    if (typeof error === "object" && error !== null && "message" in error) {
      const message = (error as ChinuuError).message;
      if (typeof message === "string") return message;
    }
    return String(error);
  }

  async function openFolderDialog() {
    try {
      const selected = await open({ directory: true, multiple: false });
      if (!selected) return;
      const root = Array.isArray(selected) ? selected[0] : selected;
      if (!root) return;
      await loadNewFolder(root);
    } catch (error) {
      errorMessage = formatError(error);
    }
  }

  function claimEpoch(): number {
    loading = false;
    stateEpoch += 1;
    return stateEpoch;
  }

  async function loadNewFolder(root: string) {
    const epoch = claimEpoch();
    loading = true;
    try {
      const index = await indexFolder(root);
      if (epoch !== stateEpoch) return;
      fsIndex = index;
      activeFile = null;
      savedContent = "";
      dirty = false;
      errorMessage = null;
      editor?.setValue("");
    } catch (error) {
      if (epoch !== stateEpoch) return;
      errorMessage = formatError(error);
    } finally {
      if (epoch === stateEpoch) loading = false;
    }
  }

  async function refreshFolder() {
    if (!fsIndex) return;
    const root = fsIndex.rootPath;
    const epoch = claimEpoch();
    loading = true;
    try {
      const index = await indexFolder(root);
      if (epoch !== stateEpoch) return;
      fsIndex = index;
      errorMessage = null;
      if (activeFile) {
        const refreshed = findFileByPath(index, activeFile.path);
        if (refreshed) activeFile = refreshed;
      }
    } catch (error) {
      if (epoch !== stateEpoch) return;
      errorMessage = formatError(error);
    } finally {
      if (epoch === stateEpoch) loading = false;
    }
  }

  async function handleOpenFile(file: ChinuuFile) {
    if (!editor) return;
    const epoch = claimEpoch();
    try {
      const note = await openNote(file.path);
      if (epoch !== stateEpoch) return;
      savedContent = note.content;
      activeFile = note.file;
      editor.setValue(note.content);
      dirty = false;
      errorMessage = null;
    } catch (error) {
      if (epoch !== stateEpoch) return;
      errorMessage = formatError(error);
    }
  }

  async function saveActiveFile() {
    if (!activeFile || !editor) return;
    const content = editor.getValue();
    const path = activeFile.path;
    const root = fsIndex?.rootPath ?? null;
    const epoch = claimEpoch();
    try {
      const saved = await saveNote(path, content);
      if (epoch !== stateEpoch) return;
      savedContent = content;
      activeFile = saved;
      dirty = false;
      errorMessage = null;
      if (root) {
        try {
          const index = await indexFolder(root);
          if (epoch !== stateEpoch) return;
          fsIndex = index;
          if (activeFile?.path === path) {
            const refreshed = findFileByPath(index, path);
            if (refreshed) activeFile = refreshed;
          }
        } catch (error) {
          if (epoch !== stateEpoch) return;
          errorMessage = `Saved, but could not refresh folder: ${formatError(error)}`;
        }
      }
    } catch (error) {
      if (epoch !== stateEpoch) return;
      errorMessage = formatError(error);
    }
  }

  function handleKeydown(event: KeyboardEvent) {
    const modifier = event.metaKey || event.ctrlKey;
    if (!modifier || event.altKey || event.key.toLowerCase() !== "s") return;
    event.preventDefault();
    void saveActiveFile();
  }
</script>

<svelte:window onkeydown={handleKeydown} />

<div class="app">
  <header class="topbar">
    <div class="topbar-left">
      <span class="app-name">chinuu</span>
      {#if folderTree}
        <span class="folder-name" title={folderTree.folder.path}
          >{folderTree.folder.name}</span
        >
      {/if}
      {#if activeFile}
        <span class="note-title">
          {activeFile.name}
          {#if dirty}
            <span class="dirty-dot" title="Unsaved changes">●</span>
          {/if}
        </span>
      {/if}
    </div>
    <div class="topbar-actions">
      {#if fsIndex}
        <button type="button" class="btn" onclick={refreshFolder} disabled={loading}
          >Refresh</button
        >
      {/if}
      <button
        type="button"
        class="btn primary"
        onclick={openFolderDialog}
        disabled={loading}>Open folder</button
      >
    </div>
  </header>

  {#if errorMessage}
    <div class="error-bar" role="alert">
      <span>{errorMessage}</span>
      <button
        type="button"
        class="error-dismiss"
        aria-label="Dismiss error"
        onclick={() => (errorMessage = null)}>×</button
      >
    </div>
  {/if}

  <div class="workspace">
    {#if folderTree}
      <aside class="sidebar">
        <FileTree
          node={folderTree}
          selectedPath={activeFile?.path ?? null}
          onOpenFile={handleOpenFile}
        />
      </aside>
    {/if}

    <main class="editor-area">
      <div class="editor-pane" bind:this={editorPane}></div>

      {#if !folderTree}
        <div class="placeholder">
          <div>
            <p>Open a folder to start editing notes.</p>
            <button
              type="button"
              class="btn primary"
              onclick={openFolderDialog}
              disabled={loading}>Open folder</button
            >
          </div>
        </div>
      {:else if !activeFile}
        <div class="placeholder">
          <p>Select a note in the sidebar.</p>
        </div>
      {/if}
    </main>
  </div>
</div>
