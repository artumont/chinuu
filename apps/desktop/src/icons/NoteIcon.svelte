<script lang="ts">
  import { createRawSnippet } from "svelte";
  import FileIcon from "./FileIcon.svelte";
  import { noteIconSvg } from "./noteIcons";

  const {
    icon = null,
    filePath = "",
  }: { icon?: string | null; filePath?: string } = $props();

  const noteSnippet = $derived.by(() => {
    const markup = noteIconSvg(icon);
    if (markup === null) return null;
    return createRawSnippet(() => ({ render: () => markup }));
  });
</script>

{#if noteSnippet}
  {@render noteSnippet()}
{:else}
  <FileIcon {filePath} />
{/if}
