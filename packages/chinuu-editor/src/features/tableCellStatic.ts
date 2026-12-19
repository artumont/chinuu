import type { SyntaxNode } from "@lezer/common";
import { GFM, parser } from "@lezer/markdown";
import type { Extension } from "@codemirror/state";
import { ViewPlugin, type EditorView, type ViewUpdate } from "@codemirror/view";
import { CLASS } from "../core/classes.ts";
import { fileLinkOpener, webLinkOpener } from "./links.ts";
import { mediaParts, plainLinkLabel } from "./shared/media.ts";
import { isFileDestination, isWebDestination } from "./shared/urlSafety.ts";

const cellParser = parser.configure([GFM]);

const SKIPPED_MARKS = new Set([
  "EmphasisMark",
  "StrikethroughMark",
  "CodeMark",
  "LinkMark",
  "URL",
]);

type Container = DocumentFragment | HTMLElement;

const appendChildren = (
  target: Container,
  node: SyntaxNode,
  source: string,
): void => {
  let pos = node.from;
  for (let child = node.firstChild; child; child = child.nextSibling) {
    if (child.from > pos) {
      target.appendChild(
        document.createTextNode(source.slice(pos, child.from)),
      );
    }
    if (!SKIPPED_MARKS.has(child.name)) {
      const rendered = renderNode(child, source);
      if (rendered) target.appendChild(rendered);
    }
    pos = child.to;
  }
  if (pos < node.to) {
    target.appendChild(document.createTextNode(source.slice(pos, node.to)));
  }
};

const wrap = (
  tag: "strong" | "em" | "del" | "code",
  node: SyntaxNode,
  source: string,
): HTMLElement => {
  const element = document.createElement(tag);
  if (tag === "code") element.className = CLASS.inlineCode;
  appendChildren(element, node, source);
  return element;
};

const linkElement = (
  url: string,
  label: string,
  anchorOnly = false,
): HTMLAnchorElement | null => {
  if (!isWebDestination(url) && !isFileDestination(url)) return null;
  const anchor = document.createElement("a");
  anchor.className = CLASS.link;
  anchor.textContent = plainLinkLabel(label);
  anchor.setAttribute("href", url);
  anchor.dataset.chinuuTableLink = "";
  anchor.dataset.chinuuLinkUrl = url;
  if (isWebDestination(url)) {
    anchor.dataset.chinuuLinkKind = "web";
  } else {
    anchor.dataset.chinuuLinkKind = "file";
  }
  if (!anchorOnly && isWebDestination(url)) {
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";
  }
  return anchor;
};

function renderNode(node: SyntaxNode, source: string): Node | null {
  const raw = () => document.createTextNode(source.slice(node.from, node.to));

  switch (node.name) {
    case "Document":
    case "Paragraph": {
      const fragment = document.createDocumentFragment();
      appendChildren(fragment, node, source);
      return fragment;
    }
    case "StrongEmphasis":
      return wrap("strong", node, source);
    case "Emphasis":
      return wrap("em", node, source);
    case "Strikethrough":
      return wrap("del", node, source);
    case "InlineCode":
      return wrap("code", node, source);
    case "Link": {
      const parts = mediaParts(node, source.slice(node.from, node.to));
      if (!parts) return raw();
      return linkElement(parts.url, parts.label) ?? raw();
    }
    case "Autolink": {
      const text = source.slice(node.from, node.to);
      const url =
        text.startsWith("<") && text.endsWith(">") ? text.slice(1, -1) : text;
      return linkElement(url, url, true) ?? raw();
    }
    default: {
      if (!node.firstChild) return raw();
      const fragment = document.createDocumentFragment();
      appendChildren(fragment, node, source);
      return fragment;
    }
  }
}

const renderCell = (source: string): DocumentFragment => {
  const fragment = document.createDocumentFragment();
  if (source.length === 0) return fragment;
  const tree = cellParser.parse(source);
  const rendered = renderNode(tree.topNode, source);
  if (rendered) fragment.appendChild(rendered);
  return fragment;
};

