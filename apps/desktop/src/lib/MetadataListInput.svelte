<script lang="ts">
  const {
    label,
    values,
    placeholder = "",
    onChange,
  }: {
    label: string;
    values: readonly string[];
    placeholder?: string;
    onChange: (values: string[]) => void;
  } = $props();

  let draft = $state("");

  function commitDraft(): void {
    const additions = draft
      .split(/[,\r\n]+/)
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
    if (additions.length === 0) {
      draft = "";
      return;
    }
    const next = [...values];
    for (const item of additions) {
      if (!next.includes(item)) next.push(item);
    }
    onChange(next);
    draft = "";
  }

  function handleKeydown(event: KeyboardEvent): void {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      commitDraft();
      return;
    }
    if (event.key === "Backspace" && draft.length === 0 && values.length > 0) {
      onChange(values.slice(0, -1));
    }
  }

  function removeAt(index: number): void {
    onChange(values.filter((_, itemIndex) => itemIndex !== index));
  }
</script>

<div class="metadata-list-field">
  <span class="metadata-field-label">{label}</span>
  <div class="metadata-pill-row">
    {#each values as value, index (value)}
      <span class="metadata-pill">
        <span>{value}</span>
        <button
          type="button"
          class="metadata-pill-remove"
          title={`Remove ${value}`}
          aria-label={`Remove ${value}`}
          onclick={() => removeAt(index)}
        >
          ×
        </button>
      </span>
    {/each}
  </div>
  <div class="metadata-list-input-row">
    <input
      type="text"
      class="metadata-input"
      value={draft}
      {placeholder}
      aria-label={label}
      autocomplete="off"
      spellcheck="false"
      oninput={(event) => (draft = event.currentTarget.value)}
      onkeydown={handleKeydown}
      onblur={commitDraft}
    />
    <button
      type="button"
      class="btn metadata-mini-btn"
      title={`Add to ${label}`}
      onclick={commitDraft}
    >
      Add
    </button>
  </div>
</div>
