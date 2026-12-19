import type { Component } from "svelte";
import {
  config,
  persistLayoutConfig,
  type LayoutConfig,
} from "./config.svelte.ts";

export type ZoneId = "left" | "main" | "right";
export type SideZoneId = "left" | "right";

export const ZONE_IDS: readonly ZoneId[] = ["left", "main", "right"];
export const SIDE_ZONE_IDS: readonly SideZoneId[] = ["left", "right"];
export const DEFAULT_ZONE_ID: ZoneId = "left";

export const DEFAULT_SIDE_ZONE_WIDTH = 240;
export const MIN_SIDE_ZONE_WIDTH = 180;
export const SIDE_ZONE_MAX_WIDTH_RATIO = 0.4;
export const SIDE_ZONE_KEYBOARD_STEP = 16;

export interface PanelRegistration {
  id: string;
  title: string;
  component: Component<Record<string, unknown>, PanelHandle>;
  iconId: string;
}

export interface PanelHandle {
  focus?: () => void;
  readonly startNewNote?: () => void;
  readonly startNewNoteIn?: (dir: string) => void;
  readonly startRename?: (path: string) => void;
  readonly showHelp?: () => void;
  select?: (index: number) => void;
  selectNext?: () => void;
  selectPrevious?: () => void;
  selectFirst?: () => void;
  selectLast?: () => void;
  enterSelection?: () => void;
  collapseSelection?: () => void;
  expandSelection?: () => void;
  handleKey?: (event: KeyboardEvent) => boolean;
}

export interface ZoneState {
  id: ZoneId;
  panels: string[];
  activePanelId: string | null;
}

function createEmptyZones(): ZoneState[] {
  return ZONE_IDS.map((id) => ({ id, panels: [], activePanelId: null }));
}

function createDefaultSideZoneWidths(): Record<SideZoneId, number> {
  return {
    left: DEFAULT_SIDE_ZONE_WIDTH,
    right: DEFAULT_SIDE_ZONE_WIDTH,
  };
}

function currentWindowWidth(): number {
  return typeof window === "undefined" ? 0 : window.innerWidth;
}

function maxSideZoneWidthFor(windowWidth: number): number {
  return Math.max(
    MIN_SIDE_ZONE_WIDTH,
    Math.floor(windowWidth * SIDE_ZONE_MAX_WIDTH_RATIO),
  );
}

/** Clamp a width so a stored or dragged value cannot outgrow the window. */
export function clampSideZoneWidth(
  width: number,
  windowWidth: number = currentWindowWidth(),
): number {
  if (!Number.isFinite(width)) return DEFAULT_SIDE_ZONE_WIDTH;
  const max = maxSideZoneWidthFor(windowWidth);
  return Math.max(MIN_SIDE_ZONE_WIDTH, Math.min(Math.round(width), max));
}

function isSideZone(id: ZoneId): id is SideZoneId {
  return id === "left" || id === "right";
}

class LayoutStore {
  registry = $state.raw<PanelRegistration[]>([]);
  zones = $state<ZoneState[]>(createEmptyZones());
  hiddenPanels = $state<Record<string, ZoneId>>({});
  sideZoneWidths = $state<Record<SideZoneId, number>>(
    createDefaultSideZoneWidths(),
  );
  draggingPanelId = $state<string | null>(null);
  dragOverZoneId = $state<ZoneId | null>(null);
  private handles: Record<string, PanelHandle | null> = {};
  private initialized = false;

  register(panel: PanelRegistration) {
    if (this.registry.some((registered) => registered.id === panel.id)) return;
    this.registry = [...this.registry, panel];
    if (this.initialized) {
      if (this.hiddenPanels[panel.id] !== undefined) {
        for (const zone of this.zones) {
          if (zone.panels.includes(panel.id)) {
            this.removeFromZone(zone, panel.id);
          }
        }
      } else {
        const zone = this.zones.find((item) => item.id === DEFAULT_ZONE_ID);
        if (zone && !zone.panels.includes(panel.id)) {
          zone.panels.push(panel.id);
          if (zone.activePanelId === null) zone.activePanelId = panel.id;
        }
      }
      this.persist();
    }
  }

  restore() {
    this.initialized = true;
    this.applyConfigLayout();
  }

