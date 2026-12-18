import { syntaxTree } from "@codemirror/language";
import { Facet, type EditorState } from "@codemirror/state";
import type { SyntaxNode } from "@lezer/common";
import { isSafeResolvedHref } from "./urlSafety.ts";

/** A facet holding at most one host-supplied value, or `null` when none was given. */
export const optionalFacet = <T>(): Facet<T, T | null> =>
  Facet.define<T, T | null>({
    combine: (values) => values[0] ?? null,
  });

/**
 * The first syntax node named `name` whose span covers `pos`.
 *
 * A scan over the tree rather than `resolveInner`, because a replaced range has
 * no DOM inside it and `posAtDOM` can report either edge of the widget; checking
 * containment handles both.
 */
export const nodeAtPos = (
  state: EditorState,
  name: string,
  pos: number,
): SyntaxNode | null => {
  let found: SyntaxNode | null = null;

  syntaxTree(state).iterate({
    enter(node) {
      if (found || node.name !== name) return;
      if (pos < node.from || pos > node.to) return;
      found = node.node;
    },
  });

  return found;
};

export interface AnchorOptions {
  readonly className: string;
  readonly label: string;
  /** Resolved `href`, or `null` when the host supplied none. Checked before use. */
  readonly href: string | null;
  /** Press handler; wired to both click and middle-click. */
  readonly activate?: (event: MouseEvent) => void;
  /** Whether an anchor without an `href` still gets a tab stop and link role. */
  readonly focusable: boolean;
}

/**
 * Builds the `<a>` standing in for a resolved link.
 *
 * Shared by file links and wiki links: both take a host-resolved `href` that is
 * safety-checked before it is used, both open through an optional host callback,
 * and both need to stay reachable by keyboard when the host supplies no `href`.
 */
export const anchorElement = ({
  className,
  label,
  href,
  activate,
  focusable,
}: AnchorOptions): HTMLAnchorElement => {
  const anchor = document.createElement("a");
  anchor.className = className;
  anchor.textContent = label;

  if (href && isSafeResolvedHref(href)) {
    anchor.href = href;
    anchor.rel = "noopener noreferrer";
  }

  if (activate) {
    anchor.addEventListener("click", activate);
    // Middle-click and ctrl-click dispatch `auxclick`, and would otherwise start
    // a navigation CM6 never sees.
    anchor.addEventListener("auxclick", activate);
  }

  // An anchor without an `href` is neither focusable nor announced as a link,
  // so an app-owned one states both for itself.
  if (focusable && !anchor.hasAttribute("href")) {
    anchor.tabIndex = 0;
    anchor.setAttribute("role", "link");
  }

  return anchor;
};
