import {
  EditorSelection,
  type EditorState,
  type TransactionSpec,
} from "@codemirror/state";

/**
 * Transaction spec for inserting text at a document position.
 *
 * Without a position the current selection is replaced, which is what a host
 * wants when it knows what to insert but not where. With a position, such as
 * the document offset under a drop point, the caret lands after the inserted
 * text. Positions past either end of the document are clamped.
 */
export const insertionSpec = (
  state: EditorState,
  text: string,
  position?: number,
): TransactionSpec => {
  if (position === undefined) {
    return { ...state.replaceSelection(text), userEvent: "input.drop" };
  }
  const from = Math.max(0, Math.min(position, state.doc.length));
  return {
    changes: { from, insert: text },
    selection: EditorSelection.cursor(from + text.length),
    userEvent: "input.drop",
  };
};
