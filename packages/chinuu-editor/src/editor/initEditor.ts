import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { vim } from "@replit/codemirror-vim";
import {
  behaviourExtensions,
  inputExtensions,
  selectionExtensions,
} from "../core/extensions.ts";
import { applyModeClass } from "../core/viewMode/modeClass.ts";
import {
  viewModeExtensions,
  type ViewMode,
} from "../core/viewMode/viewMode.ts";
import { vimModeTracking } from "../core/viewMode/vimInsert.ts";
import { defaultFeatures, menuSectionsFor } from "../features/index.ts";
import type { EditorFeature } from "../features/types.ts";
import { contextMenu } from "../menu/contextMenu.ts";
import { menuTheme } from "../menu/menuTheme.ts";
import type { MenuSection } from "../menu/types.ts";
import { documentTheme } from "../theme/documentTheme.ts";
import { featureStyles } from "../theme/featureStyles.ts";
import {
  chinuuLight,
  themeVariables,
  type ChinuuTheme,
} from "../theme/index.ts";
import {
  createCompartments,
  featureSetOf,
  hostFacetExtensions,
} from "./compartments.ts";
import type { EditorOptions } from "./options.ts";
import { attachVimBridge } from "./vimBridge.ts";

export interface EditorHandle {
  /** Underlying CM6 view, for widgets and file wiring. */
  readonly view: EditorView;
  /** Current document text. */
  getValue(): string;
  /** Replace the whole document, e.g. when opening another note. */
  setValue(doc: string): void;
  /** Swap the colour theme on the live view, without rebuilding the document. */
  setTheme(theme: ChinuuTheme): void;
  /** Replug the feature set on the live view. */
  setFeatures(features: readonly EditorFeature[]): void;
  /** Replace the extra menu sections supplied through `EditorOptions.menu`. */
  setMenu(sections: readonly MenuSection[]): void;
  /** Switch between live and reading presentation. */
  setMode(mode: ViewMode): void;
  /** Turn caret blinking on or off. */
  setCursorBlink(enabled: boolean): void;
  /** Tear down the view and release DOM + listeners. */
  destroy(): void;
}

export const initEditor = (
  parent: HTMLElement,
  contents = "",
  options: EditorOptions = {},
): EditorHandle => {
  const compartments = createCompartments();

  let currentFeatures = options.features ?? defaultFeatures;
  let currentMode = options.mode ?? "live";
  let extraMenu: readonly MenuSection[] = options.menu ?? [];

  /** Feature sections first, then whatever the embedding app supplied. */
  const buildMenu = () =>
    contextMenu([...menuSectionsFor(currentFeatures), ...extraMenu]);

  const initialFeatureSet = featureSetOf(currentFeatures);

  const extensions = [
    // `vim()` stays first so its keymap outranks everything below it.
    vim(),
    // Presentation
    compartments.theme.of(themeVariables(options.theme ?? chinuuLight)),
    compartments.mode.of(viewModeExtensions(currentMode)),
    documentTheme,
    featureStyles,
    menuTheme,
    EditorView.lineWrapping,
    // Editing behaviour
    ...behaviourExtensions,
    compartments.blink.of(selectionExtensions(options.blinkCursor ?? true)),
    // Mirrors vim's insert state into the editor state, which is what selects
    // line-granular reveal over the default node-granular one.
    vimModeTracking,
    // Markdown semantics and the feature set. All three sit behind compartments
    // so a live view can be replugged without rebuilding the document: a feature
    // can contribute parser support, extensions and decorations.
    compartments.markdown.of(initialFeatureSet.markdown),
    compartments.feature.of(initialFeatureSet.extensions),
    compartments.block.of(initialFeatureSet.blocks),
    compartments.menu.of(buildMenu()),
    ...hostFacetExtensions(options),
    // Input aids
    ...inputExtensions,
  ];

  const view = new EditorView({
    parent,
    state: EditorState.create({ doc: contents, extensions }),
  });

  const detachVimBridge = attachVimBridge(view, options.vimModeCallback);

  applyModeClass(view, currentMode);

  return {
    view,
    getValue: () => view.state.doc.toString(),
    setValue: (doc: string) => {
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: doc },
      });
    },
    setTheme: (theme: ChinuuTheme) => {
      view.dispatch({
        effects: compartments.theme.reconfigure(themeVariables(theme)),
      });
    },
    setFeatures: (next: readonly EditorFeature[]) => {
      currentFeatures = next;
      const nextFeatureSet = featureSetOf(next);
      view.dispatch({
        effects: [
          compartments.markdown.reconfigure(nextFeatureSet.markdown),
          compartments.feature.reconfigure(nextFeatureSet.extensions),
          compartments.block.reconfigure(nextFeatureSet.blocks),
          compartments.menu.reconfigure(buildMenu()),
        ],
      });
    },
    setMenu: (sections: readonly MenuSection[]) => {
      extraMenu = sections;
      view.dispatch({
        effects: compartments.menu.reconfigure(buildMenu()),
      });
    },
    setMode: (mode: ViewMode) => {
      currentMode = mode;
      applyModeClass(view, mode);
      view.dispatch({
        // Only the mode compartment changes. The feature set contributes the same
        // extensions in either mode, so there is nothing else to rebuild.
        effects: [compartments.mode.reconfigure(viewModeExtensions(mode))],
      });
    },
    setCursorBlink: (enabled: boolean) => {
      view.dispatch({
        effects: compartments.blink.reconfigure(selectionExtensions(enabled)),
      });
    },
    destroy: () => {
      // Detach first: the handler closes over the caller's callback, and leaving it
      // attached would keep calling into a view that is being torn down.
      detachVimBridge();
      view.destroy();
    },
  };
};
