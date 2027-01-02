<script lang="ts">
  import type { Command } from "prosemirror-state";
  import { ChartBar, Image as ImageIcon, List, ListOrdered, Minus, Quote, Sigma, SquareCode, Table, Workflow } from "lucide-svelte";
  import {
    insertChart,
    insertHorizontalRule,
    insertImage,
    insertMathBlock,
    insertMathInline,
    insertMermaid,
    insertTable,
    toggleBlockquote,
    toggleCodeBlock,
    toggleHeading,
    toggleList,
  } from "../commands";
  import { schema } from "../markdown";

  let {
    left,
    top,
    active,
    oncommand,
  }: { left: number; top: number; active: Record<string, boolean>; oncommand: (command: Command) => void } = $props();
</script>

<div class="insert-menu" role="menu" tabindex="-1" data-editor-ui data-editor-menu="insert" style="left: {left}px; top: {top}px" onmousedown={(event) => event.preventDefault()}>
  <button type="button" class={"item" + (active.h1 ? " current" : "")} role="menuitem" onclick={() => oncommand(toggleHeading(1))}><span class="badge">H1</span> Big heading <span class="shortcut">Ctrl+Shift+1</span></button>
  <button type="button" class={"item" + (active.h2 ? " current" : "")} role="menuitem" onclick={() => oncommand(toggleHeading(2))}><span class="badge">H2</span> Medium heading <span class="shortcut">Ctrl+Shift+2</span></button>
  <button type="button" class={"item" + (active.h3 ? " current" : "")} role="menuitem" onclick={() => oncommand(toggleHeading(3))}><span class="badge">H3</span> Small heading <span class="shortcut">Ctrl+Shift+3</span></button>
  <button type="button" class={"item" + (active.h4 ? " current" : "")} role="menuitem" onclick={() => oncommand(toggleHeading(4))}><span class="badge">H4</span> Extra small heading <span class="shortcut">Ctrl+Shift+4</span></button>
  <div class="divider"></div>
  <button type="button" class={"item" + (active.bulletList ? " current" : "")} role="menuitem" onclick={() => oncommand(toggleList(schema.nodes.bullet_list))}><List size={15} /> Bulleted list <span class="shortcut">Ctrl+Shift+8</span></button>
  <button type="button" class={"item" + (active.orderedList ? " current" : "")} role="menuitem" onclick={() => oncommand(toggleList(schema.nodes.ordered_list))}><ListOrdered size={15} /> Ordered list <span class="shortcut">Ctrl+Shift+9</span></button>
  <button type="button" class={"item" + (active.blockquote ? " current" : "")} role="menuitem" onclick={() => oncommand(toggleBlockquote())}><Quote size={15} /> Blockquote</button>
  <button type="button" class={"item" + (active.codeBlock ? " current" : "")} role="menuitem" onclick={() => oncommand(toggleCodeBlock())}><SquareCode size={15} /> Code block</button>
  <div class="divider"></div>
  <button type="button" class="item" role="menuitem" onclick={() => oncommand(insertImage())}><ImageIcon size={15} /> Image</button>
  <button type="button" class="item" role="menuitem" onclick={() => oncommand(insertHorizontalRule())}><Minus size={15} /> Divider</button>
  <div class="divider"></div>
  <button type="button" class="item" role="menuitem" onclick={() => oncommand(insertTable())}><Table size={15} /> Table</button>
  <button type="button" class="item" role="menuitem" onclick={() => oncommand(toggleCodeBlock())}><SquareCode size={15} /> Code block</button>
  <button type="button" class="item" role="menuitem" onclick={() => oncommand(insertMathBlock())}><Sigma size={15} /> Math block</button>
  <button type="button" class="item" role="menuitem" onclick={() => oncommand(insertMathInline())}><Sigma size={15} /> Inline math</button>
  <button type="button" class="item" role="menuitem" onclick={() => oncommand(insertMermaid())}><Workflow size={15} /> Mermaid diagram</button>
  <button type="button" class="item" role="menuitem" onclick={() => oncommand(insertChart())}><ChartBar size={15} /> Chart</button>
</div>

<style>
  .insert-menu {
    position: fixed;
    z-index: 60;
    width: 320px;
    padding: 4px;
    background: var(--chinuu-surface);
    border: 1px solid var(--chinuu-border);
    border-radius: 8px;
    box-shadow: 0 8px 24px var(--chinuu-shadow);
  }

  .item {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    padding: 7px 8px;
    background: transparent;
    border: none;
    border-radius: 5px;
    color: var(--chinuu-icon);
    cursor: pointer;
    font-size: 0.85rem;
    text-align: left;
  }

  .item.current,
  .item:hover {
    background: var(--chinuu-accent);
    color: var(--chinuu-accent-text);
  }

  .shortcut {
    margin-left: auto;
    color: var(--chinuu-shortcut);
    font-size: 0.7rem;
  }

  .item.current .shortcut,
  .item:hover .shortcut {
    color: var(--chinuu-accent-text-soft);
  }

  .badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    font-size: 0.72rem;
    font-weight: 700;
    color: var(--chinuu-badge);
  }

  .item:hover .badge,
  .item.current .badge {
    color: var(--chinuu-accent-text);
  }

  .divider {
    height: 1px;
    margin: 4px 6px;
    background: var(--chinuu-border);
  }
</style>
