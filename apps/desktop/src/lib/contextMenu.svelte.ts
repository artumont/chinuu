export interface ContextMenuItem {
  readonly id: string;
  readonly label: string;
  /** UI icon id rendered before the label. */
  readonly icon?: string;
  readonly hint?: string;
  readonly danger?: boolean;
  readonly disabled?: boolean;
  readonly separator?: boolean;
  run?: () => void | Promise<void>;
}

class ContextMenuStore {
  open = $state(false);
  x = $state(0);
  y = $state(0);
  items = $state.raw<readonly ContextMenuItem[]>([]);
  anchor: HTMLElement | null = null;
  private returnFocusTarget: HTMLElement | null = null;

  show(event: MouseEvent, items: readonly ContextMenuItem[]): boolean {
    if (items.length === 0) return false;
    event.preventDefault();
    event.stopPropagation();
    this.rememberReturnFocus();
    this.anchor = null;
    this.x = event.clientX;
    this.y = event.clientY;
    this.items = items;
    this.open = true;
    return true;
  }

  showAnchored(
    anchor: HTMLElement,
    items: readonly ContextMenuItem[],
  ): boolean {
    if (items.length === 0) return false;
    this.rememberReturnFocus();
    const rect = anchor.getBoundingClientRect();
    this.anchor = anchor;
    this.x = rect.left;
    this.y = rect.bottom + 2;
    this.items = items;
    this.open = true;
    return true;
  }

  ownsAnchor(target: EventTarget | null): boolean {
    return (
      this.anchor !== null &&
      target instanceof Node &&
      this.anchor.contains(target)
    );
  }

  private rememberReturnFocus() {
    const active = document.activeElement;
    this.returnFocusTarget = active instanceof HTMLElement ? active : null;
  }

  close(options: { restoreFocus?: boolean } = {}) {
    if (!this.open) return;
    this.open = false;
    this.items = [];
    this.anchor = null;
    const target = this.returnFocusTarget;
    this.returnFocusTarget = null;
    if (
      options.restoreFocus !== false &&
      target !== null &&
      target.isConnected
    ) {
      target.focus({ preventScroll: true });
    }
  }
}

export const contextMenu = new ContextMenuStore();

export function openContextMenu(
  event: MouseEvent,
  items: readonly ContextMenuItem[],
): boolean {
  return contextMenu.show(event, items);
}
