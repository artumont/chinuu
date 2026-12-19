<script lang="ts">
  import { createRawSnippet } from "svelte";
  import { fileIconFor } from "./index";

  const { filePath }: { filePath: string } = $props();

  const icon = $derived.by(() => {
    const { svg, color } = fileIconFor(filePath);
    return {
      color,
      snippet: createRawSnippet(() => ({ render: () => svg })),
    };
  });
</script>

<span
  class="file-icon"
  style={`color: var(--icon-${icon.color}, currentColor)`}
  aria-hidden="true"
>
  {@render icon.snippet()}
</span>

<style>
  .file-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    line-height: 1;
  }
</style>
