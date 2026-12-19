<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import {
    fuzzyScore,
    getCommands,
    onCommandRegistered,
    type ChinuuCommand,
  } from "@chinuu/api";

  const { onClose }: { onClose: () => void } = $props();

  interface PaletteEntry {
    command: ChinuuCommand;
    score: number;
  }

  let input = $state<HTMLInputElement | null>(null);
  let value = $state(":");
  let selectedIndex = $state(0);
  let commands = $state<ChinuuCommand[]>(getCommands());

  const stopWatching = onCommandRegistered(() => {
    commands = getCommands();
  });
  onDestroy(stopWatching);

  const query = $derived.by(() => {
    const raw = value.startsWith(":") ? value.slice(1) : value;
    return raw.trim();
  });

  const matches = $derived.by((): PaletteEntry[] => {
    if (query.length === 0) {
      return commands.map((command) => ({ command, score: 0 }));
    }

    const scored: PaletteEntry[] = [];
    for (const command of commands) {
      let best = 0;
      const targets = [command.name, ...(command.aliases ?? [])];
      for (const target of targets) {
        const score = fuzzyScore(query, target);
        if (score > best) best = score;
      }
      if (best > 0) scored.push({ command, score: best });
    }
    scored.sort(
      (a, b) =>
        b.score - a.score || a.command.name.localeCompare(b.command.name),
    );
    return scored;
  });

  const activeIndex = $derived(
    matches.length === 0 ? -1 : Math.min(selectedIndex, matches.length - 1),
  );

  onMount(() => {
    input?.focus();
    input?.setSelectionRange(1, 1);
    window.addEventListener("keydown", handleKeydown, { capture: true });
    return () => {
      window.removeEventListener("keydown", handleKeydown, { capture: true });
    };
  });

  function handleInput(event: Event) {
    const target = event.currentTarget;
    if (!(target instanceof HTMLInputElement)) return;
    value = target.value;
    selectedIndex = 0;
  }

  function moveSelection(delta: number) {
    if (matches.length === 0) return;
    const current = activeIndex < 0 ? 0 : activeIndex;
    selectedIndex = (current + delta + matches.length) % matches.length;
  }

  function runCommand(command: ChinuuCommand) {
    onClose();
    void Promise.resolve()
      .then(() => command.run())
      .catch((error: unknown) => {
        console.error("Command failed:", error);
      });
  }

  function runActive() {
    if (activeIndex < 0) return;
    const entry = matches[activeIndex];
    if (entry) runCommand(entry.command);
  }

  function handleKeydown(event: KeyboardEvent) {
    if (event.key === "Tab") {
      event.preventDefault();
      event.stopPropagation();
      input?.focus();
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      runActive();
      return;
    }

    if (event.ctrlKey || event.metaKey || event.altKey) {
      if (event.ctrlKey && !event.metaKey && !event.altKey) {
        const key = event.key.toLowerCase();
        if (key === "w") {
          event.preventDefault();
          event.stopPropagation();
          return;
        }
        if (key === "n") {
          event.preventDefault();
          event.stopPropagation();
          moveSelection(1);
          return;
        }
        if (key === "p") {
          event.preventDefault();
          event.stopPropagation();
          moveSelection(-1);
          return;
        }
      }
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
    }
  }

  function selectIndex(index: number) {
    selectedIndex = index;
  }

  function handlePaletteMouseDown(event: MouseEvent) {
    const target = event.target;
    if (
      target instanceof HTMLElement &&
      target.closest("input, button") !== null
    ) {
      return;
    }
    event.preventDefault();
    input?.focus();
  }
</script>

<div class="command-palette-backdrop">
  <div
    class="command-palette"
    role="dialog"
    aria-modal="true"
    aria-label="Command palette"
    tabindex="-1"
    onmousedown={handlePaletteMouseDown}
  >
    <input
      bind:this={input}
      class="command-palette-input"
      type="text"
      {value}
      spellcheck="false"
      autocomplete="off"
      role="combobox"
      aria-label="Command"
      aria-controls="command-palette-list"
      aria-expanded="true"
      aria-autocomplete="list"
      aria-activedescendant={activeIndex >= 0
        ? `command-palette-item-${activeIndex}`
        : undefined}
      oninput={handleInput}
    />

    {#if matches.length === 0}
      <p class="command-palette-empty" role="status">No matching commands</p>
    {:else}
      <div
        id="command-palette-list"
        class="command-palette-list"
        role="listbox"
        aria-label="Commands"
      >
        {#each matches as entry, index (entry.command.id)}
          <button
            type="button"
            id={`command-palette-item-${index}`}
            class="command-palette-item"
            class:selected={index === activeIndex}
            role="option"
            aria-selected={index === activeIndex}
            onmousedown={(event) => event.preventDefault()}
            onpointerenter={() => selectIndex(index)}
            onclick={() => runCommand(entry.command)}
          >
            <span class="command-palette-name">{entry.command.name}</span>
            {#if entry.command.aliases && entry.command.aliases.length > 0}
              <span class="command-palette-aliases">
                {entry.command.aliases.map((alias) => `:${alias}`).join(" ")}
              </span>
            {/if}
            {#if entry.command.description}
              <span class="command-palette-description">
                {entry.command.description}
              </span>
            {/if}
          </button>
        {/each}
      </div>
    {/if}
  </div>
</div>
