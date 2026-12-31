<script lang="ts">
  import type { WhichKeyState } from "./keybindingOverlay";

  const { pending }: { pending: WhichKeyState | null } = $props();
</script>

{#if pending !== null && pending.options.length > 0}
  <div
    class="which-key-overlay"
    role="status"
    aria-live="polite"
    aria-label="Available key chords"
  >
    <div class="which-key-header">
      <span class="which-key-prefix-label">Pending</span>
      <kbd class="which-key-prefix">{pending.prefix}</kbd>
      <span class="which-key-cancel-hint">Esc cancels</span>
    </div>
    <ul class="which-key-list">
      {#each pending.options as entry (`${entry.key}\u0000${entry.command}`)}
        <li class="which-key-item">
          <kbd class="which-key-key">{entry.key}</kbd>
          <span class="which-key-command">{entry.command}</span>
          {#if entry.description}
            <span class="which-key-description">{entry.description}</span>
          {/if}
        </li>
      {/each}
    </ul>
  </div>
{/if}
