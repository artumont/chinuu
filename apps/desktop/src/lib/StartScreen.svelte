<script lang="ts">
  import desktopPackage from "../../package.json";

  interface StartAction {
    id: string;
    label: string;
    hint: string;
    run: () => void | Promise<void>;
  }

  const {
    onOpenFolder,
    onSettings,
    onQuit,
  }: {
    onOpenFolder: () => void | Promise<void>;
    onSettings: () => void | Promise<void>;
    onQuit: () => void | Promise<void>;
  } = $props();

  const actions = $derived<readonly StartAction[]>([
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

  let selectedIndex = $state(0);

  export function selectNext() {
    selectedIndex = (selectedIndex + 1) % actions.length;
  }

  export function selectPrevious() {
    selectedIndex = (selectedIndex - 1 + actions.length) % actions.length;
  }

  export function enterSelection() {
    const action = actions[selectedIndex];
    if (!action) return;
    void action.run();
  }

  function activate(index: number, action: StartAction) {
    selectedIndex = index;
    void action.run();
  }
</script>

<section class="start-screen" aria-label="chinuu start">
  <div class="start-column">
    <header class="start-header">
      <h1 class="start-wordmark">chinuu</h1>
      <p class="start-tagline">local-first markdown, vim inside</p>
    </header>

    <div class="start-actions" role="listbox" aria-label="Start actions">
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
          <span class="start-action-label">{action.label}</span>
          {#if action.hint}
            <span class="start-action-hint">{action.hint}</span>
          {/if}
        </button>
      {/each}
    </div>

    <footer class="start-footer">v{desktopPackage.version}</footer>
  </div>
</section>
