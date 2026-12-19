<script lang="ts">
  import { onDestroy, onMount, tick } from "svelte";
  import { builtinThemes } from "@chinuu/editor";
  import {
    CORE_METADATA_FIELDS,
    NOTE_COLORS,
    formatChord,
    formatKeySequence,
    getCommands,
    getMetadataFields,
    onCommandRegistered,
    onMetadataFieldsChanged,
    parseKeySequence,
    parseLeader,
    type ChinuuCommand,
    type MetadataFieldDefinition,
    type ParsedKeybinding,
  } from "@chinuu/api";
  import NoteIcon from "../icons/NoteIcon.svelte";
  import { NOTE_ICON_IDS } from "../icons/noteIcons";
  import {
    buildStarterYaml,
    starterSnippetForField,
  } from "./metadataReference";
  import {
    clearKeybindingOverrides,
    config,
    keybindingLayerState,
    MAX_KEYBINDING_TIMEOUT_MS,
    MIN_KEYBINDING_TIMEOUT_MS,
    removeKeybindingOverride,
    resetKeybindingLeader,
    resetKeybindingTimeoutMs,
    setConfigValue,
    setKeybindingEnabled,
    setKeybindingKeys,
    setKeybindingLeader,
    setKeybindingTimeoutMs,
    THEME_ORDER,
    userConfig,
    workspaceState,
    type ConfigLeafPath,
    type ConfigScope,
    type ThemeSetting,
  } from "./config.svelte.ts";
  import {
    DEFAULT_KEYBINDINGS,
    resolveKeybindingsForScope,
    suspendKeybindingEngine,
  } from "./keybindingRuntime";
  import {
    layout,
    MIN_SIDE_ZONE_WIDTH,
    type SideZoneId,
  } from "./layout.svelte.ts";

  type SettingsSection =
    | "appearance"
    | "editor"
    | "metadata"
    | "keybindings"
    | "files"
    | "layout"
    | "plugins";

  const SECTIONS: readonly { id: SettingsSection; label: string }[] = [
    { id: "appearance", label: "Appearance" },
    { id: "editor", label: "Editor" },
    { id: "metadata", label: "Metadata" },
    { id: "keybindings", label: "Keybindings" },
    { id: "files", label: "Files" },
    { id: "layout", label: "Layout" },
    { id: "plugins", label: "Plugins" },
  ];

  interface BoundKeybindingEntry {
    id: string;
    name: string;
    description?: string;
    binding: ParsedKeybinding;
  }

  interface UnboundCommandEntry {
    id: string;
    name: string;
    description?: string;
  }

  const SIDE_ZONES = ["left", "right"] as const;
  const VIEW_MODES = [
    { value: "live", label: "Live editing" },
    { value: "reading", label: "Reading view" },
  ] as const;

  let scope = $state<ConfigScope>("user");
  let section = $state<SettingsSection>("appearance");
  let root = $state<HTMLDivElement | null>(null);
  let registeredCommands = $state<ChinuuCommand[]>(getCommands());
  let leaderDraft = $state("");
  let leaderError = $state<string | null>(null);
  let timeoutDraft = $state("");
  let timeoutError = $state<string | null>(null);
  let keyDrafts = $state<Record<string, string>>({});
  let keyErrors = $state<Record<string, string>>({});
  let captureInputRelease: (() => void) | null = null;
  let metadataFields =
    $state.raw<readonly MetadataFieldDefinition[]>(getMetadataFields());
  let copyStatus = $state<"idle" | "copied" | "error">("idle");
  let copyMessage = $state("");
  let copyTimer: ReturnType<typeof setTimeout> | null = null;

  const stopCommandWatch = onCommandRegistered(() => {
    registeredCommands = getCommands();
  });
  const stopMetadataWatch = onMetadataFieldsChanged((fields) => {
    metadataFields = fields;
  });
  onDestroy(() => {
    stopCommandWatch();
    stopMetadataWatch();
    if (copyTimer !== null) clearTimeout(copyTimer);
    endCaptureInput();
  });

  const workspaceAvailable = $derived(workspaceState.root !== null);
  const displayed = $derived(scope === "user" ? userConfig : config);
  const selectedLayer = $derived(keybindingLayerState[scope]);
  const keybindingResolution = $derived(resolveKeybindingsForScope(scope));
  const pluginsPreview = $derived(JSON.stringify(displayed.plugins, null, 2));
  const layoutScopeNote = $derived(
    workspaceState.root !== null
      ? `Layout changes save to user settings and the workspace config (${workspaceState.root}/.chinuu-workspace). Workspace layout overrides the user baseline.`
      : "Layout changes save to user settings as the baseline for new folders.",
  );
  const activePanelsSummary = $derived(
    layout.zones
      .filter((zone) => zone.id !== "main")
      .map((zone) => `${zone.id}: ${zone.activePanelId ?? "none"}`)
      .join(" · "),
  );
  const leaderDisplay = $derived.by(() => {
    try {
      return formatChord(parseLeader(displayed.keybindings.leader));
    } catch {
      return displayed.keybindings.leader;
    }
  });
  const boundKeybindings = $derived.by((): BoundKeybindingEntry[] => {
    const commands = new Map(
      registeredCommands.map((command) => [command.id, command]),
    );
    const bindings = new Map(
      keybindingResolution.bindings.map((binding) => [binding.id, binding]),
    );
    const entries: BoundKeybindingEntry[] = [];
    for (const definition of DEFAULT_KEYBINDINGS) {
      const binding = bindings.get(definition.id);
      if (!binding) continue;
      const command = commands.get(definition.id);
      entries.push({
        id: definition.id,
        name: command?.name ?? fallbackCommandName(definition.id),
        description: binding.description ?? command?.description,
        binding,
      });
    }
    return entries.sort(
      (a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id),
    );
  });
  const unboundCommands = $derived.by((): UnboundCommandEntry[] => {
    const boundIds = new Set(boundKeybindings.map((entry) => entry.id));
    const entries: UnboundCommandEntry[] = [];
    for (const command of registeredCommands) {
      if (boundIds.has(command.id)) continue;
      entries.push({
        id: command.id,
        name: command.name,
        description: command.description,
      });
    }
    return entries.sort(
      (a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id),
    );
  });
  const bindingOverrideCount = $derived(
    Object.keys(selectedLayer.bindings).length,
  );
  const metadataStarterYaml = $derived(buildStarterYaml(metadataFields));

  $effect(() => {
    if (!workspaceAvailable && scope === "workspace") scope = "user";
  });

  $effect(() => {
    leaderDraft = displayed.keybindings.leader;
    leaderError = null;
  });

  $effect(() => {
    timeoutDraft = String(displayed.keybindings.timeoutMs);
    timeoutError = null;
  });

  $effect(() => {
    void scope;
    void displayed.keybindings.leader;
    keyDrafts = {};
    keyErrors = {};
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

  export function showKeybindings() {
    section = "keybindings";
    void tick().then(() => {
      root
        ?.querySelector<HTMLButtonElement>(
          ".settings-nav-item[data-section='keybindings']",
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

  function fallbackCommandName(id: string): string {
    return id
      .split("-")
      .map((part) =>
        part.length > 0 ? `${part[0].toUpperCase()}${part.slice(1)}` : part,
      )
      .join(" ");
  }

  function errorText(error: unknown): string {
    if (typeof error === "object" && error !== null && "message" in error) {
      const message = (error as { message?: unknown }).message;
      if (typeof message === "string") return message;
    }
    return String(error);
  }

  function beginCaptureInput(): void {
    if (captureInputRelease === null) {
      captureInputRelease = suspendKeybindingEngine();
    }
  }

  function endCaptureInput(): void {
    captureInputRelease?.();
    captureInputRelease = null;
  }

  function validateLeader(raw: string): string | null {
    try {
      parseLeader(raw.trim());
      return null;
    } catch (error) {
      return errorText(error);
    }
  }

  function handleLeaderInput(event: Event) {
    const target = event.currentTarget;
    if (!(target instanceof HTMLInputElement)) return;
    leaderDraft = target.value;
    leaderError = validateLeader(leaderDraft);
  }

  function handleLeaderChange() {
    const trimmed = leaderDraft.trim();
    const error = validateLeader(trimmed);
    if (error !== null) {
      leaderError = error;
      return;
    }
    try {
      setKeybindingLeader(scope, trimmed);
      leaderError = null;
    } catch (caught) {
      leaderError = errorText(caught);
    }
  }

  function resetLeader() {
    resetKeybindingLeader(scope);
    leaderError = null;
  }

  function validateTimeout(raw: string): string | null {
    const trimmed = raw.trim();
    const value = Number(trimmed);
    if (
      trimmed.length === 0 ||
      !Number.isFinite(value) ||
      value < MIN_KEYBINDING_TIMEOUT_MS ||
      value > MAX_KEYBINDING_TIMEOUT_MS
    ) {
      return `Enter a number between ${MIN_KEYBINDING_TIMEOUT_MS} and ${MAX_KEYBINDING_TIMEOUT_MS}`;
    }
    return null;
  }

  function handleTimeoutInput(event: Event) {
    const target = event.currentTarget;
    if (!(target instanceof HTMLInputElement)) return;
    timeoutDraft = target.value;
    timeoutError = validateTimeout(timeoutDraft);
  }

  function handleTimeoutChange() {
    const error = validateTimeout(timeoutDraft);
    timeoutError = error;
    if (error !== null) return;
    try {
      setKeybindingTimeoutMs(scope, Number(timeoutDraft.trim()));
    } catch (caught) {
      timeoutError = errorText(caught);
    }
  }

  function resetTimeout() {
    resetKeybindingTimeoutMs(scope);
    timeoutError = null;
  }

  function keyInputValue(entry: BoundKeybindingEntry): string {
    const draft = keyDrafts[entry.id];
    if (draft !== undefined) return draft;
    const keys = entry.binding.keys;
    return typeof keys === "string" ? keys : (keys[0] ?? "");
  }

  function setKeyError(id: string, message: string | null): void {
    const next = { ...keyErrors };
    if (message === null) delete next[id];
    else next[id] = message;
    keyErrors = next;
  }

  function validateKeyInput(raw: string): string | null {
    const trimmed = raw.trim();
    if (trimmed.length === 0) return "Keys must not be empty";
    try {
      parseKeySequence(trimmed, displayed.keybindings.leader);
      return null;
    } catch (error) {
      return errorText(error);
    }
  }

  function handleKeyInput(entry: BoundKeybindingEntry, event: Event) {
    const target = event.currentTarget;
    if (!(target instanceof HTMLInputElement)) return;
    keyDrafts = { ...keyDrafts, [entry.id]: target.value };
    setKeyError(entry.id, validateKeyInput(target.value));
  }

  function handleKeyChange(entry: BoundKeybindingEntry, event: Event) {
    const target = event.currentTarget;
    if (!(target instanceof HTMLInputElement)) return;
    const raw = target.value;
    const error = validateKeyInput(raw);
    setKeyError(entry.id, error);
    if (error !== null) return;
    const trimmed = raw.trim();
    try {
      const sequence = parseKeySequence(trimmed, displayed.keybindings.leader);
      const canonical = formatKeySequence(
        sequence,
        displayed.keybindings.leader,
      );
      setKeybindingKeys(scope, entry.id, canonical);
      keyDrafts = { ...keyDrafts, [entry.id]: canonical };
    } catch (caught) {
      setKeyError(entry.id, errorText(caught));
    }
  }

  function resetBinding(entry: BoundKeybindingEntry) {
    removeKeybindingOverride(scope, entry.id);
    const nextDrafts = { ...keyDrafts };
    delete nextDrafts[entry.id];
    keyDrafts = nextDrafts;
    setKeyError(entry.id, null);
  }

  function handleBindingEnabled(entry: BoundKeybindingEntry, event: Event) {
    const target = event.currentTarget;
    if (!(target instanceof HTMLInputElement)) return;
    setKeybindingEnabled(scope, entry.id, target.checked);
  }

  function resetAllBindings() {
    clearKeybindingOverrides(scope);
    keyDrafts = {};
    keyErrors = {};
  }

  function formatBindingKeys(binding: ParsedKeybinding): string {
    const sequences =
      binding.sequences.length > 0 ? binding.sequences : [binding.sequence];
    return sequences
      .map((sequence) =>
        formatKeySequence(sequence, displayed.keybindings.leader),
      )
      .join(" / ");
  }

  function isBuiltinField(id: string): boolean {
    return CORE_METADATA_FIELDS.some((field) => field.id === id);
  }

  function fieldHint(field: MetadataFieldDefinition): string | null {
    if (field.id === "tags") {
      return "Comma-separated tags or a YAML list, for example tags: [note, idea].";
    }
    if (field.id === "aliases") {
      return "Alternative note names as a YAML list.";
    }
    if (field.id === "cssclasses") {
      return "CSS classes applied to the rendered note.";
    }
    if (field.type === "date") {
      return "ISO date, for example 2025-01-15.";
    }
    if (field.type === "tags") {
      return "Tag list or comma-separated tag names.";
    }
    if (field.type === "list") {
      return "YAML list of values.";
    }
    if (field.type === "map") {
      return "YAML mapping of nested properties.";
    }
    if (field.type === "raw") {
      return "Raw YAML scalar value.";
    }
    return null;
  }

  async function copyStarterYaml(): Promise<void> {
    const clipboard = navigator.clipboard;
    if (!clipboard || typeof clipboard.writeText !== "function") {
      copyStatus = "error";
      copyMessage = "Copy failed: clipboard is unavailable.";
      return;
    }
    try {
      await clipboard.writeText(metadataStarterYaml);
      copyStatus = "copied";
      copyMessage = "Copied starter YAML to clipboard.";
      if (copyTimer !== null) clearTimeout(copyTimer);
      copyTimer = setTimeout(() => {
        copyTimer = null;
        copyStatus = "idle";
        copyMessage = "";
      }, 2500);
    } catch (error) {
      copyStatus = "error";
      copyMessage = `Copy failed: ${errorText(error)}`;
    }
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
      {:else if section === "metadata"}
        <section class="settings-section">
          <h2 class="settings-heading">Metadata</h2>
          <p class="settings-description">
            Fields recognized in note YAML frontmatter. The field registry is
            global and applies to every workspace, so the User and Workspace
            settings scope selector does not change these entries.
          </p>

          <div class="settings-metadata-toolbar">
            <h3 class="settings-subheading">Starter YAML</h3>
            <button
              type="button"
              class="btn settings-mini-btn"
              title="Copy starter YAML for every registered metadata field"
              onclick={() => void copyStarterYaml()}
            >
              Copy starter YAML
            </button>
          </div>
          <pre
            class="settings-yaml"
            aria-label="Starter YAML example">{metadataStarterYaml}</pre>
          {#if copyMessage.length > 0}
            <p
              class={copyStatus === "error"
                ? "settings-error"
                : "settings-hint"}
              role="status"
              aria-live="polite"
            >
              {copyMessage}
            </p>
          {/if}
          <p class="settings-hint">
            Frontmatter completion in the editor suggests these field names and
            values while the caret is inside the YAML block. Plugin-registered
            fields appear automatically.
          </p>

          <div class="settings-metadata-list">
            {#each metadataFields as field (field.id)}
              <article class="settings-metadata-card">
                <header class="settings-metadata-header">
                  <div class="settings-metadata-title-row">
                    <span class="settings-metadata-title">{field.label}</span>
                    <code class="settings-metadata-id">{field.id}</code>
                  </div>
                  <div class="settings-metadata-badges">
                    <span class="settings-badge">{field.type}</span>
                    <span class="settings-badge">
                      {isBuiltinField(field.id) ? "builtin" : "plugin"}
                    </span>
                  </div>
                </header>
                {#if field.description}
                  <p class="settings-metadata-desc">{field.description}</p>
                {/if}
                {#if field.aliases && field.aliases.length > 0}
                  <p class="settings-hint">
                    Aliases: {field.aliases.join(", ")}
                  </p>
                {/if}
                {#if field.type === "color"}
                  <div
                    class="settings-swatch-row"
                    role="group"
                    aria-label={`${field.label} colors`}
                  >
                    {#each NOTE_COLORS as option (option)}
                      <span
                        class={`settings-swatch fm-color-${option}`}
                        title={option}
                      >
                        <span class="settings-swatch-dot" aria-hidden="true"
                        ></span>
                        <span>{option}</span>
                      </span>
                    {/each}
                  </div>
                {:else if field.type === "icon"}
                  <div
                    class="settings-icon-grid"
                    role="group"
                    aria-label={`${field.label} icons`}
                  >
                    {#each NOTE_ICON_IDS as iconId (iconId)}
                      <span class="settings-icon-chip" title={iconId}>
                        <span class="settings-icon-glyph" aria-hidden="true">
                          <NoteIcon icon={iconId} />
                        </span>
                        <span>{iconId}</span>
                      </span>
                    {/each}
                  </div>
                {:else if field.type === "boolean"}
                  <div
                    class="settings-option-chips"
                    role="group"
                    aria-label={`${field.label} values`}
                  >
                    <span class="settings-option-chip">true</span>
                    <span class="settings-option-chip">false</span>
                  </div>
                {:else if field.options && field.options.length > 0}
                  <div
                    class="settings-option-chips"
                    role="group"
                    aria-label={`${field.label} options`}
                  >
                    {#each field.options as option (option)}
                      <span class="settings-option-chip">{option}</span>
                    {/each}
                  </div>
                {/if}
                {#if fieldHint(field)}
                  <p class="settings-hint">{fieldHint(field)}</p>
                {/if}
                <div class="settings-metadata-starter">
                  <span class="settings-metadata-starter-label">Starter</span>
                  <pre
                    class="settings-yaml settings-yaml-inline">{starterSnippetForField(
                      field,
                    )}</pre>
                </div>
              </article>
            {/each}
          </div>
        </section>
      {:else if section === "keybindings"}
        <section class="settings-section">
          <h2 class="settings-heading">Keybindings</h2>
          <p class="settings-description">
            Chord shortcuts use the leader key followed by the bound keys.
            Changes apply immediately to the selected settings scope.
          </p>

          <div class="settings-row">
            <span class="settings-label">Leader key</span>
            <span class="settings-control settings-inline-control">
              <kbd class="settings-kbd" title="Current formatted leader">
                {leaderDisplay}
              </kbd>
              <input
                class="settings-input settings-chord-input"
                class:settings-input-invalid={leaderError !== null}
                type="text"
                value={leaderDraft}
                spellcheck="false"
                autocomplete="off"
                aria-label="Leader key notation"
                title="Leader key notation, for example \\ or <space>"
                oninput={handleLeaderInput}
                onchange={handleLeaderChange}
                onfocus={beginCaptureInput}
                onblur={endCaptureInput}
              />
              <button
                type="button"
                class="btn settings-mini-btn"
                disabled={selectedLayer.leader === undefined}
                title="Reset leader to the default"
                onclick={resetLeader}
              >
                Reset
              </button>
            </span>
          </div>
          {#if leaderError}
            <p class="settings-error">{leaderError}</p>
          {/if}
          <p class="settings-hint">
            Default leader is \. Bindings written as &lt;leader&gt; follow this
            key. Reset removes the override from the selected scope.
          </p>

          <div class="settings-row">
            <span class="settings-label">Chord timeout</span>
            <span class="settings-control settings-inline-control">
              <input
                class="settings-input settings-number"
                class:settings-input-invalid={timeoutError !== null}
                type="number"
                min={MIN_KEYBINDING_TIMEOUT_MS}
                max={MAX_KEYBINDING_TIMEOUT_MS}
                step="50"
                value={timeoutDraft}
                aria-label="Chord timeout in milliseconds"
                title="How long to wait for a longer chord before running a shorter binding"
                oninput={handleTimeoutInput}
                onchange={handleTimeoutChange}
                onfocus={beginCaptureInput}
                onblur={endCaptureInput}
              />
              <span class="settings-unit">ms</span>
              <button
                type="button"
                class="btn settings-mini-btn"
                disabled={selectedLayer.timeoutMs === undefined}
                title="Reset chord timeout to the default"
                onclick={resetTimeout}
              >
                Reset
              </button>
            </span>
          </div>
          {#if timeoutError}
            <p class="settings-error">{timeoutError}</p>
          {/if}
          <p class="settings-hint">
            When one binding is a prefix of a longer binding, the shorter
            binding runs after this timeout. Range
            {MIN_KEYBINDING_TIMEOUT_MS}–{MAX_KEYBINDING_TIMEOUT_MS} ms.
          </p>

          <div class="settings-keybinding-toolbar">
            <h3 class="settings-subheading">Bindings</h3>
            <button
              type="button"
              class="btn settings-mini-btn"
              disabled={bindingOverrideCount === 0}
              title="Remove every keybinding override in the selected scope"
              onclick={resetAllBindings}
            >
              Reset all bindings
            </button>
          </div>
          {#if keybindingResolution.errors.length > 0}
            <p class="settings-error">
              {keybindingResolution.errors.join(" · ")}
            </p>
          {/if}

          <div class="settings-keybinding-list">
            {#each boundKeybindings as entry (entry.id)}
              {@const hasOverride =
                selectedLayer.bindings[entry.id] !== undefined}
              <div
                class="settings-keybinding-row"
                class:disabled={!entry.binding.enabled}
              >
                <div class="settings-keybinding-info">
                  <span class="settings-keybinding-name">{entry.name}</span>
                  <code class="settings-keybinding-id">{entry.id}</code>
                  {#if entry.description}
                    <span class="settings-keybinding-desc">
                      {entry.description}
                    </span>
                  {/if}
                </div>
                <div class="settings-keybinding-controls">
                  <kbd class="settings-kbd" title="Current keys">
                    {formatBindingKeys(entry.binding)}
                  </kbd>
                  <input
                    class="settings-input settings-chord-input"
                    class:settings-input-invalid={keyErrors[entry.id] !==
                      undefined}
                    type="text"
                    value={keyInputValue(entry)}
                    placeholder="<leader>w"
                    spellcheck="false"
                    autocomplete="off"
                    aria-label={`Keys for ${entry.name}`}
                    title="Key sequence notation, for example gg or <leader>w"
                    oninput={(event) => handleKeyInput(entry, event)}
                    onchange={(event) => handleKeyChange(entry, event)}
                    onfocus={beginCaptureInput}
                    onblur={endCaptureInput}
                  />
                  <label
                    class="settings-checkbox-label settings-keybinding-enabled"
                    title="Enable or disable this binding"
                  >
                    <input
                      type="checkbox"
                      checked={entry.binding.enabled}
                      aria-label={`Enable ${entry.name}`}
                      onchange={(event) => handleBindingEnabled(entry, event)}
                    />
                    <span>Enabled</span>
                  </label>
                  <button
                    type="button"
                    class="btn settings-mini-btn"
                    disabled={!hasOverride}
                    title="Reset this binding to the default"
                    onclick={() => resetBinding(entry)}
                  >
                    Reset
                  </button>
                </div>
                {#if keyErrors[entry.id] !== undefined}
                  <p class="settings-error settings-keybinding-error">
                    {keyErrors[entry.id]}
                  </p>
                {/if}
              </div>
            {/each}
          </div>

          {#if unboundCommands.length > 0}
            <h3 class="settings-subheading">Commands without bindings</h3>
            <div class="settings-keybinding-list">
              {#each unboundCommands as entry (entry.id)}
                <div class="settings-keybinding-row">
                  <div class="settings-keybinding-info">
                    <span class="settings-keybinding-name">{entry.name}</span>
                    <code class="settings-keybinding-id">{entry.id}</code>
                    {#if entry.description}
                      <span class="settings-keybinding-desc">
                        {entry.description}
                      </span>
                    {/if}
                  </div>
                  <span class="settings-badge">No keybinding</span>
                </div>
              {/each}
            </div>
          {/if}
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
            panel tabs in the sidebar; layout changes here and in the shell
            update the user baseline and, when a folder is open, its workspace
            config.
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
