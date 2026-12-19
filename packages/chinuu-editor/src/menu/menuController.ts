import type { EditorView } from "@codemirror/view";
import { CLASS } from "../core/classes.ts";
import { CHEVRON, iconNode } from "./icons.ts";
import type { MenuItem, MenuSection } from "./types.ts";

/**
 * Owns one editor's menu.
 *
 * Two elements: the rows, and one flyout per section. The flyouts are siblings
 * rather than nested inside their row so they can be positioned `fixed` without
 * inheriting the row's box.
 *
 * Everything is attached to the editor root, following CM6's own convention for
 * popups: the theme rules are prefixed with a class on that root, so an element
 * elsewhere would render unstyled. Being inside the root also means the menu
 * inherits the `--chinuu-*` variables with no copying.
 */
export class MenuController {
  private readonly element: HTMLElement;
  private readonly items = new Map<string, MenuItem>();
  private readonly rows = new Map<string, HTMLElement>();
  private readonly panels = new Map<string, HTMLElement>();
  private readonly sectionItems = new Map<string, readonly MenuItem[]>();
  private openSection: string | null = null;
  private activeRowIndex = -1;
  private activeItemIndex = -1;
  private listening = false;

  /**
   * `mousedown` rather than `click`, and preventDefault so the editor never loses
   * focus: a blurred editor has no selection to format.
   *
   * Attached to the rows container *and* to every flyout. The flyouts are siblings
   * of the container they have to be, to be positioned independently of the
   * rows so listening only on the container meant item clicks were never handled
   * at all. Measured: every one of the three items reported no change.
   */
  private readonly onMouseDown = (event: MouseEvent): void => {
    event.preventDefault();
    const target = event.target as HTMLElement | null;

    const row = target?.closest<HTMLElement>(`.${CLASS.menuRow}`);
    if (row?.dataset.section) {
      this.toggleSection(row.dataset.section);
      return;
    }

    const item = target?.closest<HTMLElement>(`.${CLASS.menuItem}`);
    if (item?.dataset.id) this.activate(item.dataset.id);
  };

  /** Hovering a row opens its submenu, which is what the chevron promises. */
  private readonly onMouseOver = (event: MouseEvent): void => {
    const row = (event.target as HTMLElement | null)?.closest<HTMLElement>(
      `.${CLASS.menuRow}`,
    );
    if (row?.dataset.section) this.showSection(row.dataset.section);
  };

