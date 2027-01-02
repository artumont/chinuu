<script lang="ts">
  import { untrack } from "svelte";
  import katex from "katex";

  let {
    initialValue = "",
    block = true,
    onsave,
    onclose,
  }: {
    initialValue?: string;
    block?: boolean;
    onsave: (value: string) => void;
    onclose: () => void;
  } = $props();

  let value = $state(untrack(() => initialValue));
  let previewEl = $state<HTMLElement | undefined>(undefined);

  $effect(() => {
    if (!previewEl) return;
    const tex = value;
    try {
      katex.render(tex || "\\text{empty}", previewEl, { displayMode: block, throwOnError: false });
    } catch {
      previewEl.textContent = tex;
    }
  });

  function handleWindowKeydown(event: KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault();
      onclose();
    } else if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      onsave(value);
    }
  }
</script>

<svelte:window onkeydown={handleWindowKeydown} />

<div class="backdrop" role="presentation" onmousedown={(event) => { if (event.target === event.currentTarget) onclose(); }}>
  <div class="modal" role="dialog" aria-modal="true" aria-label={block ? "Edit math block" : "Edit inline math"}>
    <header>
      <h2>{block ? "Edit math block" : "Edit inline math"}</h2>
      <button type="button" class="close" aria-label="Close" onclick={onclose}>×</button>
    </header>

    <textarea bind:value spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="LaTeX"></textarea>
    <div class="preview" bind:this={previewEl}></div>

    <footer>
      <button type="button" class="cancel" onclick={onclose}>Cancel</button>
      <button type="button" class="save" onclick={() => onsave(value)}>Save</button>
    </footer>
  </div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 100;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 2rem;
    background: rgba(0, 0, 0, 0.55);
    backdrop-filter: blur(4px);
  }

  .modal {
    display: flex;
    flex-direction: column;
    width: min(620px, 100%);
    background: var(--chinuu-surface);
    border: 1px solid var(--chinuu-border);
    border-radius: 10px;
    box-shadow: 0 24px 64px var(--chinuu-shadow);
    color: var(--chinuu-text);
    overflow: hidden;
  }

  header {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px 16px;
    border-bottom: 1px solid var(--chinuu-border-subtle);
  }

  h2 {
    margin: 0;
    flex: 1;
    font-size: 0.95rem;
    font-weight: 600;
    color: var(--chinuu-text-strong);
  }

  .close {
    width: 28px;
    height: 28px;
    padding: 0;
    background: transparent;
    border: none;
    border-radius: 5px;
    color: var(--chinuu-icon);
    font-size: 1.2rem;
    cursor: pointer;
  }

  .close:hover {
    background: var(--chinuu-hover);
    color: var(--chinuu-icon-strong);
  }

  textarea {
    min-height: 160px;
    margin: 12px 16px 0;
    padding: 12px;
    background: var(--chinuu-code-block-bg);
    border: 1px solid var(--chinuu-border-subtle);
    border-radius: 8px;
    color: var(--chinuu-code-text);
    font-family: "JetBrains Mono", ui-monospace, monospace;
    font-size: 0.85rem;
    line-height: 1.6;
    resize: vertical;
    outline: none;
  }

  .preview {
    margin: 12px 16px;
    padding: 16px;
    min-height: 72px;
    max-height: 240px;
    overflow: auto;
    background: var(--chinuu-code-block-bg);
    border: 1px solid var(--chinuu-border-subtle);
    border-radius: 8px;
    color: var(--chinuu-text-strong);
    text-align: center;
  }

  footer {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    padding: 10px 16px;
    border-top: 1px solid var(--chinuu-border-subtle);
  }

  footer button {
    padding: 6px 12px;
    border: 1px solid transparent;
    border-radius: 6px;
    cursor: pointer;
    font-size: 0.82rem;
  }

  .cancel {
    background: transparent;
    border-color: var(--chinuu-border);
    color: var(--chinuu-text);
  }

  .cancel:hover {
    background: var(--chinuu-hover);
  }

  .save {
    background: var(--chinuu-accent);
    color: var(--chinuu-accent-text);
  }
</style>
