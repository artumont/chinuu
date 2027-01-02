<script lang="ts">
  import type { Command } from "prosemirror-state";
  import {
    Bold,
    ChartBar,
    ChevronRight,
    Code,
    Heading1,
    Heading2,
    Heading3,
    Heading4,
    Image as ImageIcon,
    Italic,
    Link as LinkIcon,
    List,
    ListOrdered,
    Minus,
    Quote,
    Sigma,
    SquareCode,
    Table,
    Trash2,
    Workflow,
  } from "lucide-svelte";
  import { toggleMark } from "prosemirror-commands";
  import { addColumnAfter, addColumnBefore, addRowAfter, addRowBefore, deleteColumn, deleteRow, deleteTable } from "prosemirror-tables";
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
    toggleLink,
    toggleList,
  } from "../commands";
  import { schema } from "../markdown";

  let { left, top, active, oncommand }: { left: number; top: number; active: Record<string, boolean>; oncommand: (command: Command) => void } = $props();

  let openSubmenu = $state<string | null>(null);
  let flip = $derived(left + 460 > window.innerWidth);
</script>

<div class="menu" role="menu" tabindex="-1" data-editor-ui data-editor-menu="context" style="left: {left}px; top: {top}px" onmousedown={(event) => event.preventDefault()}>
  <button type="button" class="item" role="menuitem" onmouseenter={() => (openSubmenu = null)} onclick={() => oncommand(toggleMark(schema.marks.strong))}><Bold size={15} /> Bold <span class="shortcut">Mod+B</span></button>
  <button type="button" class="item" role="menuitem" onmouseenter={() => (openSubmenu = null)} onclick={() => oncommand(toggleMark(schema.marks.em))}><Italic size={15} /> Italic <span class="shortcut">Mod+I</span></button>
  <button type="button" class="item" role="menuitem" onmouseenter={() => (openSubmenu = null)} onclick={() => oncommand(toggleMark(schema.marks.code))}><Code size={15} /> Inline code <span class="shortcut">Mod+`</span></button>
  <button type="button" class="item" role="menuitem" onmouseenter={() => (openSubmenu = null)} onclick={() => oncommand(toggleLink())}><LinkIcon size={15} /> Link <span class="shortcut">Mod+K</span></button>

  <div class="divider"></div>

  <div class="submenu-parent" role="none" onmouseenter={() => (openSubmenu = "block")}>
    <button type="button" class="item" role="menuitem" aria-haspopup="menu" aria-expanded={openSubmenu === "block"} onclick={() => (openSubmenu = openSubmenu === "block" ? null : "block")}>
      <SquareCode size={15} /> Block type <span class="chevron"><ChevronRight size={14} /></span>
    </button>
    {#if openSubmenu === "block"}
      <div class={"submenu" + (flip ? " flip" : "")} role="menu">
        <button type="button" class="item" role="menuitem" onclick={() => oncommand(toggleHeading(1))}><Heading1 size={15} /> Heading 1</button>
        <button type="button" class="item" role="menuitem" onclick={() => oncommand(toggleHeading(2))}><Heading2 size={15} /> Heading 2</button>
        <button type="button" class="item" role="menuitem" onclick={() => oncommand(toggleHeading(3))}><Heading3 size={15} /> Heading 3</button>
        <button type="button" class="item" role="menuitem" onclick={() => oncommand(toggleHeading(4))}><Heading4 size={15} /> Heading 4</button>
        <div class="divider"></div>
        <button type="button" class="item" role="menuitem" onclick={() => oncommand(toggleBlockquote())}><Quote size={15} /> Blockquote</button>
        <button type="button" class="item" role="menuitem" onclick={() => oncommand(toggleCodeBlock())}><SquareCode size={15} /> Code block</button>
      </div>
    {/if}
  </div>

  <div class="submenu-parent" role="none" onmouseenter={() => (openSubmenu = "lists")}>
    <button type="button" class="item" role="menuitem" aria-haspopup="menu" aria-expanded={openSubmenu === "lists"} onclick={() => (openSubmenu = openSubmenu === "lists" ? null : "lists")}>
      <List size={15} /> Lists <span class="chevron"><ChevronRight size={14} /></span>
    </button>
    {#if openSubmenu === "lists"}
      <div class={"submenu" + (flip ? " flip" : "")} role="menu">
        <button type="button" class="item" role="menuitem" onclick={() => oncommand(toggleList(schema.nodes.bullet_list))}><List size={15} /> Bullet list</button>
        <button type="button" class="item" role="menuitem" onclick={() => oncommand(toggleList(schema.nodes.ordered_list))}><ListOrdered size={15} /> Ordered list</button>
      </div>
    {/if}
  </div>

  {#if active.inTable}
    <div class="submenu-parent" role="none" onmouseenter={() => (openSubmenu = "table")}>
      <button type="button" class="item" role="menuitem" aria-haspopup="menu" aria-expanded={openSubmenu === "table"} onclick={() => (openSubmenu = openSubmenu === "table" ? null : "table")}>
        <Table size={15} /> Table <span class="chevron"><ChevronRight size={14} /></span>
      </button>
      {#if openSubmenu === "table"}
        <div class={"submenu" + (flip ? " flip" : "")} role="menu">
          <button type="button" class="item" role="menuitem" onclick={() => oncommand(addRowBefore)}>Add row above</button>
          <button type="button" class="item" role="menuitem" onclick={() => oncommand(addRowAfter)}>Add row below</button>
          <div class="divider"></div>
          <button type="button" class="item" role="menuitem" onclick={() => oncommand(addColumnBefore)}>Add column left</button>
          <button type="button" class="item" role="menuitem" onclick={() => oncommand(addColumnAfter)}>Add column right</button>
          <div class="divider"></div>
          <button type="button" class="item" role="menuitem" onclick={() => oncommand(deleteRow)}>Delete row</button>
          <button type="button" class="item" role="menuitem" onclick={() => oncommand(deleteColumn)}>Delete column</button>
          <div class="divider"></div>
          <button type="button" class="item danger" role="menuitem" onclick={() => oncommand(deleteTable)}><Trash2 size={15} /> Delete table</button>
        </div>
      {/if}
    </div>
  {/if}

  <div class="submenu-parent" role="none" onmouseenter={() => (openSubmenu = "insert")}>
    <button type="button" class="item" role="menuitem" aria-haspopup="menu" aria-expanded={openSubmenu === "insert"} onclick={() => (openSubmenu = openSubmenu === "insert" ? null : "insert")}>
      <Minus size={15} /> Insert <span class="chevron"><ChevronRight size={14} /></span>
    </button>
    {#if openSubmenu === "insert"}
      <div class={"submenu" + (flip ? " flip" : "")} role="menu">
        <button type="button" class="item" role="menuitem" onclick={() => oncommand(insertTable())}><Table size={15} /> Table</button>
        <button type="button" class="item" role="menuitem" onclick={() => oncommand(insertMathBlock())}><Sigma size={15} /> Math block</button>
        <button type="button" class="item" role="menuitem" onclick={() => oncommand(insertMathInline())}><Sigma size={15} /> Inline math</button>
        <button type="button" class="item" role="menuitem" onclick={() => oncommand(insertMermaid())}><Workflow size={15} /> Mermaid diagram</button>
        <button type="button" class="item" role="menuitem" onclick={() => oncommand(insertChart())}><ChartBar size={15} /> Chart</button>
        <button type="button" class="item" role="menuitem" onclick={() => oncommand(insertImage())}><ImageIcon size={15} /> Image</button>
        <button type="button" class="item" role="menuitem" onclick={() => oncommand(insertHorizontalRule())}><Minus size={15} /> Horizontal rule</button>
      </div>
    {/if}
  </div>
</div>

<style>
  .menu {
    position: fixed;
    z-index: 60;
    width: 210px;
    padding: 4px;
    background: var(--chinuu-surface);
    border: 1px solid var(--chinuu-border);
    border-radius: 8px;
    box-shadow: 0 8px 24px var(--chinuu-shadow);
  }

  .item {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    padding: 6px 8px;
    background: transparent;
    border: none;
    border-radius: 5px;
    color: var(--chinuu-icon);
    cursor: pointer;
    font-size: 0.85rem;
    text-align: left;
    white-space: nowrap;
  }

  .item:hover {
    background: var(--chinuu-hover);
    color: var(--chinuu-icon-strong);
  }

  .shortcut {
    margin-left: auto;
    color: var(--chinuu-shortcut);
    font-size: 0.7rem;
  }

  .chevron {
    margin-left: auto;
  }

  .item.danger {
    color: var(--chinuu-chart-6);
  }

  .item.danger:hover {
    color: var(--chinuu-chart-6);
  }

  .divider {
    height: 1px;
    margin: 4px 6px;
    background: var(--chinuu-border);
  }

  .submenu-parent {
    position: relative;
  }

  .submenu {
    position: absolute;
    top: -5px;
    left: calc(100% + 4px);
    z-index: 61;
    width: 200px;
    padding: 4px;
    background: var(--chinuu-surface);
    border: 1px solid var(--chinuu-border);
    border-radius: 8px;
    box-shadow: 0 8px 24px var(--chinuu-shadow);
  }

  .submenu.flip {
    left: auto;
    right: calc(100% + 4px);
  }
</style>
