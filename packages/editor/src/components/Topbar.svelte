<script lang="ts">
  import type { Command } from "prosemirror-state";
  import { toggleMark } from "prosemirror-commands";
  import { redo, undo } from "prosemirror-history";
  import {
    Bold,
    ChevronDown,
    Code,
    Italic,
    Link as LinkIcon,
    List,
    ListOrdered,
    Redo2,
    Undo2,
  } from "lucide-svelte";
  import {
    setParagraph,
    toggleBlockquote,
    toggleCodeBlock,
    toggleHeading,
    toggleLink,
    toggleList,
  } from "../commands";
  import { schema } from "../markdown";

  let { active, oncommand }: { active: Record<string, boolean>; oncommand: (command: Command) => void } = $props();

  let openMenu = $state(false);

  let blockLabel = $derived(
    active.h1
      ? "# Heading 1"
      : active.h2
        ? "## Heading 2"
        : active.h3
          ? "### Heading 3"
          : active.h4
            ? "#### Heading 4"
            : active.codeBlock
              ? "</> Code block"
              : active.blockquote
                ? "❯ Quote"
                : "¶ Normal text",
  );

  function toggleMarkCommand(name: "strong" | "em" | "code"): Command {
    return toggleMark(schema.marks[name]);
  }

  function choose(command: Command) {
    openMenu = false;
    oncommand(command);
  }

  function handleWindowPointerDown(event: PointerEvent) {
    if (!openMenu) return;
    const target = event.target as Element | null;
    if (!target?.closest?.(".style-menu")) openMenu = false;
  }

  function handleWindowKeydown(event: KeyboardEvent) {
    if (event.key === "Escape") openMenu = false;
  }
</script>

<svelte:window onpointerdown={handleWindowPointerDown} onkeydown={handleWindowKeydown} />