  /**
   * Keyboard contract shared with the application menus: Escape closes,
   * up/down (and j/k) move the selection, Enter activates or opens a row, and
   * Ctrl+W is swallowed so the editor/vim never sees it while the menu is open.
   * Listening on window in the capture phase beats CodeMirror's keymap.
   */
  private readonly onKeydown = (event: KeyboardEvent): void => {
    if (this.element.hidden) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopImmediatePropagation();
      this.hide();
      return;
    }
    if (
      event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      event.key.toLowerCase() === "w"
    ) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const { key } = event;
    if (key === "ArrowDown" || key === "j") {
      event.preventDefault();
      event.stopImmediatePropagation();
      this.moveActive(1);
      return;
    }
    if (key === "ArrowUp" || key === "k") {
      event.preventDefault();
      event.stopImmediatePropagation();
      this.moveActive(-1);
      return;
    }
    if (key === "Enter" || key === "ArrowRight") {
      event.preventDefault();
      event.stopImmediatePropagation();
      this.enterActive(key === "ArrowRight");
      return;
    }
    if (key === "ArrowLeft" && this.openSection !== null) {
      event.preventDefault();
      event.stopImmediatePropagation();
      this.closeSections(true);
    }
  };

  constructor(
    private readonly view: EditorView,
    sections: readonly MenuSection[],
  ) {
    this.element = document.createElement("div");
    this.element.className = CLASS.menu;
    this.element.setAttribute("role", "menu");
    this.element.hidden = true;

    for (const section of sections) {
      if (section.items.length === 0) continue;
      this.element.appendChild(this.buildRow(section));
      // One flyout per section, so each can anchor to its own row.
      this.view.dom.appendChild(this.buildPanel(section));
    }

    this.element.addEventListener("mousedown", this.onMouseDown);
    this.element.addEventListener("mouseover", this.onMouseOver);

    this.view.dom.appendChild(this.element);

    // A fixed-position menu would detach from its target on any scroll.
    window.addEventListener("resize", this.hide);
    this.view.dom.addEventListener("scroll", this.hide, true);
    document.addEventListener("scroll", this.hide, true);
  }

  get isEmpty(): boolean {
    return this.items.size === 0;
  }

  private buildRow(section: MenuSection): HTMLElement {
    const row = document.createElement("button");
    row.type = "button";
    row.className = CLASS.menuRow;
    row.dataset.section = section.id;
    row.setAttribute("role", "menuitem");
    row.setAttribute("aria-haspopup", "true");
    row.setAttribute("aria-expanded", "false");

    if (section.icon) {
      const icon = document.createElement("span");
      icon.className = CLASS.menuIcon;
      icon.appendChild(iconNode(section.icon));
      row.appendChild(icon);
    }

    const label = document.createElement("span");
    label.className = CLASS.menuLabel;
    label.textContent = section.label;
    row.appendChild(label);

    const chevron = document.createElement("span");
    chevron.className = CLASS.menuChevron;
    chevron.appendChild(iconNode(CHEVRON, "1.7"));
    row.appendChild(chevron);

    this.rows.set(section.id, row);
    return row;
  }

  private buildPanel(section: MenuSection): HTMLElement {
    const panel = document.createElement("div");
    panel.className = CLASS.menuSubmenu;
    panel.dataset.section = section.id;
    panel.setAttribute("role", "menu");
    panel.hidden = true;
    panel.addEventListener("mousedown", this.onMouseDown);

    for (const item of section.items) {
      this.items.set(item.id, item);

      const button = document.createElement("button");
      button.type = "button";
      button.className = CLASS.menuItem;
      button.dataset.id = item.id;
      button.setAttribute("role", "menuitem");

      if (item.icon) {
        const icon = document.createElement("span");
        icon.className = CLASS.menuItemIcon;
        icon.appendChild(iconNode(item.icon));
        button.appendChild(icon);
      }

      const label = document.createElement("span");
      label.className = CLASS.menuLabel;
      label.textContent = item.label;
      button.appendChild(label);

      if (item.hint) {
        const hint = document.createElement("span");
        hint.className = CLASS.menuHint;
        hint.textContent = item.hint;
        button.appendChild(hint);
      }

      panel.appendChild(button);
    }

    this.panels.set(section.id, panel);
    this.sectionItems.set(section.id, section.items);
    return panel;
  }

  private rowIds(): string[] {
    return [...this.rows.keys()];
  }

  private setActiveRow(index: number): void {
    this.activeRowIndex = index;
    const ids = this.rowIds();
    for (let i = 0; i < ids.length; i += 1) {
      const row = this.rows.get(ids[i]);
      row?.classList.toggle(CLASS.menuRowActive, i === index);
    }
  }

  private setActiveItem(index: number): void {
    this.activeItemIndex = index;
    const panel = this.openSection ? this.panels.get(this.openSection) : null;
    panel
      ?.querySelectorAll<HTMLElement>(`.${CLASS.menuItem}`)
      .forEach((item, i) => {
        item.classList.toggle(CLASS.menuItemActive, i === index);
      });
  }

  private clearActiveItems(): void {
    for (const panel of this.panels.values()) {
      for (const item of panel.querySelectorAll<HTMLElement>(
        `.${CLASS.menuItem}`,
      )) {
        item.classList.remove(CLASS.menuItemActive);
      }
    }
    this.activeItemIndex = -1;
  }

  private moveActive(delta: 1 | -1): void {
    if (this.openSection !== null) {
      const items = this.sectionItems.get(this.openSection) ?? [];
      if (items.length === 0) return;
      const current = this.activeItemIndex;
      const next =
        current < 0
          ? delta > 0
            ? 0
            : items.length - 1
          : (current + delta + items.length) % items.length;
      this.setActiveItem(next);
      return;
    }
    const ids = this.rowIds();
    if (ids.length === 0) return;
    const current = this.activeRowIndex;
    const next =
      current < 0
        ? delta > 0
          ? 0
          : ids.length - 1
        : (current + delta + ids.length) % ids.length;
    this.setActiveRow(next);
  }

  private enterActive(arrow: boolean): void {
    if (this.openSection !== null) {
      if (arrow) return;
      const items = this.sectionItems.get(this.openSection) ?? [];
      const index = this.activeItemIndex >= 0 ? this.activeItemIndex : 0;
      const item = items[index];
      if (item) this.activate(item.id);
      return;
    }
    const ids = this.rowIds();
    if (ids.length === 0) return;
    const id = ids[this.activeRowIndex >= 0 ? this.activeRowIndex : 0];
    if (id) this.showSection(id, true);
  }

  private showSection(id: string, selectFirst = false): void {
    for (const [key, panel] of this.panels) panel.hidden = key !== id;
    const rowIndex = this.rowIds().indexOf(id);
    this.setActiveRow(rowIndex);
    for (const [key, row] of this.rows) {
      row.setAttribute("aria-expanded", String(key === id));
    }
    this.clearActiveItems();
    this.openSection = id;
    if (selectFirst && (this.sectionItems.get(id)?.length ?? 0) > 0) {
      this.setActiveItem(0);
    }
    this.positionPanel(id);
  }

  private toggleSection(id: string): void {
    if (this.openSection === id) this.closeSections();
    else this.showSection(id);
  }

  private closeSections(keepRow = false): void {
    for (const panel of this.panels.values()) panel.hidden = true;
    for (const row of this.rows.values()) {
      row.setAttribute("aria-expanded", "false");
    }
    this.clearActiveItems();
    this.openSection = null;
    this.setActiveRow(keepRow ? this.activeRowIndex : -1);
  }

  /** Prefers the right of the row, flipping left when it would overflow. */
  private positionPanel(id: string): void {
    const row = this.rows.get(id);
    const panel = this.panels.get(id);
    if (!row || !panel) return;

    panel.style.left = "0px";
    panel.style.top = "0px";
    const rowRect = row.getBoundingClientRect();
    const size = panel.getBoundingClientRect();
    const margin = 8;

    let left = rowRect.right - 2;
    if (left + size.width > window.innerWidth - margin) {
      left = rowRect.left - size.width + 2;
    }
    const top = Math.min(
      Math.max(margin, rowRect.top - 6),
      Math.max(margin, window.innerHeight - size.height - margin),
    );

    panel.style.left = `${Math.max(margin, Math.round(left))}px`;
    panel.style.top = `${Math.round(top)}px`;
  }

  private activate(id: string): void {
    const item = this.items.get(id);
    // Close first: the command may reconfigure the editor, and a stale menu
    // hovering over the result is worse than a flicker.
    this.hide();
    this.view.focus();
    item?.run({ view: this.view });
  }

  openAt(x: number, y: number): void {
    this.element.hidden = false;

    // Clamp after measuring, so a click near an edge still shows the whole menu.
    const margin = 8;
    this.element.style.left = `${x}px`;
    this.element.style.top = `${y}px`;
    const rect = this.element.getBoundingClientRect();
    this.element.style.left = `${Math.max(margin, Math.min(x, window.innerWidth - rect.width - margin))}px`;
    this.element.style.top = `${Math.max(margin, Math.min(y, window.innerHeight - rect.height - margin))}px`;

    // Any open flyout belonged to the previous position.
    this.closeSections();
    this.attachKeydown();
  }

  private attachKeydown(): void {
    if (this.listening) return;
    window.addEventListener("keydown", this.onKeydown, { capture: true });
    this.listening = true;
  }

  private detachKeydown(): void {
    if (!this.listening) return;
    window.removeEventListener("keydown", this.onKeydown, { capture: true });
    this.listening = false;
  }

  hide = (): void => {
    this.element.hidden = true;
    this.detachKeydown();
    this.closeSections();
  };

  destroy(): void {
    this.detachKeydown();
    window.removeEventListener("resize", this.hide);
    this.view.dom.removeEventListener("scroll", this.hide, true);
    document.removeEventListener("scroll", this.hide, true);
    for (const panel of this.panels.values()) panel.remove();
    this.element.remove();
  }
}