  /** Re-read the effective config's layout into live store state. */
  applyConfigLayout() {
    const layoutConfig: LayoutConfig = config.layout;
    const zones = createEmptyZones();
    const hidden: Record<string, ZoneId> = {};
    const widths = createDefaultSideZoneWidths();
    const registeredIds = this.registry.map((panel) => panel.id);
    const assigned: string[] = [];
    const storedActive: Partial<Record<ZoneId, string | null>> = {};

    for (const zoneId of SIDE_ZONE_IDS) {
      const zone = zones.find((item) => item.id === zoneId);
      if (!zone) continue;
      storedActive[zoneId] = layoutConfig.activePanels[zoneId] ?? null;
      for (const panelId of layoutConfig.zones[zoneId]) {
        if (!registeredIds.includes(panelId) || assigned.includes(panelId)) {
          continue;
        }
        zone.panels.push(panelId);
        assigned.push(panelId);
      }
    }

    for (const [panelId, zoneId] of Object.entries(layoutConfig.hiddenPanels)) {
      if (!registeredIds.includes(panelId) || assigned.includes(panelId)) {
        continue;
      }
      hidden[panelId] = isSideZone(zoneId) ? zoneId : DEFAULT_ZONE_ID;
      assigned.push(panelId);
    }

    for (const zoneId of SIDE_ZONE_IDS) {
      widths[zoneId] = clampSideZoneWidth(layoutConfig.widths[zoneId]);
    }

    for (const panel of this.registry) {
      if (assigned.includes(panel.id)) continue;
      const zone = zones.find((item) => item.id === DEFAULT_ZONE_ID);
      if (!zone) continue;
      zone.panels.push(panel.id);
      assigned.push(panel.id);
    }

    for (const zone of zones) {
      const stored = storedActive[zone.id] ?? null;
      zone.activePanelId =
        stored !== null && zone.panels.includes(stored)
          ? stored
          : (zone.panels[0] ?? null);
    }

    this.zones = zones;
    this.hiddenPanels = hidden;
    this.sideZoneWidths = widths;
  }

  get panels(): PanelRegistration[] {
    return this.registry;
  }

  getPanel(panelId: string): PanelRegistration | undefined {
    return this.registry.find((panel) => panel.id === panelId);
  }

  isPanelVisible(panelId: string): boolean {
    return (
      this.hiddenPanels[panelId] === undefined &&
      this.zoneForPanel(panelId) !== undefined
    );
  }

  zoneForPanel(panelId: string): ZoneState | undefined {
    return this.zones.find(
      (zone) => isSideZone(zone.id) && zone.panels.includes(panelId),
    );
  }

  isZoneEmpty(zoneId: ZoneId): boolean {
    const zone = this.zones.find((item) => item.id === zoneId);
    return !zone || zone.panels.length === 0;
  }

  shouldRenderZone(zoneId: ZoneId): boolean {
    return !this.isZoneEmpty(zoneId) || this.draggingPanelId !== null;
  }

  maxSideZoneWidth(): number {
    return maxSideZoneWidthFor(currentWindowWidth());
  }

  getZoneWidth(zoneId: ZoneId): number {
    if (!isSideZone(zoneId)) return 0;
    return clampSideZoneWidth(this.sideZoneWidths[zoneId]);
  }

  setZoneWidth(zoneId: ZoneId, width: number) {
    if (!isSideZone(zoneId)) return;
    const next = clampSideZoneWidth(width);
    if (this.sideZoneWidths[zoneId] === next) return;
    this.sideZoneWidths = { ...this.sideZoneWidths, [zoneId]: next };
    this.persist();
  }

  resetZoneWidth(zoneId: ZoneId) {
    this.setZoneWidth(zoneId, DEFAULT_SIDE_ZONE_WIDTH);
  }

  clampSideZoneWidths() {
    let next: Record<SideZoneId, number> | null = null;
    for (const zoneId of SIDE_ZONE_IDS) {
      const clamped = clampSideZoneWidth(this.sideZoneWidths[zoneId]);
      if (clamped !== this.sideZoneWidths[zoneId]) {
        next ??= { ...this.sideZoneWidths };
        next[zoneId] = clamped;
      }
    }
    if (next === null) return;
    this.sideZoneWidths = next;
    this.persist();
  }

  firstSidePanelId(): string | null {
    for (const zone of this.zones) {
      if (!isSideZone(zone.id)) continue;
      const panelId = zone.activePanelId ?? zone.panels[0];
      if (panelId) return panelId;
    }
    return null;
  }

  setActivePanel(zoneId: ZoneId, panelId: string) {
    if (!isSideZone(zoneId)) return;
    const zone = this.zones.find((item) => item.id === zoneId);
    if (!zone || !zone.panels.includes(panelId)) return;
    if (zone.activePanelId === panelId) return;
    zone.activePanelId = panelId;
    this.persist();
  }

  togglePanelVisibility(panelId: string) {
    this.setPanelVisible(panelId, !this.isPanelVisible(panelId));
  }

  setPanelVisible(panelId: string, visible: boolean) {
    if (!this.getPanel(panelId)) return;
    const currentlyVisible = this.isPanelVisible(panelId);
    if (currentlyVisible === visible) return;
    if (!visible) {
      const zone = this.zoneForPanel(panelId);
      if (zone) this.removeFromZone(zone, panelId);
      this.hiddenPanels = {
        ...this.hiddenPanels,
        [panelId]: zone?.id ?? DEFAULT_ZONE_ID,
      };
    } else {
      const hiddenZoneId = this.hiddenPanels[panelId];
      const targetZoneId = isSideZone(hiddenZoneId)
        ? hiddenZoneId
        : DEFAULT_ZONE_ID;
      const zone = this.zones.find((item) => item.id === targetZoneId);
      if (!zone) return;
      const remaining = { ...this.hiddenPanels };
      delete remaining[panelId];
      this.hiddenPanels = remaining;
      if (!zone.panels.includes(panelId)) zone.panels.push(panelId);
      zone.activePanelId = panelId;
    }
    this.persist();
  }