<div class="topbar" role="toolbar" tabindex="-1" aria-label="Formatting" data-editor-ui onmousedown={(event) => event.preventDefault()}>
  <div class="topbar-inner">
    <div class="group">
      <button type="button" onclick={() => oncommand(undo)} title="Undo (Mod+Z)"><Undo2 size={16} /></button>
      <button type="button" onclick={() => oncommand(redo)} title="Redo (Mod+Shift+Z)"><Redo2 size={16} /></button>
    </div>

    <span class="separator"></span>

    <div class="style-menu">
      <button type="button" class="style-trigger" aria-haspopup="menu" aria-expanded={openMenu} onclick={() => (openMenu = !openMenu)}>
        <span>{blockLabel}</span>
        <ChevronDown size={14} />
      </button>
      {#if openMenu}
        <div class="style-dropdown" role="menu">
          <button type="button" class={"style-item" + (!active.h1 && !active.h2 && !active.h3 && !active.h4 && !active.codeBlock && !active.blockquote ? " current" : "")} role="menuitem" onclick={() => choose(setParagraph())}>
            <span class="md-symbol">¶</span> Normal text
          </button>
          <button type="button" class={"style-item" + (active.h1 ? " current" : "")} role="menuitem" onclick={() => choose(toggleHeading(1))}>
            <span class="md-symbol">#</span> Heading 1 <span class="shortcut">Ctrl+Shift+1</span>
          </button>
          <button type="button" class={"style-item" + (active.h2 ? " current" : "")} role="menuitem" onclick={() => choose(toggleHeading(2))}>
            <span class="md-symbol">##</span> Heading 2 <span class="shortcut">Ctrl+Shift+2</span>
          </button>
          <button type="button" class={"style-item" + (active.h3 ? " current" : "")} role="menuitem" onclick={() => choose(toggleHeading(3))}>
            <span class="md-symbol">###</span> Heading 3 <span class="shortcut">Ctrl+Shift+3</span>
          </button>
          <button type="button" class={"style-item" + (active.h4 ? " current" : "")} role="menuitem" onclick={() => choose(toggleHeading(4))}>
            <span class="md-symbol">####</span> Heading 4 <span class="shortcut">Ctrl+Shift+4</span>
          </button>
          <div class="menu-divider"></div>
          <button type="button" class={"style-item" + (active.blockquote ? " current" : "")} role="menuitem" onclick={() => choose(toggleBlockquote())}>
            <span class="md-symbol">❯</span> Quote
          </button>
          <button type="button" class={"style-item" + (active.codeBlock ? " current" : "")} role="menuitem" onclick={() => choose(toggleCodeBlock())}>
            <span class="md-symbol">&lt;/&gt;</span> Code block
          </button>
        </div>
      {/if}
    </div>

    <span class="separator"></span>

    <div class="group">
      <button type="button" class={active.bold ? "active" : ""} onclick={() => oncommand(toggleMarkCommand("strong"))} title="Bold (Mod+B)"><Bold size={16} /></button>
      <button type="button" class={active.italic ? "active" : ""} onclick={() => oncommand(toggleMarkCommand("em"))} title="Italic (Mod+I)"><Italic size={16} /></button>
      <button type="button" class={active.code ? "active" : ""} onclick={() => oncommand(toggleMarkCommand("code"))} title="Inline code (Mod+`)"><Code size={16} /></button>
      <button type="button" class={active.link ? "active" : ""} onclick={() => oncommand(toggleLink())} title="Link (Mod+K)"><LinkIcon size={16} /></button>
    </div>

    <span class="separator"></span>

    <div class="group">
      <button type="button" class={active.bulletList ? "active" : ""} onclick={() => oncommand(toggleList(schema.nodes.bullet_list))} title="Bullet list"><List size={16} /></button>
      <button type="button" class={active.orderedList ? "active" : ""} onclick={() => oncommand(toggleList(schema.nodes.ordered_list))} title="Ordered list"><ListOrdered size={16} /></button>
    </div>
  </div>
</div>

<style>
  .topbar {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    z-index: 40;
    padding: 6px 0;
    background: var(--chinuu-topbar-bg);
    border-bottom: 1px solid var(--chinuu-border-subtle);
    backdrop-filter: blur(8px);
  }

  .topbar-inner {
    display: flex;
    align-items: center;
    gap: 4px;
    max-width: 760px;
    margin: 0 auto;
    padding: 0 2rem;
  }

  .group {
    display: flex;
    align-items: center;
    gap: 2px;
  }

  .topbar button {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    padding: 0;
    background: transparent;
    border: none;
    border-radius: 5px;
    color: var(--chinuu-icon);
    cursor: pointer;
  }

  .topbar button:hover {
    background: var(--chinuu-hover);
    color: var(--chinuu-icon-strong);
  }

  .topbar button.active {
    background: var(--chinuu-active-bg);
    color: var(--chinuu-active-text);
  }

  .separator {
    width: 1px;
    height: 20px;
    margin: 0 4px;
    background: var(--chinuu-border);
  }

  .style-menu {
    position: relative;
  }

  .topbar .style-trigger {
    width: auto;
    min-width: 150px;
    height: 30px;
    justify-content: space-between;
    gap: 8px;
    padding: 0 10px;
    color: var(--chinuu-text);
    font-size: 0.82rem;
  }

  .style-dropdown {
    position: absolute;
    top: calc(100% + 8px);
    left: 0;
    z-index: 60;
    width: 250px;
    padding: 4px;
    background: var(--chinuu-surface);
    border: 1px solid var(--chinuu-border);
    border-radius: 8px;
    box-shadow: 0 8px 24px var(--chinuu-shadow);
  }

  .topbar .style-item {
    width: 100%;
    height: auto;
    justify-content: flex-start;
    gap: 8px;
    padding: 7px 8px;
    border-radius: 5px;
    color: var(--chinuu-icon);
    font-size: 0.85rem;
    text-align: left;
  }

  .topbar .style-item.current {
    background: var(--chinuu-active-bg);
    color: var(--chinuu-active-text);
  }

  .md-symbol {
    display: inline-flex;
    justify-content: center;
    width: 28px;
    color: var(--chinuu-text-muted);
    font-family: "JetBrains Mono", ui-monospace, monospace;
    font-size: 0.78rem;
  }

  .style-item.current .md-symbol {
    color: var(--chinuu-active-text);
  }

  .shortcut {
    margin-left: auto;
    color: var(--chinuu-shortcut);
    font-size: 0.7rem;
  }

  .menu-divider {
    height: 1px;
    margin: 4px 6px;
    background: var(--chinuu-border);
  }
</style>
