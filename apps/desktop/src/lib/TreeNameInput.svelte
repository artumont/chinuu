<script lang="ts">
  import { onMount, tick } from "svelte";

  const {
    initialValue = "",
    placeholder = "",
    ariaLabel,
    onSubmit,
    onCancel,
  }: {
    initialValue?: string;
    placeholder?: string;
    ariaLabel: string;
    onSubmit: (value: string) => void | Promise<void>;
    onCancel: () => void;
  } = $props();

  let input = $state<HTMLInputElement | null>(null);
  let value = $state("");
  let busy = $state(false);

  onMount(() => {
    input?.focus();
    value = initialValue;
    void tick().then(() => input?.select());
  });

  function handleInput(event: Event) {
    const target = event.currentTarget;
    if (target instanceof HTMLInputElement) value = target.value;
  }

  async function submit() {
    if (busy) return;
    busy = true;
    try {
      await onSubmit(value);
    } finally {
      busy = false;
    }
  }

  function handleKeydown(event: KeyboardEvent) {
    event.stopPropagation();
    if (event.key === "Escape") {
      event.preventDefault();
      if (!busy) onCancel();
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      void submit();
    }
  }
</script>

<input
  bind:this={input}
  class="tree-name-input"
  type="text"
  {value}
  {placeholder}
  aria-label={ariaLabel}
  spellcheck="false"
  autocomplete="off"
  oninput={handleInput}
  onkeydown={handleKeydown}
/>
