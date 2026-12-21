<script lang="ts">
  import desktopPackage from "../../package.json";
  import type { RecentFolder } from "./recentFolders";

  interface StartItem {
    id: string;
    label: string;
    hint: string;
    path?: string;
    run: () => void | Promise<void>;
  }

  const {
    onOpenFolder,
    onSettings,
    onQuit,
    recentFolders,
    onOpenRecent,
  }: {
    onOpenFolder: () => void | Promise<void>;
    onSettings: () => void | Promise<void>;
    onQuit: () => void | Promise<void>;
    recentFolders: readonly RecentFolder[];
    onOpenRecent: (path: string) => void | Promise<void>;
  } = $props();

  const actions = $derived<readonly StartItem[]>([
    {
      id: "open-folder",
      label: "Open a folder",
      hint: "Ctrl+O",
      run: onOpenFolder,
    },
    {
      id: "settings",
      label: "Settings",
      hint: "Ctrl+,",
      run: onSettings,
    },
    {
      id: "quit",
      label: "Quit",
      hint: "",
      run: onQuit,
    },
  ]);

  const recentItems = $derived<readonly StartItem[]>(
    recentFolders.map((folder) => ({
      id: `recent:${folder.path}`,
      label: folder.name,
      hint: "",
      path: folder.path,
      run: () => onOpenRecent(folder.path),
    })),
  );

  const itemCount = $derived(actions.length + recentItems.length);
  let selectedIndex = $state(0);

  $effect(() => {
    const maxIndex = Math.max(0, itemCount - 1);
    if (selectedIndex > maxIndex) selectedIndex = maxIndex;
  });

  export function selectNext() {
    selectedIndex = (selectedIndex + 1) % itemCount;
  }

  export function selectPrevious() {
    selectedIndex = (selectedIndex - 1 + itemCount) % itemCount;
  }

  export function enterSelection() {
    const action = actions[selectedIndex];
    if (action) {
      void action.run();
      return;
    }
    const recent = recentItems[selectedIndex - actions.length];
    if (recent) void recent.run();
  }

  function activate(index: number, item: StartItem) {
    selectedIndex = index;
    void item.run();
  }
</script>

<section class="start-screen" aria-label="chinuu start">
  <div class="start-column">
    <header class="start-header">
      <h1 class="start-wordmark">chinuu</h1>
      <p class="start-tagline">local-first markdown, vim inside</p>
    </header>

    <div
      class="start-content"
      role="listbox"
      aria-label="Start actions and recent folders"
    >
      <section class="start-panel" role="group" aria-label="Actions">
        <h2 class="start-panel-title">Start</h2>
        <div class="start-actions">
          {#each actions as action, index (action.id)}
            <button
              type="button"
              role="option"
              tabindex="-1"
              class="start-action"
              class:selected={index === selectedIndex}
              aria-selected={index === selectedIndex}
              onpointerenter={() => (selectedIndex = index)}
              onclick={() => activate(index, action)}
            >
              <span class="start-action-main">
                <span class="start-action-label">{action.label}</span>
              </span>
              {#if action.hint}
                <span class="start-action-hint">{action.hint}</span>
              {/if}
            </button>
          {/each}
        </div>
      </section>

      <section class="start-panel" role="group" aria-label="Recent folders">
        <h2 class="start-panel-title">Recent folders</h2>
        {#if recentItems.length > 0}
          <div class="start-actions">
            {#each recentItems as item, index (item.id)}
              {@const itemIndex = actions.length + index}
              <button
                type="button"
                role="option"
                tabindex="-1"
                class="start-action start-recent-action"
                class:selected={itemIndex === selectedIndex}
                aria-selected={itemIndex === selectedIndex}
                title={item.path}
                onpointerenter={() => (selectedIndex = itemIndex)}
                onclick={() => activate(itemIndex, item)}
              >
                <span class="start-action-main">
                  <span class="start-action-label">{item.label}</span>
                  <span class="start-action-sub">{item.path}</span>
                </span>
              </button>
            {/each}
          </div>
        {:else}
          <p class="start-empty">Folders you open will appear here.</p>
        {/if}
      </section>
    </div>

    <footer class="start-footer">v{desktopPackage.version}</footer>
  </div>
</section>
