import { EditorState, Facet, type Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";

/**
 * How the document is presented.
 *
 * - `live` the default. Markdown renders in place, and constructs reveal their
 *   source when the caret is inside them.
 * - `reading` fully rendered and read-only. Nothing ever reveals, because there
 *   is no editing to do.
 */
export type ViewMode = "live" | "reading";

const viewMode = Facet.define<ViewMode, ViewMode>({
  combine: (values) => values[0] ?? "live",
});

/**
 * Whether constructs should reveal their markdown source.
 *
 * False in reading mode: a renderer that showed `**` as soon as you clicked a
 * bold word would not be a reading view. Every reveal rule consults this through
 * `RuleContext.reveals`, so no rule needs to know about modes.
 */
export const revealsSource = (state: EditorState): boolean =>
  state.facet(viewMode) !== "reading";

/**
 * Refuses every transaction that would alter the document.
 *
 * `EditorState.readOnly` is a facet that *commands* consult: `insertNewline` and its
 * neighbours return false, and `editable: false` takes the content DOM out of
 * contenteditable. Neither stops an extension calling `view.dispatch({changes})`
 * itself. Measured in reading mode before this existed: a bare dispatch changed the
 * document, 629 → 630 characters, and both the task checkbox and the table library
 * used exactly that route.
 *
 * A transaction filter is the only place that sees every transaction whoever sent
 * it. Selection-only transactions pass, so reading still allows navigating.
 */
const noDocumentChanges = EditorState.transactionFilter.of((transaction) =>
  transaction.docChanged ? [] : transaction,
);

export const viewModeExtensions = (mode: ViewMode): Extension => {
  const editable = mode !== "reading";
  return [
    viewMode.of(mode),
    EditorState.readOnly.of(!editable),
    EditorView.editable.of(editable),
    // Reading mode only. Live mode has to keep dispatching freely.
    ...(editable ? [] : [noDocumentChanges]),
  ];
};
