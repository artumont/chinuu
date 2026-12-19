<script lang="ts">
  import {
    layout,
    type PanelHandle,
    type PanelRegistration,
  } from "./layout.svelte.ts";

  const {
    panel,
    panelProps,
  }: {
    panel: PanelRegistration;
    panelProps: Record<string, unknown>;
  } = $props();

  let instance = $state<unknown>(null);
  const PanelComponent = $derived(panel.component);

  $effect(() => {
    // SAFETY: registered panel components expose a PanelHandle via bind:this; the registry contract is checked by the host.
    layout.setPanelHandle(panel.id, instance as PanelHandle | null);
    return () => layout.setPanelHandle(panel.id, null);
  });
</script>

<PanelComponent {...panelProps} bind:this={instance} />
