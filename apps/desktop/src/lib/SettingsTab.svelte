<script lang="ts">
  import { onMount, tick } from "svelte";
  import { builtinThemes } from "@chinuu/editor";
  import {
    config,
    setConfigValue,
    THEME_ORDER,
    userConfig,
    workspaceState,
    type ConfigLeafPath,
    type ConfigScope,
    type ThemeSetting,
  } from "./config.svelte.ts";
  import {
    layout,
    MIN_SIDE_ZONE_WIDTH,
    type SideZoneId,
  } from "./layout.svelte.ts";

  type SettingsSection =
    "appearance" | "editor" | "files" | "layout" | "plugins";

  const SECTIONS: readonly { id: SettingsSection; label: string }[] = [
    { id: "appearance", label: "Appearance" },
    { id: "editor", label: "Editor" },
    { id: "files", label: "Files" },
    { id: "layout", label: "Layout" },
    { id: "plugins", label: "Plugins" },
  ];

  const SIDE_ZONES = ["left", "right"] as const;
  const VIEW_MODES = [
    { value: "live", label: "Live editing" },
    { value: "reading", label: "Reading view" },
  ] as const;

  let scope = $state<ConfigScope>("user");
  let section = $state<SettingsSection>("appearance");
  let root = $state<HTMLDivElement | null>(null);

  const workspaceAvailable = $derived(workspaceState.root !== null);
  const displayed = $derived(scope === "user" ? userConfig : config);
  const pluginsPreview = $derived(JSON.stringify(displayed.plugins, null, 2));
  const layoutScopeNote = $derived(
    workspaceState.root !== null
      ? `Layout changes save to the workspace config (${workspaceState.root}/.chinuu-workspace).`
      : "Layout changes save to user settings.",
  );
  const activePanelsSummary = $derived(
    layout.zones
      .filter((zone) => zone.id !== "main")
      .map((zone) => `${zone.id}: ${zone.activePanelId ?? "none"}`)
      .join(" · "),
  );

  $effect(() => {
    if (!workspaceAvailable && scope === "workspace") scope = "user";
  });

  onMount(() => {
    void tick().then(() => {
      root
        ?.querySelector<HTMLButtonElement>(
          ".settings-nav-item[aria-selected='true']",
        )
        ?.focus();
    });
  });

  export function showAppearance() {
    section = "appearance";
    void tick().then(() => {
      root
        ?.querySelector<HTMLButtonElement>(
          ".settings-nav-item[data-section='appearance']",
        )
        ?.focus();
    });
  }

  function isSettingsSection(
    value: string | undefined,
  ): value is SettingsSection {
    return SECTIONS.some((item) => item.id === value);
  }

  function setBoolean(path: ConfigLeafPath, event: Event) {
    const target = event.currentTarget;
    if (!(target instanceof HTMLInputElement)) return;
    setConfigValue(scope, path, target.checked);
  }

  function setViewMode(event: Event) {
    const target = event.currentTarget;
    if (!(target instanceof HTMLSelectElement)) return;
    if (target.value !== "live" && target.value !== "reading") return;
    setConfigValue(scope, "editor.defaultViewMode", target.value);
  }

  function selectTheme(theme: ThemeSetting) {
    setConfigValue(scope, "appearance.theme", theme);
  }

  function handleNavKeydown(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key;
    const isNext = key === "ArrowDown" || key === "j";
    const isPrevious = key === "ArrowUp" || key === "k";
    const isHome = key === "Home";
    const isEnd = key === "End";
    if (!isNext && !isPrevious && !isHome && !isEnd) return;

    const current = event.currentTarget;
    if (!(current instanceof HTMLElement)) return;
    const nav = current.closest(".settings-nav");
    if (!nav) return;
    const buttons = Array.from(
      nav.querySelectorAll<HTMLButtonElement>(".settings-nav-item"),
    );
    const currentIndex = buttons.indexOf(current as HTMLButtonElement);
    if (currentIndex < 0) return;

    let nextIndex: number;
    if (isHome) nextIndex = 0;
    else if (isEnd) nextIndex = buttons.length - 1;
    else {
      const delta = isNext ? 1 : -1;
      nextIndex = (currentIndex + delta + buttons.length) % buttons.length;
    }
    const nextButton = buttons[nextIndex];
    const nextSection = nextButton?.dataset.section;
    if (!nextButton || !isSettingsSection(nextSection)) return;
    event.preventDefault();
    event.stopPropagation();
    section = nextSection;
    nextButton.focus();
  }

  function handleWidthChange(zone: SideZoneId, event: Event) {
    const target = event.currentTarget;
    if (!(target instanceof HTMLInputElement)) return;
    const value = Number(target.value);
    if (Number.isFinite(value)) layout.setZoneWidth(zone, value);
    target.value = String(layout.getZoneWidth(zone));
  }

  function handlePanelVisible(panelId: string, event: Event) {
    const target = event.currentTarget;
    if (!(target instanceof HTMLInputElement)) return;
    layout.setPanelVisible(panelId, target.checked);
  }

  function handlePanelZone(panelId: string, event: Event) {
    const target = event.currentTarget;
    if (!(target instanceof HTMLSelectElement)) return;
    if (target.value !== "left" && target.value !== "right") return;
    layout.setPanelZone(panelId, target.value);
  }

  function panelOrder(panelId: string): { index: number; count: number } {
    const zone = layout.zones.find((item) => item.panels.includes(panelId));
    if (!zone) return { index: -1, count: 0 };
    return {
      index: zone.panels.indexOf(panelId),
      count: zone.panels.length,
    };
  }

  function zoneForPanel(panelId: string): SideZoneId {
    const zone = layout.zoneForPanel(panelId);
    if (zone && (zone.id === "left" || zone.id === "right")) return zone.id;
    const hiddenZone = layout.hiddenPanels[panelId];
    return hiddenZone === "right" ? "right" : "left";
  }
