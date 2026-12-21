<script lang="ts">
  import desktopPackage from "../../package.json";
  import {
    iconFolder,
    iconFolderOpen,
    iconProperties,
    iconQuit,
  } from "../icons/ui";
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

  const MARKDOWN_FACTS = [
    "Markdown was created by John Gruber in 2004.",
    "The name Markdown is a play on markup.",
    "The original Markdown implementation was a Perl script called Markdown.pl.",
    "Markdown was designed to be readable as plain text and convertible to HTML.",
    "Aaron Swartz gave early feedback on Markdown's syntax.",
    "Original Markdown only had indented code blocks; fenced blocks came later.",
    "MultiMarkdown arrived in 2005 with tables, footnotes, and metadata.",
    "Pandoc was released in 2006 and made Markdown easy to convert to other formats.",
    "GitHub Flavored Markdown added tables, task lists, and other extensions.",
    "CommonMark arrived in 2014 as an attempt to standardize Markdown.",
    "Daring Fireball is where Gruber announced and documented Markdown.",
    "Markdown's syntax drew from plain-text email and Usenet conventions.",
  ] as const;
  const motd =
    MARKDOWN_FACTS[Math.floor(Date.now() / 86_400_000) % MARKDOWN_FACTS.length];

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
  <div class="start-shell">
    <header class="start-header">
      <span class="start-logo" aria-hidden="true"></span>
      <h1 class="start-wordmark">chinuu</h1>
      <p class="start-motd">{motd}</p>
    </header>

    <div
      class="start-lists"
      role="listbox"
      aria-label="Start actions and recent folders"
    >
      <section class="start-card" role="group" aria-label="Actions">
        <h2 class="start-section-title">Actions</h2>
        <div class="start-list">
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
              <span class="start-action-icon" aria-hidden="true">
                {#if action.id === "open-folder"}
                  {@render iconFolderOpen()}
                {:else if action.id === "settings"}
                  {@render iconProperties()}
                {:else}
                  {@render iconQuit()}
                {/if}
              </span>
              <span class="start-action-label">{action.label}</span>
              {#if action.hint}
                <span class="start-action-hint">{action.hint}</span>
              {/if}
            </button>
          {/each}
        </div>
      </section>

      <section class="start-card" role="group" aria-label="Folders">
        <h2 class="start-section-title">Folders</h2>
        {#if recentItems.length > 0}
          <div class="start-list">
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
                <span class="start-action-icon" aria-hidden="true">
                  {@render iconFolder()}
                </span>
                <span class="start-action-main">
                  <span class="start-action-label">{item.label}</span>
                  <span class="start-action-sub">{item.path}</span>
                </span>
              </button>
            {/each}
          </div>
        {:else}
          <div class="start-empty">
            <span class="start-empty-title">No recent folders yet</span>
            <span class="start-empty-copy">
              Open a folder to see it here next time.
            </span>
          </div>
        {/if}
      </section>
    </div>

    <footer class="start-footer">v{desktopPackage.version}</footer>
  </div>
</section>
