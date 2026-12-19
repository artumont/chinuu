<script lang="ts">
  import { tick } from "svelte";
  import { uiIcon } from "../icons/ui";
  import { contextMenu, type ContextMenuItem } from "./contextMenu.svelte.ts";

  let menuElement = $state<HTMLDivElement | null>(null);
  let positionX = $state(0);
  let positionY = $state(0);
  let selectedIndex = $state(-1);

  function clampPosition() {
    if (!menuElement) return;
    const margin = 8;
    const rect = menuElement.getBoundingClientRect();
    positionX = Math.max(
      margin,
      Math.min(contextMenu.x, window.innerWidth - rect.width - margin),
    );
    positionY = Math.max(
      margin,
      Math.min(contextMenu.y, window.innerHeight - rect.height - margin),
    );
  }

  function focusIndex(index: number) {
    selectedIndex = index;
    const button = menuElement?.querySelector<HTMLButtonElement>(
      `[data-menu-index="${index}"]`,
    );
    if (button && !button.disabled) button.focus({ preventScroll: true });
  }

  function moveSelection(delta: number) {
    const enabled = contextMenu.items
      .map((item, index) => ({ item, index }))
      .filter(({ item }) => !item.disabled && !item.separator)
      .map(({ index }) => index);
    if (enabled.length === 0) return;
    const current = enabled.indexOf(selectedIndex);
    const next =
      current === -1
        ? delta > 0
          ? 0
          : enabled.length - 1
        : (current + delta + enabled.length) % enabled.length;
    const target = enabled[next];
    if (target !== undefined) focusIndex(target);
  }

  function activateItem(item: ContextMenuItem) {
    if (item.disabled || item.separator || !item.run) return;
    contextMenu.close();
    void Promise.resolve()
      .then(() => item.run?.())
      .catch((error: unknown) => {
        console.error("Context menu action failed:", error);
      });
  }

  function handleKeydown(event: KeyboardEvent) {
    if (!contextMenu.open) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      contextMenu.close();
      return;
    }
    if (event.key === "ArrowDown" || event.key === "j") {
      event.preventDefault();
      event.stopPropagation();
      moveSelection(1);
      return;
    }
    if (event.key === "ArrowUp" || event.key === "k") {
      event.preventDefault();
      event.stopPropagation();
      moveSelection(-1);
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      const item = contextMenu.items[selectedIndex];
      if (item) activateItem(item);
      return;
    }
    if (
      event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      event.key.toLowerCase() === "w"
    ) {
      event.preventDefault();
    }
  }

  $effect(() => {
    if (!contextMenu.open) return;
    const x = contextMenu.x;
    const y = contextMenu.y;
    positionX = x;
    positionY = y;
    selectedIndex = -1;
    void tick().then(() => {
      if (!contextMenu.open) return;
      clampPosition();
      menuElement?.focus({ preventScroll: true });
    });
  });

  $effect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (contextMenu.open) {
        const target = event.target;
        if (target instanceof Node && menuElement?.contains(target)) return;
        if (contextMenu.ownsAnchor(target)) return;
        contextMenu.close();
      }
    };
    const onScroll = (event: Event) => {
      if (!contextMenu.open) return;
      const target = event.target;
      if (target instanceof Node && menuElement?.contains(target)) return;
      contextMenu.close();
    };
    const onResize = () => {
      if (contextMenu.open) contextMenu.close();
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
  });
</script>

<svelte:window onkeydown={handleKeydown} />

{#if contextMenu.open}
  <div
    class="context-menu"
    role="menu"
    aria-label="Context menu"
    tabindex="-1"
    bind:this={menuElement}
    style={`left: ${positionX}px; top: ${positionY}px;`}
    oncontextmenu={(event) => event.preventDefault()}
  >
    {#each contextMenu.items as item, index (item.id)}
      {@const Icon = item.icon ? uiIcon(item.icon) : null}
      {#if item.separator}
        <div class="context-menu-separator" role="separator"></div>
      {:else}
        <button
          type="button"
          role="menuitem"
          class="context-menu-item"
          class:danger={item.danger}
          data-menu-index={index}
          disabled={item.disabled}
          onfocus={() => {
            if (!item.disabled) selectedIndex = index;
          }}
          onpointerenter={() => {
            if (!item.disabled) selectedIndex = index;
          }}
          onclick={() => activateItem(item)}
        >
          {#if Icon}
            <span class="context-menu-icon" aria-hidden="true">
              {@render Icon()}
            </span>
          {/if}
          <span class="context-menu-label">{item.label}</span>
          {#if item.hint}
            <span class="context-menu-hint">{item.hint}</span>
          {/if}
        </button>
      {/if}
    {/each}
  </div>
{/if}
