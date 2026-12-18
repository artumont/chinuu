<script lang="ts">
  import type { ChinuuFile } from "@chinuu/api";
  import type { FolderTree } from "./tree";

  let {
    node,
    selectedPath,
    onOpenFile,
  }: {
    node: FolderTree;
    selectedPath: string | null;
    onOpenFile: (file: ChinuuFile) => void;
  } = $props();

  function formatSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
</script>

{#snippet folderNode(folder: FolderTree)}
  <details class="tree-folder" open>
    <summary>{folder.folder.name}</summary>
    <div class="tree-children">
      {#each folder.folders as child (child.folder.id)}
        {@render folderNode(child)}
      {/each}
      {#each folder.files as file (file.id)}
        <button
          type="button"
          class="tree-file"
          class:active={selectedPath === file.path}
          onclick={() => onOpenFile(file)}
        >
          <span class="tree-file-name">{file.name}</span>
          <span class="tree-file-size">{formatSize(file.size)}</span>
        </button>
      {/each}
    </div>
  </details>
{/snippet}

{#each node.folders as folder (folder.folder.id)}
  {@render folderNode(folder)}
{/each}
{#each node.files as file (file.id)}
  <button
    type="button"
    class="tree-file"
    class:active={selectedPath === file.path}
    onclick={() => onOpenFile(file)}
  >
    <span class="tree-file-name">{file.name}</span>
    <span class="tree-file-size">{formatSize(file.size)}</span>
  </button>
{/each}
