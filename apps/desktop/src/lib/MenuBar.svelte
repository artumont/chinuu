<script module lang="ts">
  import type { ContextMenuItem } from "./contextMenu.svelte.ts";

  export interface MenuBarMenu {
    readonly id: string;
    readonly label: string;
    readonly items: readonly ContextMenuItem[];
  }
</script>

<script lang="ts">
  import { contextMenu } from "./contextMenu.svelte.ts";

  const {
    menus,
    appName,
    folderName,
    folderPath,
    noteName,
    dirty,
    settingsActive,
  }: {
    menus: readonly MenuBarMenu[];
    appName: string;
    folderName: string | null;
    folderPath: string | null;
    noteName: string | null;
    dirty: boolean;
    settingsActive: boolean;
  } = $props();

  let activeMenuId = $state<string | null>(null);

  $effect(() => {
    if (!contextMenu.open) activeMenuId = null;
  });

  function openMenu(menu: MenuBarMenu, trigger: HTMLElement) {
    trigger.focus({ preventScroll: true });
    if (contextMenu.showAnchored(trigger, menu.items)) {
      activeMenuId = menu.id;
    }
  }

  function handleMenuClick(event: MouseEvent, menu: MenuBarMenu) {
    const trigger = event.currentTarget;
    if (!(trigger instanceof HTMLElement)) return;
    if (contextMenu.open && activeMenuId === menu.id) {
      contextMenu.close();
      return;
    }
    openMenu(menu, trigger);
  }

  function handleMenuPointerEnter(event: PointerEvent, menu: MenuBarMenu) {
    if (
      !contextMenu.open ||
      activeMenuId === null ||
      activeMenuId === menu.id
    ) {
      return;
    }
    const trigger = event.currentTarget;
    if (trigger instanceof HTMLElement) openMenu(menu, trigger);
  }
</script>

<header class="menubar">
  <div class="menubar-left">
    <span class="menubar-app-name">{appName}</span>
    <div class="menubar-menus" role="menubar" aria-label="Application menu">
      {#each menus as menu (menu.id)}
        {@const menuOpen = contextMenu.open && activeMenuId === menu.id}
        <button
          type="button"
          class="menubar-menu-button"
          class:open={menuOpen}
          role="menuitem"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          aria-label={menu.label}
          onclick={(event) => handleMenuClick(event, menu)}
          onpointerenter={(event) => handleMenuPointerEnter(event, menu)}
        >
          {menu.label}
        </button>
      {/each}
    </div>
  </div>
  <div class="menubar-title">
    {#if noteName}
      <span class="menubar-note-name">{noteName}</span>
      {#if dirty}
        <span class="dirty-dot" title="Unsaved changes">●</span>
      {/if}
      {#if folderName}
        <span class="menubar-title-sep" aria-hidden="true">—</span>
        <span class="menubar-folder-name" title={folderPath ?? folderName}>
          {folderName}
        </span>
      {/if}
    {:else if settingsActive}
      <span class="menubar-note-name">Settings</span>
      {#if folderName}
        <span class="menubar-title-sep" aria-hidden="true">—</span>
        <span class="menubar-folder-name" title={folderPath ?? folderName}>
          {folderName}
        </span>
      {/if}
    {:else if folderName}
      <span class="menubar-folder-name" title={folderPath ?? folderName}>
        {folderName}
      </span>
    {/if}
  </div>
</header>
