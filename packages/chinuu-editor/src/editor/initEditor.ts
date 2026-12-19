import { EditorState, type Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { redo, selectAll, undo } from "@codemirror/commands";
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
import type { MenuItem, MenuSection } from "../menu/types.ts";
import { documentTheme } from "../theme/documentTheme.ts";
import { featureStyles } from "../theme/featureStyles.ts";
import {
  chinuuLight,
  editorTheme,
  themeVariables,
  type ChinuuTheme,
} from "../theme/index.ts";
import {
  createCompartments,
  featureSetOf,
  hostFacetExtensions,
} from "./compartments.ts";
import { interceptExPrompt } from "./exPrompt.ts";
import type { EditorOptions } from "./options.ts";
import { attachTabNavigation } from "./tabNavigation.ts";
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
  /** Build a fresh document state with the editor's current configuration. */
  createState(doc?: string): EditorState;
  /** Swap the live view onto another document state without rebuilding it. */
  setState(state: EditorState): void;
  /** Undo the last history event in the live view. */
  undo(): boolean;
  /** Redo the next history event in the live view. */
  redo(): boolean;
  /** Select the whole document in the live view. */
  selectAll(): void;
  /** Tear down the view and release DOM + listeners. */
  destroy(): void;
}

const ICON_NOTE_METADATA = ["M2.5 3.5h11v9h-11z", "M5.5 6.5h5", "M5.5 9.5h3.5"];

export const initEditor = (
  parent: HTMLElement,
  contents = "",
  options: EditorOptions = {},
): EditorHandle => {
  const compartments = createCompartments();

  let currentFeatures = options.features ?? defaultFeatures;
  let currentFeatureSet = featureSetOf(currentFeatures);
  let currentMode = options.mode ?? "live";
  let currentTheme = options.theme ?? chinuuLight;
  let currentBlinkCursor = options.blinkCursor ?? true;
  let extraMenu: readonly MenuSection[] = options.menu ?? [];

  const configureMetadataItem = (callback: () => void): MenuItem => ({
    id: "configure-note-metadata",
    label: "Configure metadata",
    icon: ICON_NOTE_METADATA,
    run: () => callback(),
  });

  /** Feature sections first, then whatever the embedding app supplied. */
  const buildMenu = () => {
    const sections: MenuSection[] = [
      ...menuSectionsFor(currentFeatures),
      ...extraMenu,
    ];
    const configureMetadata = options.onConfigureMetadata;
    if (!configureMetadata) return contextMenu(sections);

    // Host action lives in the existing Insert section rather than adding
    // another top-level menu row.
    const item = configureMetadataItem(configureMetadata);
    let inserted = false;
    const withAction = sections.map((section) => {
      if (section.id !== "insert") return section;
      inserted = true;
      return { ...section, items: [...section.items, item] };
    });
    if (inserted) return contextMenu(withAction);
    const first = withAction[0];
    if (!first) return contextMenu(withAction);
    return contextMenu([
      { ...first, items: [...first.items, item] },
      ...withAction.slice(1),
    ]);
  };

  const buildExtensions = (): Extension[] => [
    // `vim()` stays first so its keymap outranks everything below it.
    vim(),
    // Capture-phase interceptor: replaces vim's built-in `:` ex prompt.
    interceptExPrompt(options.onExPrompt),
    // Presentation
    compartments.theme.of([
      themeVariables(currentTheme),
      editorTheme.of(currentTheme),
    ]),
    compartments.mode.of(viewModeExtensions(currentMode)),
    documentTheme,
    featureStyles,
    menuTheme,
    EditorView.lineWrapping,
    // Editing behaviour
    ...behaviourExtensions,
    compartments.blink.of(selectionExtensions(currentBlinkCursor)),
    // Mirrors vim's insert state into the editor state, which is what selects
    // line-granular reveal over the default node-granular one.
    vimModeTracking,
    // Markdown semantics and the feature set. All three sit behind compartments
    // so a live view can be replugged without rebuilding the document: a feature
    // can contribute parser support, extensions and decorations.
    compartments.markdown.of(currentFeatureSet.markdown),
    compartments.feature.of(currentFeatureSet.extensions),
    compartments.block.of(currentFeatureSet.blocks),
    compartments.menu.of(buildMenu()),
    ...hostFacetExtensions(options),
    ...(options.onUpdate
      ? [EditorView.updateListener.of(options.onUpdate)]
      : []),
    // Input aids
    ...inputExtensions,
  ];

  const view = new EditorView({
    parent,
    state: EditorState.create({ doc: contents, extensions: buildExtensions() }),
  });

  let detachVimBridge = attachVimBridge(view, options.vimModeCallback);
  const detachTabNavigation = attachTabNavigation(view, options);

  applyModeClass(view, currentMode);

  const createState = (doc = ""): EditorState =>
    EditorState.create({ doc, extensions: buildExtensions() });

  return {
    view,
    getValue: () => view.state.doc.toString(),
    setValue: (doc: string) => {
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: doc },
      });
    },
    setTheme: (theme: ChinuuTheme) => {
      currentTheme = theme;
      view.dispatch({
        effects: compartments.theme.reconfigure([
          themeVariables(theme),
          editorTheme.of(theme),
        ]),
      });
    },
    setFeatures: (next: readonly EditorFeature[]) => {
      currentFeatures = next;
      currentFeatureSet = featureSetOf(next);
      view.dispatch({
        effects: [
          compartments.markdown.reconfigure(currentFeatureSet.markdown),
          compartments.feature.reconfigure(currentFeatureSet.extensions),
          compartments.block.reconfigure(currentFeatureSet.blocks),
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
      currentBlinkCursor = enabled;
      view.dispatch({
        effects: compartments.blink.reconfigure(selectionExtensions(enabled)),
      });
    },
    createState,
    undo: () => undo(view),
    redo: () => redo(view),
    selectAll: () => {
      selectAll(view);
    },
    setState: (state: EditorState) => {
      detachVimBridge();
      view.setState(state);
      detachVimBridge = attachVimBridge(view, options.vimModeCallback);
      applyModeClass(view, currentMode);
      view.dispatch({
        effects: [
          compartments.theme.reconfigure([
            themeVariables(currentTheme),
            editorTheme.of(currentTheme),
          ]),
          compartments.mode.reconfigure(viewModeExtensions(currentMode)),
          compartments.markdown.reconfigure(currentFeatureSet.markdown),
          compartments.feature.reconfigure(currentFeatureSet.extensions),
          compartments.block.reconfigure(currentFeatureSet.blocks),
          compartments.menu.reconfigure(buildMenu()),
          compartments.blink.reconfigure(
            selectionExtensions(currentBlinkCursor),
          ),
        ],
      });
    },
    destroy: () => {
      // Detach first: the handler closes over the caller's callback, and leaving it
      // attached would keep calling into a view that is being torn down.
      detachTabNavigation();
      detachVimBridge();
      view.destroy();
    },
  };
};