  setPanelZone(panelId: string, zoneId: ZoneId) {
    if (!isSideZone(zoneId) || !this.getPanel(panelId)) return;
    if (this.hiddenPanels[panelId] !== undefined) {
      this.hiddenPanels = { ...this.hiddenPanels, [panelId]: zoneId };
      this.persist();
      return;
    }
    const fromZone = this.zoneForPanel(panelId);
    if (!fromZone || fromZone.id === zoneId) return;
    const toZone = this.zones.find((item) => item.id === zoneId);
    if (!toZone) return;
    this.movePanel(panelId, zoneId, toZone.panels.length);
  }

  movePanelOrder(panelId: string, delta: -1 | 1) {
    const zone = this.zoneForPanel(panelId);
    if (!zone) return;
    const index = zone.panels.indexOf(panelId);
    const nextIndex = index + delta;
    if (index < 0 || nextIndex < 0 || nextIndex >= zone.panels.length) return;
    const [moved] = zone.panels.splice(index, 1);
    zone.panels.splice(nextIndex, 0, moved);
    this.persist();
  }

  movePanel(panelId: string, toZoneId: ZoneId, insertIndex: number) {
    if (!isSideZone(toZoneId)) return;
    const fromZone = this.zoneForPanel(panelId);
    if (!fromZone) return;
    const toZone = this.zones.find((item) => item.id === toZoneId);
    if (!toZone) return;

    if (fromZone === toZone) {
      const fromIndex = fromZone.panels.indexOf(panelId);
      fromZone.panels.splice(fromIndex, 1);
      const adjusted = fromIndex < insertIndex ? insertIndex - 1 : insertIndex;
      const clamped = Math.max(0, Math.min(adjusted, fromZone.panels.length));
      fromZone.panels.splice(clamped, 0, panelId);
      fromZone.activePanelId = panelId;
    } else {
      this.removeFromZone(fromZone, panelId);
      const clamped = Math.max(0, Math.min(insertIndex, toZone.panels.length));
      toZone.panels.splice(clamped, 0, panelId);
      toZone.activePanelId = panelId;
    }
    this.persist();
  }

  startPanelDrag(panelId: string) {
    this.draggingPanelId = panelId;
  }

  setDragOverZone(zoneId: ZoneId | null) {
    this.dragOverZoneId = zoneId;
  }

  endPanelDrag() {
    this.draggingPanelId = null;
    this.dragOverZoneId = null;
  }

  setPanelHandle(panelId: string, handle: PanelHandle | null) {
    if (handle) {
      this.handles[panelId] = handle;
    } else {
      delete this.handles[panelId];
    }
  }

  getPanelHandle(panelId: string): PanelHandle | null {
    return this.handles[panelId] ?? null;
  }

  private removeFromZone(zone: ZoneState, panelId: string) {
    const index = zone.panels.indexOf(panelId);
    if (index === -1) return;
    zone.panels.splice(index, 1);
    if (zone.activePanelId === panelId) {
      zone.activePanelId = zone.panels[index] ?? zone.panels[index - 1] ?? null;
    }
  }

  private persist() {
    const zones = {
      left: this.zones.find((zone) => zone.id === "left")?.panels.slice() ?? [],
      right:
        this.zones.find((zone) => zone.id === "right")?.panels.slice() ?? [],
    };
    const hiddenPanels: Record<string, SideZoneId> = {};
    for (const [panelId, zoneId] of Object.entries(this.hiddenPanels)) {
      if (zoneId === "left" || zoneId === "right") {
        hiddenPanels[panelId] = zoneId;
      }
    }
    const snapshot: LayoutConfig = {
      zones,
      hiddenPanels,
      activePanels: {
        left:
          this.zones.find((zone) => zone.id === "left")?.activePanelId ?? null,
        right:
          this.zones.find((zone) => zone.id === "right")?.activePanelId ?? null,
      },
      widths: { ...this.sideZoneWidths },
    };
    persistLayoutConfig(snapshot);
  }
}

export const layout = new LayoutStore();

export function registerPanel<Props extends object>(panel: {
  id: string;
  title: string;
  component: Component<Props>;
  iconId: string;
}) {
  layout.register({
    id: panel.id,
    title: panel.title,
    // SAFETY: concrete panel props are supplied by the panel host; registration erases Props but keeps the handle shape.
    component: panel.component as unknown as Component<
      Record<string, unknown>,
      PanelHandle
    >,
    iconId: panel.iconId,
  });
}