const CELL_CONTENT_ATTR = "data-chinuu-cell-content";

const enhanceCell = (cell: HTMLElement): void => {
  if (cell.querySelector(`[${CELL_CONTENT_ATTR}]`) !== null) return;
  const children = [...cell.childNodes];
  const first = children[0];
  const last = children[children.length - 1];
  const hasSvelteAnchors =
    children.length >= 2 &&
    first?.nodeType === Node.COMMENT_NODE &&
    last?.nodeType === Node.TEXT_NODE &&
    (last as Text).data.length === 0;
  const contentNodes = hasSvelteAnchors ? children.slice(1, -1) : children;
  if (contentNodes.length === 0) return;

  const source = contentNodes.map((node) => node.textContent ?? "").join("");
  if (source.length === 0) return;

  const wrapper = document.createElement("span");
  wrapper.setAttribute(CELL_CONTENT_ATTR, "");
  wrapper.style.display = "contents";
  wrapper.appendChild(renderCell(source));

  if (hasSvelteAnchors && last) {
    for (const node of contentNodes) node.remove();
    cell.insertBefore(wrapper, last);
  } else {
    cell.replaceChildren(wrapper);
  }
};

const staticCellPlugin = ViewPlugin.fromClass(
  class {
    private readonly view: EditorView;
    private observer: MutationObserver;
    private scheduled = false;

    private readonly suppressLinkPointer = (event: Event) => {
      if (!(event instanceof MouseEvent) || event.button > 1) return;
      if (!this.linkAnchor(event.target)) return;
      event.stopPropagation();
      if (event.type === "mousedown") event.preventDefault();
    };

    private readonly activateLink = (event: Event) => {
      if (!(event instanceof MouseEvent)) return;
      if (event.button !== 0 && event.button !== 1) return;
      const anchor = this.linkAnchor(event.target);
      if (!anchor) return;
      const url = anchor.dataset.chinuuLinkUrl;
      if (!url) return;
      const opener =
        anchor.dataset.chinuuLinkKind === "web"
          ? this.view.state.facet(webLinkOpener)
          : this.view.state.facet(fileLinkOpener);
      if (!opener) return;
      event.preventDefault();
      event.stopPropagation();
      opener(url);
    };

    constructor(view: EditorView) {
      this.view = view;
      this.observer = new MutationObserver(() => this.schedule());
      this.observer.observe(view.dom, {
        childList: true,
        subtree: true,
        characterData: true,
      });
      view.dom.addEventListener("pointerdown", this.suppressLinkPointer, true);
      view.dom.addEventListener("mousedown", this.suppressLinkPointer, true);
      view.dom.addEventListener("click", this.activateLink, true);
      view.dom.addEventListener("auxclick", this.activateLink, true);
      this.schedule();
    }

    update(update: ViewUpdate) {
      if (update.docChanged || update.viewportChanged) this.schedule();
    }

    destroy() {
      this.observer.disconnect();
      this.view.dom.removeEventListener(
        "pointerdown",
        this.suppressLinkPointer,
        true,
      );
      this.view.dom.removeEventListener(
        "mousedown",
        this.suppressLinkPointer,
        true,
      );
      this.view.dom.removeEventListener("click", this.activateLink, true);
      this.view.dom.removeEventListener("auxclick", this.activateLink, true);
    }

    private linkAnchor(target: EventTarget | null): HTMLAnchorElement | null {
      if (!(target instanceof Element)) return null;
      const anchor = target.closest<HTMLAnchorElement>(
        "a[data-chinuu-table-link]",
      );
      if (!anchor || anchor.closest(".tbl-table-widget") === null) return null;
      return anchor;
    }

    private schedule() {
      if (this.scheduled) return;
      this.scheduled = true;
      queueMicrotask(() => {
        this.scheduled = false;
        for (const cell of this.view.dom.querySelectorAll<HTMLElement>(
          ".tbl-cell-view",
        )) {
          enhanceCell(cell);
        }
      });
    }
  },
);

export const staticTableCellFormatting: Extension = staticCellPlugin;
