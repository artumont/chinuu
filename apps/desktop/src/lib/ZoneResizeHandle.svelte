<script lang="ts">
  import { onDestroy } from "svelte";
  import {
    layout,
    MIN_SIDE_ZONE_WIDTH,
    type SideZoneId,
  } from "./layout.svelte.ts";

  const {
    zoneId,
    onHandleFocus,
  }: {
    zoneId: SideZoneId;
    onHandleFocus: () => void;
  } = $props();

  let handle = $state<HTMLDivElement | null>(null);
  let dragging = $state(false);
  let activePointerId: number | null = null;
  let startX = 0;
  let startWidth = 0;

  const currentWidth = $derived(layout.getZoneWidth(zoneId));
  const maxWidth = $derived(layout.maxSideZoneWidth());

  function setResizingClass(active: boolean) {
    document.documentElement.classList.toggle("resizing-column", active);
  }

  function endResize() {
    if (!dragging) return;
    dragging = false;
    const pointerId = activePointerId;
    activePointerId = null;
    if (handle && pointerId !== null && handle.hasPointerCapture(pointerId)) {
      handle.releasePointerCapture(pointerId);
    }
    setResizingClass(false);
  }

  function handlePointerDown(event: PointerEvent) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (activePointerId !== null) return;
    const target = event.currentTarget;
    if (!(target instanceof HTMLDivElement)) return;
    handle = target;
    target.focus({ preventScroll: true });
    target.setPointerCapture(event.pointerId);
    activePointerId = event.pointerId;
    startX = event.clientX;
    startWidth = layout.getZoneWidth(zoneId);
    dragging = true;
    setResizingClass(true);
  }

  function handlePointerMove(event: PointerEvent) {
    if (!dragging || event.pointerId !== activePointerId) return;
    const delta = event.clientX - startX;
    const width = startWidth + (zoneId === "left" ? delta : -delta);
    layout.setZoneWidth(zoneId, width);
  }

  function handlePointerUp(event: PointerEvent) {
    if (event.pointerId !== activePointerId) return;
    endResize();
  }

  function handleLostPointerCapture() {
    endResize();
  }

  function handleDoubleClick() {
    layout.resetZoneWidth(zoneId);
  }

  onDestroy(() => setResizingClass(false));
</script>

<!-- Arrow keys live in App.svelte's window handler so the Ctrl+W prefix wins first. -->
<!-- A focusable separator is the WAI-ARIA window splitter pattern. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
  bind:this={handle}
  class="zone-resize-handle"
  class:dragging
  role="separator"
  aria-orientation="vertical"
  aria-label={`Resize ${zoneId} panel`}
  aria-valuemin={MIN_SIDE_ZONE_WIDTH}
  aria-valuemax={maxWidth}
  aria-valuenow={currentWidth}
  data-resize-zone={zoneId}
  tabindex="0"
  onfocus={onHandleFocus}
  onpointerdown={handlePointerDown}
  onpointermove={handlePointerMove}
  onpointerup={handlePointerUp}
  onpointercancel={handlePointerUp}
  onlostpointercapture={handleLostPointerCapture}
  ondblclick={handleDoubleClick}
></div>