</script>

<div class="settings-tab-root" bind:this={root}>
  <div class="settings-scope-bar">
    <div
      class="settings-scope-control"
      role="tablist"
      aria-label="Settings scope"
    >
      <button
        type="button"
        role="tab"
        class="settings-scope-btn"
        class:active={scope === "user"}
        aria-selected={scope === "user"}
        title="Edit user settings (apply across workspaces)"
        onclick={() => (scope = "user")}
      >
        User
      </button>
      <button
        type="button"
        role="tab"
        class="settings-scope-btn"
        class:active={scope === "workspace"}
        aria-selected={scope === "workspace"}
        disabled={!workspaceAvailable}
        title={workspaceAvailable
          ? "Edit workspace settings (.chinuu-workspace overrides user settings)"
          : "Open a folder to edit workspace settings"}
        onclick={() => (scope = "workspace")}
      >
        Workspace
      </button>
    </div>
    <p class="settings-scope-hint">
      {#if workspaceAvailable}
        User settings apply everywhere; workspace settings override them for
        this folder in .chinuu-workspace.
      {:else}
        Open a folder to edit workspace settings. Workspace values are stored in
        .chinuu-workspace at the folder root.
      {/if}
    </p>
  </div>

  <div class="settings-layout">
    <div
      class="settings-nav"
      role="tablist"
      aria-label="Settings sections"
      aria-orientation="vertical"
    >
      {#each SECTIONS as item (item.id)}
        <button
          type="button"
          role="tab"
          class="settings-nav-item"
          class:active={section === item.id}
          aria-selected={section === item.id}
          tabindex={section === item.id ? 0 : -1}
          data-section={item.id}
          title={`Open ${item.label} settings`}
          onclick={() => (section = item.id)}
          onkeydown={handleNavKeydown}
        >
          {item.label}
        </button>
      {/each}
    </div>

    <div
      class="settings-options"
      role="tabpanel"
      aria-label={SECTIONS.find((item) => item.id === section)?.label ??
        "Settings"}
    >
      {#if section === "appearance"}
        <section class="settings-section">
          <h2 class="settings-heading">Appearance</h2>
          <p class="settings-description">
            Choose the colour theme. The active theme drives editor tokens, UI
            colours and file icon categories.
          </p>
          <div class="theme-card-grid" role="group" aria-label="Theme">
            {#each THEME_ORDER as id (id)}
              {@const theme = builtinThemes[id]}
              <button
                type="button"
                class="theme-card"
                class:selected={displayed.appearance.theme === id}
                aria-pressed={displayed.appearance.theme === id}
                title={`Use ${theme.name}`}
                onclick={() => selectTheme(id)}
              >
                <span
                  class="theme-card-swatch"
                  style={`background:${theme.background};border-color:${theme.menuBorder}`}
                >
                  <span
                    class="theme-card-aa"
                    style={`color:${theme.foreground}`}
                  >
                    Aa
                  </span>
                  <span class="theme-card-bars" aria-hidden="true">
                    <span style={`background:${theme.link}`}></span>
                    <span style={`background:${theme.codeKeyword}`}></span>
                    <span style={`background:${theme.codeString}`}></span>
                    <span style={`background:${theme.codeNumber}`}></span>
                  </span>
                </span>
                <span class="theme-card-name">{theme.name}</span>
              </button>
            {/each}
          </div>
        </section>
      {:else if section === "editor"}
        <section class="settings-section">
          <h2 class="settings-heading">Editor</h2>
          <p class="settings-description">
            Editor presentation defaults. Changes to wired settings apply
            immediately.
          </p>
          <label class="settings-row">
            <span class="settings-label">Default view mode</span>
            <span class="settings-control">
              <select
                class="settings-select"
                value={displayed.editor.defaultViewMode}
                title="Choose the default editor presentation mode"
                onchange={setViewMode}
              >
                {#each VIEW_MODES as mode (mode.value)}
                  <option value={mode.value}>{mode.label}</option>
                {/each}
              </select>
            </span>
          </label>
          <p class="settings-hint">
            Applied live to the active editor and used as the default for opened
            notes.
          </p>

          <label
            class="settings-row settings-row-disabled"
            title="Focus mode is not available yet"
          >
            <span class="settings-label">Default focus mode</span>
            <span class="settings-control">
              <input
                type="checkbox"
                checked={displayed.editor.defaultFocusMode}
                disabled
              />
              <span class="settings-badge">Not available yet</span>
            </span>
          </label>
          <p class="settings-hint">
            Focus mode is not implemented yet; this value is kept in config for
            when it lands.
          </p>

          <label
            class="settings-row settings-row-disabled"
            title="Typewriter scrolling is not available yet"
          >
            <span class="settings-label">Default typewriter mode</span>
            <span class="settings-control">
              <input
                type="checkbox"
                checked={displayed.editor.defaultTypewriterMode}
                disabled
              />
              <span class="settings-badge">Not available yet</span>
            </span>
          </label>
          <p class="settings-hint">
            Typewriter scrolling is not implemented yet; this value is kept in
            config for when it lands.
          </p>

          <label
            class="settings-row settings-row-disabled"
            title="Vim mode is always on in this build"
          >
            <span class="settings-label">Vim mode enabled</span>
            <span class="settings-control">
              <input
                type="checkbox"
                checked={displayed.editor.vimEnabled}
                disabled
              />
              <span class="settings-badge">Not available yet</span>
            </span>
          </label>
          <p class="settings-hint">
            Vim keybindings are always installed in the current editor; a
            non-modal mode is not implemented yet.
          </p>
        </section>
      {:else if section === "files"}
        <section class="settings-section">
          <h2 class="settings-heading">Files</h2>
          <p class="settings-description">
            Saving and file-creation preferences.
          </p>

          <label class="settings-row">
            <span class="settings-label">Autosave notes</span>
            <span class="settings-control">
              <input
                type="checkbox"
                checked={displayed.files.autosave.enabled}
                title="Save notes automatically after edits and on blur"
                onchange={(event) =>
                  setBoolean("files.autosave.enabled", event)}
              />
            </span>
          </label>
          <p class="settings-hint">
            Saves about 800ms after typing stops, and immediately on tab switch,
            note change or window blur. Turn off to save only with Ctrl+S / :w.
          </p>

          <label class="settings-row">
            <span class="settings-label">Confirm before deleting</span>
            <span class="settings-control">
              <input
                type="checkbox"
                checked={displayed.files.confirmOnDelete}
                title="Ask before moving files to the trash from the file tree"
                onchange={(event) => setBoolean("files.confirmOnDelete", event)}
              />
            </span>
          </label>
          <p class="settings-hint">
            Ask before moving a file or folder to the system trash. Permanent
            deletes always ask for confirmation.
          </p>

          <label
            class="settings-row settings-row-disabled"
            title="Creating notes from the UI is not available yet"
          >
            <span class="settings-label">Default new-note extension</span>
            <span class="settings-control">
              <input
                type="text"
                class="settings-input"
                value={displayed.files.defaultNewNoteExtension}
                disabled
              />
              <span class="settings-badge">Not available yet</span>
            </span>
          </label>
          <p class="settings-hint">
            Note creation from the UI is not implemented yet; this extension is
            stored in config for when it lands.
          </p>
        </section>
      {:else if section === "layout"}
        <section class="settings-section">
          <h2 class="settings-heading">Layout</h2>
          <p class="settings-description">
            Panel zones, order, visibility, widths and active sidebar tabs are
            stored in config.
          </p>
          <p class="settings-hint">{layoutScopeNote}</p>

          {#each SIDE_ZONES as zone (zone)}
            <label class="settings-row">
              <span class="settings-label">
                {zone === "left" ? "Left" : "Right"} sidebar width
              </span>
              <span class="settings-control settings-inline-control">
                <input
                  class="settings-input settings-number"
                  type="number"
                  min={MIN_SIDE_ZONE_WIDTH}
                  max={layout.maxSideZoneWidth()}
                  step="10"
                  value={layout.getZoneWidth(zone)}
                  title={`Set ${zone} sidebar width in pixels`}
                  onchange={(event) => handleWidthChange(zone, event)}
                />
                <span class="settings-unit">px</span>
              </span>
            </label>
          {/each}

          <div class="settings-panel-list">
            {#each layout.panels as panel (panel.id)}
              {@const visible = layout.isPanelVisible(panel.id)}
              {@const order = panelOrder(panel.id)}
              <div class="settings-panel-row">
                <label class="settings-checkbox-label">
                  <input
                    type="checkbox"
                    checked={visible}
                    title={`Show or hide ${panel.title}`}
                    onchange={(event) => handlePanelVisible(panel.id, event)}
                  />
                  <span>{panel.title}</span>
                </label>
                <label class="settings-inline-field">
                  <span class="settings-inline-label">Zone</span>
                  <select
                    class="settings-select settings-zone-select"
                    value={zoneForPanel(panel.id)}
                    title={`Choose the sidebar zone for ${panel.title}`}
                    onchange={(event) => handlePanelZone(panel.id, event)}
                  >
                    <option value="left">Left</option>
                    <option value="right">Right</option>
                  </select>
                </label>
                <span class="settings-reorder">
                  <button
                    type="button"
                    class="btn settings-mini-btn"
                    title={`Move ${panel.title} up`}
                    aria-label={`Move ${panel.title} up`}
                    disabled={!visible || order.index <= 0}
                    onclick={() => layout.movePanelOrder(panel.id, -1)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    class="btn settings-mini-btn"
                    title={`Move ${panel.title} down`}
                    aria-label={`Move ${panel.title} down`}
                    disabled={!visible ||
                      order.index < 0 ||
                      order.index >= order.count - 1}
                    onclick={() => layout.movePanelOrder(panel.id, 1)}
                  >
                    ↓
                  </button>
                </span>
              </div>
            {/each}
          </div>

          <p class="settings-hint">
            Active sidebar tabs: {activePanelsSummary}. Change them by clicking
            panel tabs in the sidebar; layout changes here and in the shell are
            saved with the layout.
          </p>
        </section>
      {:else}
        <section class="settings-section">
          <h2 class="settings-heading">Plugins</h2>
          <p class="settings-description">
            Free-form plugin settings live under the plugins section of the
            config schema.
          </p>
          <label
            class="settings-row settings-row-disabled"
            title="Plugin settings are not editable yet"
          >
            <span class="settings-label">Plugin configuration</span>
            <span class="settings-control settings-control-block">
              <textarea
                class="settings-textarea"
                rows="8"
                value={pluginsPreview}
                disabled></textarea>
              <span class="settings-badge">Not available yet</span>
            </span>
          </label>
          <p class="settings-hint">
            No plugin system is wired yet; entries in this section are read-only
            for now.
          </p>
        </section>
      {/if}
    </div>
  </div>
</div>
