<script lang="ts">
  import { onDestroy, onMount, tick } from "svelte";
  import { SvelteMap, SvelteSet } from "svelte/reactivity";
  import {
    NOTE_COLORS,
    getMetadataFields,
    onMetadataFieldsChanged,
    type MetadataFieldDefinition,
  } from "@chinuu/api";
  import type { FrontmatterEntry, FrontmatterValue } from "@chinuu/editor";
  import NoteIcon from "../icons/NoteIcon.svelte";
  import { NOTE_ICON_IDS } from "../icons/noteIcons";
  import { iconClose, iconPlus, iconSearch } from "../icons/ui";
  import MetadataListInput from "./MetadataListInput.svelte";
  import {
    customFrontmatterText,
    listFrontmatterText,
    readNoteFrontmatter,
    scalarFrontmatterText,
    writeNoteFrontmatter,
  } from "./noteMetadataYaml";

  interface CustomRow {
    id: number;
    key: string;
    value: string;
    initialText: string;
    original: FrontmatterValue | null;
  }

  const {
    path,
    loadContent,
    onSave,
    onClose,
  }: {
    path: string;
    loadContent: () => Promise<string>;
    onSave: (content: string) => Promise<void>;
    onClose: () => void;
  } = $props();

  const NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;

  let loading = $state(true);
  let loadError = $state<string | null>(null);
  let saving = $state(false);
  let saveError = $state<string | null>(null);
  let description = $state("");
  let tags = $state<string[]>([]);
  let aliases = $state<string[]>([]);
  let cssclasses = $state<string[]>([]);
  let color = $state("");
  let icon = $state("");
  let date = $state("");
  let customRows = $state<CustomRow[]>([]);
  let metadataFields =
    $state<readonly MetadataFieldDefinition[]>(getMetadataFields());

  let nextRowId = 1;
  let originalContent = "";
  let disposed = false;
  let previousFocus: HTMLElement | null = null;
  let dialog = $state<HTMLDivElement | null>(null);
  let firstInput = $state<HTMLTextAreaElement | null>(null);
  let iconFilter = $state("");

  const filteredIconIds = $derived.by(() => {
    const query = iconFilter.trim().toLowerCase();
    if (query.length === 0) return NOTE_ICON_IDS;
    return NOTE_ICON_IDS.filter((iconId) => iconId.includes(query));
  });

  const stopMetadataWatch = onMetadataFieldsChanged((fields) => {
    metadataFields = fields;
  });

  function isoDatePart(value: string): string {
    const match = /^(\d{4}-\d{2}-\d{2})(?:$|[T\s])/.exec(value.trim());
    return match ? match[1] : "";
  }

  const datePickerValue = $derived(isoDatePart(date));
  const dateShowsNonIso = $derived(
    date.trim().length > 0 && datePickerValue.length === 0,
  );

  const fieldLookup = $derived.by(() => {
    const map = new SvelteMap<string, MetadataFieldDefinition>();
    for (const field of metadataFields) {
      map.set(field.id.toLowerCase(), field);
      for (const alias of field.aliases ?? []) {
        map.set(alias.toLowerCase(), field);
      }
    }
    return map;
  });

  onMount(() => {
    previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    void load();
  });

  onDestroy(() => {
    disposed = true;
    stopMetadataWatch();
    if (previousFocus !== null && previousFocus.isConnected) {
      previousFocus.focus({ preventScroll: true });
    }
  });

  function errorText(error: unknown): string {
    if (typeof error === "object" && error !== null && "message" in error) {
      const message = (error as { message?: unknown }).message;
      if (typeof message === "string") return message;
    }
    return String(error);
  }

  function fieldForKey(key: string): MetadataFieldDefinition | undefined {
    return fieldLookup.get(key.trim().toLowerCase());
  }

  function fieldValueOptions(
    field: MetadataFieldDefinition | undefined,
  ): readonly string[] {
    if (!field) return [];
    if (field.options && field.options.length > 0) return field.options;
    if (field.type === "color") return NOTE_COLORS;
    if (field.type === "icon") return NOTE_ICON_IDS;
    if (field.type === "boolean") return ["true", "false"];
    return [];
  }

  function createCustomRow(entry: FrontmatterEntry): CustomRow {
    const text = customFrontmatterText(entry.value);
    return {
      id: nextRowId++,
      key: entry.key,
      value: text,
      initialText: text,
      original: entry.value,
    };
  }

  function updateCustomRow(
    id: number,
    patch: Partial<Omit<CustomRow, "id">>,
  ): void {
    customRows = customRows.map((row) =>
      row.id === id ? { ...row, ...patch } : row,
    );
  }

  function addCustomRow(): void {
    customRows = [
      ...customRows,
      {
        id: nextRowId++,
        key: "",
        value: "",
        initialText: "",
        original: null,
      },
    ];
  }

  function removeCustomRow(id: number): void {
    customRows = customRows.filter((row) => row.id !== id);
  }

  async function load(): Promise<void> {
    loading = true;
    loadError = null;
    try {
      const content = await loadContent();
      if (disposed) return;
      originalContent = content;
      const parts = readNoteFrontmatter(content);
      const seenCore = new SvelteSet<string>();
      const rows: CustomRow[] = [];
      for (const entry of parts.entries) {
        const key = entry.key.trim().toLowerCase();
        // Legacy title metadata is ignored; titles come from filenames.
        if (key === "title") continue;
        if (!seenCore.has(key)) {
          const consumed = applyCoreEntry(key, entry);
          if (consumed) {
            seenCore.add(key);
            continue;
          }
        }
        rows.push(createCustomRow(entry));
      }
      customRows = rows;
    } catch (error) {
      if (!disposed) loadError = errorText(error);
    } finally {
      if (!disposed) {
        loading = false;
        await tick();
        firstInput?.focus();
      }
    }
  }

  function applyCoreEntry(key: string, entry: FrontmatterEntry): boolean {
    if (key === "description") {
      const text = scalarFrontmatterText(entry.value);
      if (text === null) return false;
      description = text;
      return true;
    }
    if (key === "tags") {
      const items = listFrontmatterText(entry.value);
      if (items === null) return false;
      tags = items;
      return true;
    }
    if (key === "aliases") {
      const items = listFrontmatterText(entry.value);
      if (items === null) return false;
      aliases = items;
      return true;
    }
    if (key === "cssclasses") {
      const items = listFrontmatterText(entry.value);
      if (items === null) return false;
      cssclasses = items;
      return true;
    }
    if (key === "color") {
      const text = scalarFrontmatterText(entry.value);
      if (text === null) return false;
      color = text.trim().toLowerCase();
      return true;
    }
    if (key === "icon") {
      const text = scalarFrontmatterText(entry.value);
      if (text === null) return false;
      icon = text.trim().toLowerCase();
      return true;
    }
    if (key === "date") {
      const text = scalarFrontmatterText(entry.value);
      if (text === null) return false;
      date = text;
      return true;
    }
    return false;
  }

  function stringEntry(key: string, value: string): FrontmatterEntry {
    return { key, value: { kind: "string", value } };
  }

  function listEntry(key: string, values: readonly string[]): FrontmatterEntry {
    return {
      key,
      value: {
        kind: "list",
        items: values.map((value): FrontmatterValue => ({
          kind: "string",
          value,
        })),
      },
    };
  }

  function splitListText(text: string): string[] {
    return text
      .split(/[,\r\n]+/)
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
  }

  function parseCustomValue(row: CustomRow): FrontmatterValue {
    const field = fieldForKey(row.key);
    const text = row.value.trim();
    if (text.length === 0) return { kind: "empty" };

    if (row.original?.kind === "list" && row.value !== row.initialText) {
      return {
        kind: "list",
        items: splitListText(text).map((item): FrontmatterValue => ({
          kind: "string",
          value: item,
        })),
      };
    }
    if (field?.type === "boolean" || row.original?.kind === "boolean") {
      const lower = text.toLowerCase();
      return {
        kind: "boolean",
        value: lower === "true" || lower === "yes" || lower === "1",
      };
    }
    if (field?.type === "number" || row.original?.kind === "number") {
      return NUMBER.test(text)
        ? { kind: "number", value: text }
        : { kind: "string", value: text };
    }
    if (field?.type === "list" || field?.type === "tags") {
      return {
        kind: "list",
        items: splitListText(text).map((item): FrontmatterValue => ({
          kind: "string",
          value: item,
        })),
      };
    }
    if (
      field?.type === "color" ||
      field?.type === "icon" ||
      field?.type === "date" ||
      field?.type === "url" ||
      field?.type === "enum" ||
      (field?.options?.length ?? 0) > 0
    ) {
      return { kind: "string", value: text };
    }
    if (/^(?:true|false)$/i.test(text)) {
      return { kind: "boolean", value: text.toLowerCase() === "true" };
    }
    if (NUMBER.test(text)) return { kind: "number", value: text };
    if (text === "null" || text === "~") return { kind: "null" };
    return { kind: "string", value: text };
  }

  function buildEntries(): FrontmatterEntry[] {
    const entries: FrontmatterEntry[] = [];
    const trimmedDescription = description.trim();
    if (trimmedDescription.length > 0) {
      entries.push(stringEntry("description", trimmedDescription));
    }
    if (tags.length > 0) entries.push(listEntry("tags", tags));
    if (aliases.length > 0) entries.push(listEntry("aliases", aliases));
    if (cssclasses.length > 0) {
      entries.push(listEntry("cssclasses", cssclasses));
    }
    const trimmedColor = color.trim();
    if (trimmedColor.length > 0) {
      entries.push(stringEntry("color", trimmedColor));
    }
    const trimmedIcon = icon.trim();
    if (trimmedIcon.length > 0) entries.push(stringEntry("icon", trimmedIcon));
    const trimmedDate = date.trim();
    if (trimmedDate.length > 0) {
      entries.push(stringEntry("date", trimmedDate));
    }

    const usedKeys = new SvelteSet(
      entries.map((entry) => entry.key.toLowerCase()),
    );
    for (const row of customRows) {
      const key = row.key.trim();
      if (key.length === 0) continue;
      const lowerKey = key.toLowerCase();
      if (usedKeys.has(lowerKey)) continue;
      if (row.original !== null && row.value === row.initialText) {
        entries.push({ key, value: row.original });
      } else {
        const value = parseCustomValue(row);
        if (value.kind === "empty") continue;
        entries.push({ key, value });
      }
      usedKeys.add(lowerKey);
    }
    return entries;
  }

  async function handleSave(): Promise<void> {
    if (saving || loading || loadError !== null) return;
    const content = writeNoteFrontmatter(originalContent, buildEntries());
    saving = true;
    saveError = null;
    try {
      await onSave(content);
      if (!disposed) onClose();
    } catch (error) {
      if (!disposed) saveError = errorText(error);
    } finally {
      if (!disposed) saving = false;
    }
  }

  function handleOverlayClick(event: MouseEvent): void {
    if (saving) return;
    if (event.target === event.currentTarget) onClose();
  }

  function handleDialogKeydown(event: KeyboardEvent): void {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      if (!saving) onClose();
      return;
    }
    if (event.key !== "Tab") return;
    const root = dialog;
    if (!root) return;
    const focusable = Array.from(
      root.querySelectorAll<HTMLElement>(
        'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
      ),
    ).filter(
      (element) =>
        element.offsetParent !== null || element === document.activeElement,
    );
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function setTags(next: string[]): void {
    tags = next;
  }

  function setAliases(next: string[]): void {
    aliases = next;
  }

  function setCssclasses(next: string[]): void {
    cssclasses = next;
  }

  function inputText(event: Event): string {
    const target = event.currentTarget;
    if (
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement
    ) {
      return target.value;
    }
    return "";
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
<div class="modal-backdrop" onclick={handleOverlayClick}>
  <div
    class="metadata-modal"
    role="dialog"
    aria-modal="true"
    aria-labelledby="metadata-modal-title"
    tabindex="-1"
    bind:this={dialog}
    onkeydown={handleDialogKeydown}
  >
    <header class="metadata-modal-header">
      <div class="metadata-modal-heading">
        <h2 id="metadata-modal-title" class="metadata-modal-title">
          Configure metadata
        </h2>
        <p class="metadata-modal-path" title={path}>{path}</p>
      </div>
      <button
        type="button"
        class="metadata-icon-btn"
        title="Close without saving"
        aria-label="Close without saving"
        disabled={saving}
        onclick={onClose}
      >
        {@render iconClose()}
      </button>
    </header>

    {#if loading}
      <p class="metadata-modal-status">Loading note metadata...</p>
    {:else if loadError !== null}
      <div class="metadata-modal-body">
        <p class="settings-error" role="alert">{loadError}</p>
        <div class="metadata-modal-actions metadata-modal-actions-inline">
          <button type="button" class="btn" onclick={onClose}>Close</button>
        </div>
      </div>
    {:else}
      <form
        class="metadata-modal-form"
        onsubmit={(event) => {
          event.preventDefault();
          void handleSave();
        }}
      >
        <div class="metadata-modal-body">
          <label class="metadata-field">
            <span class="metadata-field-label">Description</span>
            <textarea
              class="metadata-input metadata-textarea"
              rows="2"
              bind:this={firstInput}
              value={description}
              placeholder="Short summary shown on note cards"
              oninput={(event) => (description = inputText(event))}></textarea>
          </label>

          <div class="metadata-grid-2">
            <MetadataListInput
              label="Tags"
              values={tags}
              placeholder="Add a tag and press Enter"
              onChange={setTags}
            />
            <MetadataListInput
              label="Aliases"
              values={aliases}
              placeholder="Add an alias and press Enter"
              onChange={setAliases}
            />
          </div>
          <MetadataListInput
            label="CSS classes"
            values={cssclasses}
            placeholder="Add a class and press Enter"
            onChange={setCssclasses}
          />

          <div class="metadata-field">
            <label class="metadata-field-label" for="metadata-date-input">
              Date
            </label>
            <div class="metadata-date-row">
              <input
                id="metadata-date-input"
                type="date"
                class="metadata-input metadata-date-input"
                value={datePickerValue}
                aria-label="Date"
                oninput={(event) => (date = inputText(event))}
              />
              <button
                type="button"
                class="btn metadata-mini-btn"
                title="Clear date property"
                aria-label="Clear date"
                disabled={date.trim().length === 0}
                onclick={() => (date = "")}
              >
                Clear
              </button>
            </div>
            {#if dateShowsNonIso}
              <p class="metadata-field-hint">
                Current value "{date}" is not a date. Pick a new date to replace
                it, or clear it.
              </p>
            {:else if date.trim().length > 0 && date !== datePickerValue}
              <p class="metadata-field-hint">Current value: {date}</p>
            {/if}
          </div>

          <section class="metadata-section" aria-label="Note color">
            <h3 class="metadata-section-title">Color</h3>
            <div
              class="metadata-color-row"
              role="group"
              aria-label="Note color"
            >
              <button
                type="button"
                class="metadata-swatch metadata-swatch-none"
                class:selected={color === ""}
                aria-pressed={color === ""}
                title="None"
                aria-label="No color"
                onclick={() => (color = "")}
              >
                <span class="metadata-swatch-slash" aria-hidden="true"></span>
              </button>
              {#each NOTE_COLORS as option (option)}
                <button
                  type="button"
                  class={`metadata-swatch fm-color-${option}`}
                  class:selected={color === option}
                  aria-pressed={color === option}
                  title={option}
                  aria-label={option}
                  onclick={() => (color = option)}
                ></button>
              {/each}
            </div>
            {#if color.length > 0 && !NOTE_COLORS.some((item) => item === color)}
              <p class="metadata-field-hint">
                Current value "{color}" is not a built-in color.
              </p>
            {/if}
          </section>

          <section class="metadata-section" aria-label="Note icon">
            <h3 class="metadata-section-title">Icon</h3>
            <div class="metadata-icon-toolbar">
              <button
                type="button"
                class="btn metadata-mini-btn metadata-none-btn"
                class:selected={icon === ""}
                aria-pressed={icon === ""}
                title="No icon"
                onclick={() => (icon = "")}
              >
                None
              </button>
              <div class="metadata-icon-search">
                <span class="metadata-search-glyph" aria-hidden="true">
                  {@render iconSearch()}
                </span>
                <input
                  type="text"
                  class="metadata-icon-filter"
                  placeholder="Filter icons"
                  aria-label="Filter icons"
                  autocomplete="off"
                  spellcheck="false"
                  value={iconFilter}
                  oninput={(event) => (iconFilter = inputText(event))}
                />
              </div>
            </div>
            <div class="metadata-icon-grid" role="group" aria-label="Note icon">
              {#each filteredIconIds as iconId (iconId)}
                <button
                  type="button"
                  class="metadata-icon-option"
                  class:selected={icon === iconId}
                  aria-pressed={icon === iconId}
                  title={iconId}
                  aria-label={iconId}
                  onclick={() => (icon = iconId)}
                >
                  <span class="metadata-icon-glyph" aria-hidden="true">
                    <NoteIcon icon={iconId} />
                  </span>
                </button>
              {/each}
              {#if filteredIconIds.length === 0}
                <p class="metadata-empty metadata-grid-empty">
                  No icons match "{iconFilter.trim()}".
                </p>
              {/if}
            </div>
            {#if icon.length > 0 && !NOTE_ICON_IDS.some((item) => item === icon)}
              <p class="metadata-field-hint">
                Current value "{icon}" is not a built-in icon.
              </p>
            {/if}
          </section>

          <section
            class="metadata-section metadata-custom-section"
            aria-label="Custom properties"
          >
            <div class="metadata-custom-header">
              <h3 class="metadata-section-title">Custom properties</h3>
              <button
                type="button"
                class="btn metadata-mini-btn"
                title="Add a custom metadata property"
                onclick={addCustomRow}
              >
                <span class="metadata-btn-glyph" aria-hidden="true">
                  {@render iconPlus()}
                </span>
                Add property
              </button>
            </div>
            <p class="metadata-field-hint">
              Arbitrary and plugin fields are preserved. Field ids registered in
              the metadata registry are suggested below.
            </p>
            {#if customRows.length === 0}
              <p class="metadata-empty metadata-custom-empty">
                No custom properties yet. Use Add property to attach extra
                frontmatter to this note.
              </p>
            {/if}
            <div class="metadata-custom-list">
              {#each customRows as row (row.id)}
                {@const field = fieldForKey(row.key)}
                {@const options = fieldValueOptions(field)}
                <div class="metadata-custom-row">
                  <input
                    type="text"
                    class="metadata-input metadata-custom-key"
                    list="metadata-field-key-options"
                    value={row.key}
                    placeholder="property"
                    aria-label="Property key"
                    autocomplete="off"
                    spellcheck="false"
                    oninput={(event) =>
                      updateCustomRow(row.id, { key: inputText(event) })}
                  />
                  {#if field?.type === "boolean" || row.original?.kind === "boolean"}
                    <label class="metadata-boolean-control">
                      <input
                        type="checkbox"
                        checked={row.value === "true"}
                        aria-label={`${row.key || "Property"} value`}
                        onchange={(event) =>
                          updateCustomRow(row.id, {
                            value: event.currentTarget.checked
                              ? "true"
                              : "false",
                          })}
                      />
                      <span>{row.value === "true" ? "true" : "false"}</span>
                    </label>
                  {:else if options.length > 0}
                    <input
                      type="text"
                      class="metadata-input metadata-custom-value"
                      list={`metadata-value-options-${row.id}`}
                      value={row.value}
                      placeholder="value"
                      aria-label="Property value"
                      autocomplete="off"
                      spellcheck="false"
                      oninput={(event) =>
                        updateCustomRow(row.id, { value: inputText(event) })}
                    />
                    <datalist id={`metadata-value-options-${row.id}`}>
                      {#each options as option (option)}
                        <option value={option}></option>
                      {/each}
                    </datalist>
                  {:else}
                    <input
                      type="text"
                      class="metadata-input metadata-custom-value"
                      value={row.value}
                      placeholder="value"
                      aria-label="Property value"
                      autocomplete="off"
                      oninput={(event) =>
                        updateCustomRow(row.id, { value: inputText(event) })}
                    />
                  {/if}
                  <button
                    type="button"
                    class="metadata-icon-btn metadata-custom-remove"
                    title="Remove property"
                    aria-label={`Remove property ${row.key || ""}`.trim()}
                    onclick={() => removeCustomRow(row.id)}
                  >
                    {@render iconClose()}
                  </button>
                  {#if field}
                    <p class="metadata-field-hint metadata-custom-hint">
                      {field.label} ({field.type}){#if field.description}:
                        {field.description}{/if}
                    </p>
                  {/if}
                </div>
              {/each}
            </div>
            <datalist id="metadata-field-key-options">
              {#each metadataFields as option (option.id)}
                <option value={option.id} label={option.label}></option>
              {/each}
            </datalist>
          </section>
        </div>

        {#if saveError !== null}
          <p class="settings-error metadata-modal-error" role="alert">
            {saveError}
          </p>
        {/if}

        <footer class="metadata-modal-actions">
          <button type="button" class="btn" disabled={saving} onclick={onClose}>
            Cancel
          </button>
          <button type="submit" class="btn primary" disabled={saving}>
            {saving ? "Saving..." : "Save"}
          </button>
        </footer>
      </form>
    {/if}
  </div>
</div>

<style>
  .modal-backdrop {
    position: fixed;
    inset: 0;
    z-index: 200;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px;
    background: rgba(0, 0, 0, 0.45);
  }

  .metadata-modal {
    display: flex;
    flex-direction: column;
    width: min(720px, 100%);
    max-height: min(86vh, 820px);
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--bg);
    color: var(--text);
    box-shadow: 0 16px 48px rgba(0, 0, 0, 0.45);
    overflow: hidden;
  }

  .metadata-modal-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 18px;
    border-bottom: 1px solid var(--border);
    background: var(--bg-panel);
  }

  .metadata-modal-heading {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .metadata-modal-title {
    margin: 0;
    color: var(--text);
    font-size: 15px;
    font-weight: 600;
  }

  .metadata-modal-path {
    margin: 0;
    overflow: hidden;
    color: var(--text-muted);
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 11px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .metadata-icon-btn {
    display: inline-flex;
    flex: 0 0 auto;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    padding: 0;
    border: 1px solid transparent;
    border-radius: 6px;
    background: transparent;
    color: var(--text-muted);
    cursor: pointer;
  }

  .metadata-icon-btn :global(svg) {
    display: block;
    width: 14px;
    height: 14px;
  }

  .metadata-icon-btn:hover:not(:disabled) {
    border-color: var(--border);
    background: var(--bg-elevated);
    color: var(--text);
  }

  .metadata-icon-btn:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }

  .metadata-modal-form {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
  }

  .metadata-modal-body {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 16px;
    padding: 18px;
    overflow-y: auto;
    min-height: 0;
  }

  .metadata-modal-status {
    margin: 0;
    padding: 24px 18px;
    color: var(--text-muted);
    font-size: 13px;
  }

  .metadata-modal-actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    padding: 12px 18px;
    border-top: 1px solid var(--border);
    background: var(--bg-panel);
  }

  .metadata-modal-actions-inline {
    justify-content: flex-start;
    padding: 12px 0 0;
    border-top: 0;
    background: transparent;
  }

  .metadata-modal-error {
    padding: 0 18px 10px;
  }

  .metadata-grid-2 {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px;
  }

  .metadata-field {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
  }

  :global(.metadata-list-field) {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
  }

  :global(.metadata-field-label) {
    color: var(--text);
    font-size: 12px;
    font-weight: 600;
  }

  .metadata-field-hint {
    margin: 0;
    color: var(--text-muted);
    font-size: 11.5px;
    line-height: 1.45;
  }

  :global(.metadata-input) {
    width: 100%;
    box-sizing: border-box;
    padding: 5px 8px;
    border: 1px solid var(--border);
    border-radius: 5px;
    background: var(--bg-panel);
    color: var(--text);
    font: inherit;
    font-size: 13px;
  }

  .metadata-textarea {
    min-height: 52px;
    resize: vertical;
  }

  .metadata-date-row {
    display: flex;
    align-items: center;
    gap: 6px;
    max-width: 300px;
  }

  .metadata-date-input {
    flex: 1;
    min-width: 0;
  }

  :global(.metadata-pill-row) {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
  }

  :global(.metadata-pill) {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 2px 4px 2px 9px;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: var(--bg-panel);
    color: var(--text);
    font-size: 12px;
  }

  :global(.metadata-pill-remove) {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 16px;
    height: 16px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: var(--text-muted);
    line-height: 1;
    cursor: pointer;
  }

  :global(.metadata-pill-remove:hover) {
    background: var(--bg-elevated);
    color: var(--text);
  }

  :global(.metadata-list-input-row) {
    display: flex;
    gap: 6px;
  }

  :global(.metadata-mini-btn) {
    flex: 0 0 auto;
    padding: 3px 9px;
    font-size: 12px;
    line-height: 1.5;
  }

  .metadata-section {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding-top: 14px;
    border-top: 1px solid var(--border);
  }

  .metadata-section-title {
    margin: 0;
    color: var(--text);
    font-size: 13px;
    font-weight: 600;
  }

  .metadata-color-row {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .metadata-swatch {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    padding: 0;
    border: 1px solid var(--border);
    border-radius: 50%;
    background: var(--fm-note-accent, var(--accent));
    cursor: pointer;
  }

  .metadata-swatch:hover {
    border-color: var(--accent);
  }

  .metadata-swatch.selected {
    border-color: var(--accent);
    box-shadow:
      0 0 0 2px var(--bg),
      0 0 0 4px var(--accent);
  }

  .metadata-swatch-none {
    position: relative;
    background: var(--bg-panel);
  }

  .metadata-swatch-slash {
    width: 14px;
    height: 2px;
    border-radius: 1px;
    background: var(--text-muted);
    transform: rotate(-45deg);
  }

  .metadata-icon-toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }

  .metadata-none-btn.selected {
    border-color: var(--accent);
    background: var(--bg-elevated);
    box-shadow: 0 0 0 1px var(--accent);
  }

  .metadata-icon-search {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 6px;
    max-width: 220px;
    padding: 3px 8px;
    border: 1px solid var(--border);
    border-radius: 5px;
    background: var(--bg-panel);
    color: var(--text-muted);
  }

  .metadata-search-glyph :global(svg) {
    display: block;
    width: 13px;
    height: 13px;
  }

  .metadata-icon-filter {
    flex: 1;
    min-width: 0;
    border: 0;
    background: transparent;
    color: var(--text);
    font: inherit;
    font-size: 12.5px;
  }

  .metadata-icon-filter:focus-visible {
    outline: none;
  }

  .metadata-icon-search:focus-within {
    border-color: var(--accent);
    box-shadow: 0 0 0 1px var(--accent);
  }

  .metadata-icon-grid {
    display: grid;
    grid-template-columns: repeat(8, 44px);
    gap: 6px;
    max-height: 152px;
    padding: 2px;
    overflow-y: auto;
  }

  .metadata-icon-option {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 44px;
    padding: 0;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--bg-panel);
    color: var(--text);
    cursor: pointer;
  }

  .metadata-icon-option:hover {
    border-color: var(--accent);
    background: var(--bg-elevated);
  }

  .metadata-icon-option.selected {
    border-color: var(--accent);
    background: var(--bg-elevated);
    color: var(--accent);
    box-shadow: inset 0 0 0 1px var(--accent);
  }

  .metadata-icon-glyph {
    display: inline-flex;
    width: 20px;
    height: 20px;
  }

  .metadata-icon-glyph :global(svg) {
    display: block;
    width: 100%;
    height: 100%;
  }

  .metadata-icon-glyph :global(.file-icon) {
    width: 100%;
    height: 100%;
  }

  .metadata-custom-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }

  .metadata-btn-glyph {
    display: inline-flex;
    align-items: center;
  }

  .metadata-btn-glyph :global(svg) {
    display: block;
    width: 12px;
    height: 12px;
  }

  .metadata-empty {
    margin: 0;
    color: var(--text-muted);
    font-size: 12px;
  }

  .metadata-custom-empty {
    padding: 10px 12px;
    border: 1px dashed var(--border);
    border-radius: 6px;
  }

  .metadata-grid-empty {
    grid-column: 1 / -1;
    padding: 8px 2px;
  }

  .metadata-custom-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .metadata-custom-row {
    display: grid;
    grid-template-columns: minmax(120px, 1fr) minmax(120px, 1.6fr) 30px;
    align-items: center;
    gap: 6px;
  }

  .metadata-custom-hint {
    grid-column: 1 / -1;
  }

  .metadata-custom-remove:hover:not(:disabled) {
    border-color: var(--danger);
    background: var(--bg-elevated);
    color: var(--danger);
  }

  .metadata-boolean-control {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 30px;
    padding: 4px 8px;
    border: 1px solid var(--border);
    border-radius: 5px;
    background: var(--bg-panel);
    color: var(--text);
    font-size: 12.5px;
  }

  :global(.metadata-input:focus-visible),
  :global(.metadata-pill-remove:focus-visible),
  .metadata-swatch:focus-visible,
  .metadata-icon-option:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }

  @media (max-width: 640px) {
    .metadata-grid-2 {
      grid-template-columns: minmax(0, 1fr);
    }

    .metadata-date-row {
      max-width: none;
    }

    .metadata-icon-grid {
      grid-template-columns: repeat(auto-fill, minmax(44px, 1fr));
    }

    .metadata-custom-row {
      grid-template-columns: minmax(0, 1fr) 30px;
    }

    .metadata-custom-row .metadata-boolean-control,
    .metadata-custom-row .metadata-custom-value {
      grid-column: 1 / -1;
    }
  }
</style>
