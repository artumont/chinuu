import type { EditorView } from "@codemirror/view";
import { WidgetType } from "@codemirror/view";
import mermaid from "mermaid";
import { CLASS } from "../../core/classes.ts";
import { themeOf } from "../../theme/currentTheme.ts";
import type { ChinuuTheme } from "../../theme/tokens.ts";
import { mermaidConfigFor } from "./theme.ts";

/** Waits for a burst of source edits to settle before drawing. */
const RENDER_DEBOUNCE_MS = 300;

/**
 * The theme Mermaid's global config was last initialized with.
 *
 * `mermaid.initialize` mutates module-wide config, and two views with different
 * themes share it, so track the applied theme rather than once-per-view: every
 * draw re-initializes whenever its view's theme is not the one currently
 * configured.
 */
let appliedTheme: ChinuuTheme | null = null;

const ensureInitialized = (theme: ChinuuTheme): void => {
  if (appliedTheme === theme) return;
  const config = mermaidConfigFor(theme);
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: "strict",
    theme: config.theme,
    themeVariables: config.themeVariables,
  });
  appliedTheme = theme;
};

/**
 * Parse mermaid's own SVG output into a DOM node.
 *
 * Uses `DOMParser` rather than assigning `innerHTML`, so the package keeps its
 * "no innerHTML" rule. Mermaid strict mode is what sanitises the diagram;
 * parsing the returned string only turns it back into elements.
 */
const svgElement = (source: string): Element => {
  const parsed = new DOMParser().parseFromString(source, "image/svg+xml");
  const root = parsed.documentElement;
  if (
    root.nodeName.toLowerCase() !== "svg" ||
    parsed.querySelector("parsererror")
  ) {
    throw new Error("Mermaid returned invalid SVG");
  }
  return root;
};

interface RenderState {
  readonly view: EditorView;
  readonly source: string;
  timer: ReturnType<typeof setTimeout> | null;
  /** Discards results from draws superseded by a theme refresh. */
  generation: number;
  destroyed: boolean;
}

/**
 * Per-DOM render state.
 *
 * Keyed by the widget element rather than kept on the widget instance because
 * CM6 treats `WidgetType` values as interchangeable: when a rebuilt decoration
 * has an `eq`-equal widget, the live tile swaps to the new instance while the
 * mounted DOM (and its timer) belongs to the discarded one. `destroy` is called
 * on the instance the tile holds, so state on `this` would miss the timer and
 * cancellation flags the new instance never saw.
 */
const states = new WeakMap<HTMLElement, RenderState>();
/** Mounted widget elements per view, so a theme swap can redraw each in place. */
const mountedWidgets = new WeakMap<EditorView, Set<HTMLElement>>();

/** Unique per render so two diagrams on one page cannot share SVG ids. */
let renderCount = 0;

const isStale = (dom: HTMLElement, state: RenderState): boolean =>
  state.destroyed || !dom.isConnected;

const draw = async (dom: HTMLElement, state: RenderState): Promise<void> => {
  if (isStale(dom, state)) return;
  const generation = ++state.generation;

  try {
    ensureInitialized(themeOf(state.view));
    const id = `chinuu-mermaid-${++renderCount}`;
    const result = await mermaid.render(id, state.source);
    if (isStale(dom, state) || state.generation !== generation) return;

    dom.replaceChildren(document.importNode(svgElement(result.svg), true));
    result.bindFunctions?.(dom);
  } catch (error) {
    if (isStale(dom, state) || state.generation !== generation) return;

    const note = document.createElement("div");
    note.className = CLASS.mermaidError;
    const message = error instanceof Error ? error.message : String(error);
    note.textContent = `Mermaid error: ${message}`;
    dom.replaceChildren(note);
  }
};

const scheduleDraw = (
  dom: HTMLElement,
  state: RenderState,
  delay: number,
): void => {
  if (state.timer !== null) clearTimeout(state.timer);
  state.timer = setTimeout(() => {
    state.timer = null;
    if (isStale(dom, state)) return;
    void draw(dom, state);
  }, delay);
};

/**
 * Redraw every mounted diagram for `view` with the view's current theme.
 *
 * The feature's theme watcher calls this after `setTheme` reconfigures the
 * theme facet. A pending debounce is dropped so the swap draws immediately with
 * the new variables; diagrams outside the viewport are not mounted yet, and
 * their `toDOM` reads the new theme when CM6 scrolls them in.
 */
export const refreshMermaidWidgets = (view: EditorView): void => {
  const mounted = mountedWidgets.get(view);
  if (!mounted) return;
  for (const dom of [...mounted]) {
    const state = states.get(dom);
    if (!state || isStale(dom, state)) continue;
    if (state.timer !== null) {
      clearTimeout(state.timer);
      state.timer = null;
    }
    void draw(dom, state);
  }
};

/**
 * Draws a mermaid diagram in place of a `mermaid` fenced code block.
 *
 * Rendering is asynchronous: the widget starts as a placeholder, then fills its
 * own element with the SVG or an error note. It never touches the document, so
 * the block's source stays intact and editable.
 */
export class MermaidWidget extends WidgetType {
  constructor(private readonly source: string) {
    super();
  }

  eq(other: MermaidWidget): boolean {
    return other.source === this.source;
  }

  /** Let clicks through so the caret can enter and reveal the source. */
  ignoreEvent(): boolean {
    return false;
  }

  toDOM(view: EditorView): HTMLElement {
    const dom = document.createElement("div");
    dom.className = CLASS.mermaidBlock;

    const placeholder = document.createElement("div");
    placeholder.className = CLASS.mermaidPlaceholder;
    placeholder.textContent = "Rendering diagram…";
    dom.appendChild(placeholder);

    const state: RenderState = {
      view,
      source: this.source,
      timer: null,
      generation: 0,
      destroyed: false,
    };
    states.set(dom, state);

    let mounted = mountedWidgets.get(view);
    if (!mounted) {
      mounted = new Set();
      mountedWidgets.set(view, mounted);
    }
    mounted.add(dom);

    scheduleDraw(dom, state, RENDER_DEBOUNCE_MS);

    return dom;
  }

  destroy(dom: HTMLElement): void {
    const state = states.get(dom);
    if (!state) return;
    state.destroyed = true;
    if (state.timer !== null) clearTimeout(state.timer);
    state.timer = null;
    const mounted = mountedWidgets.get(state.view);
    mounted?.delete(dom);
    if (mounted && mounted.size === 0) mountedWidgets.delete(state.view);
    states.delete(dom);
  }
}
