<script lang="ts">
  import { GripVertical, Plus } from "lucide-svelte";

  let {
    state,
    open,
    showBlockLabels,
    oninsert,
    ondragstart,
  }: {
    state: {
      visible: boolean;
      empty: boolean;
      hovered: boolean;
      left: number;
      top: number;
      label: string;
      pos: number;
      blockStart: number;
      headings: { key: number; left: number; top: number; label: string }[];
    };
    open: boolean;
    showBlockLabels: boolean;
    oninsert: () => void;
    ondragstart: (event: PointerEvent) => void;
  } = $props();
</script>

{#if state.visible}
  {#if state.empty}
    <button
      type="button"
      class={"plus" + (open ? " open" : "")}
      data-editor-ui
      data-editor-menu="gutter"
      style="left: {state.left}px; top: {state.top}px"
      title="Insert block"
      aria-label="Insert block"
      onmousedown={(event) => event.preventDefault()}
      onclick={oninsert}
    ><Plus size={16} /></button>
  {:else if state.hovered}
    <div class="gutter-block hovered" data-editor-ui data-editor-menu="gutter" style="left: {state.left}px; top: {state.top}px">
      <button
        type="button"
        class="grip"
        title="Drag to reorder"
        aria-label="Drag to reorder"
        onmousedown={(event) => event.preventDefault()}
        onpointerdown={ondragstart}
      ><GripVertical size={14} /></button>
    </div>
  {/if}
{/if}

{#if showBlockLabels}
  {#each state.headings as heading (heading.key)}
    {#if !(state.visible && heading.key === state.blockStart && (state.hovered || state.empty))}
      <div class="gutter-block" data-editor-ui data-editor-menu="gutter" style="left: {heading.left}px; top: {heading.top}px">
        <span class="type-label">{heading.label}</span>
      </div>
    {/if}
  {/each}
{/if}

<style>
  .plus {
    position: fixed;
    z-index: 55;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    margin-left: 16px;
    padding: 0;
    background: transparent;
    border: none;
    border-radius: 5px;
    color: var(--chinuu-gutter);
    cursor: pointer;
  }

  .plus:hover,
  .plus.open {
    background: var(--chinuu-gutter-hover-bg);
    color: var(--chinuu-icon-strong);
  }

  .gutter-block {
    position: fixed;
    z-index: 55;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 4px;
    width: 42px;
    height: 28px;
    color: var(--chinuu-gutter);
    font-size: 0.78rem;
    user-select: none;
  }

  .type-label {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 24px;
    padding: 0 4px;
    background: transparent;
    border: none;
    border-radius: 4px;
    color: inherit;
    cursor: pointer;
    font-size: 0.78rem;
    font-weight: 600;
  }

  .type-label:hover,
  .type-label.open {
    background: var(--chinuu-gutter-hover-bg);
    color: var(--chinuu-text);
  }

  .grip {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 22px;
    padding: 0;
    background: transparent;
    border: none;
    border-radius: 4px;
    color: var(--chinuu-gutter);
    cursor: grab;
  }

  .grip:hover {
    color: var(--chinuu-icon);
  }

  .grip:active {
    cursor: grabbing;
  }
</style>
