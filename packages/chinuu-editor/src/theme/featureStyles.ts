import { EditorView } from "@codemirror/view";
import { CLASS } from "../core/classes.ts";
import { v } from "./tokens.ts";

/**
 * Feature chrome that sits outside the document layout: task checkboxes and the
 * affordances reading mode has to suppress.
 *
 * Reading mode must not merely refuse edits, it must not advertise them. The
 * transaction filter already rejects changes, but a drag handle and a checkbox
 * still inviting a click read as broken rather than as read-only.
 *
 * `.tbl-*` is the table library's own markup rather than ours, so these are the
 * only selectors here that reach into a dependency's DOM.
 *
 * `&.` rather than `.`, because the reading class is set on the editor root the
 * same element the theme is scoped to. Written as a descendant it compiles to
 * `.gen .cm-md-reading …` and silently matches nothing.
 */
export const featureStyles = EditorView.theme({
  // Task list checkboxes. `accentColor` is what actually tints a checkbox:
  // unfinished tasks use `taskTodo`, checked ones switch to `taskDone`.
  [`.${CLASS.taskCheckbox}`]: {
    width: "1em",
    height: "1em",
    marginRight: "0.4em",
    verticalAlign: "-0.12em",
    accentColor: v("taskTodo"),
    cursor: "pointer",
  },
  [`.${CLASS.taskCheckbox}:checked`]: {
    accentColor: v("taskDone"),
  },
  [`.${CLASS.taskDone}`]: {
    color: v("taskDone"),
    textDecoration: "line-through",
  },

  // Reading mode. The caret and the active-line band are editing affordances;
  // text selection stays visible so the content can still be copied.
  [`&.${CLASS.readingMode} .cm-cursorLayer`]: { display: "none" },
  [`&.${CLASS.readingMode} .cm-activeLine`]: {
    backgroundColor: "transparent",
  },
  [`&.${CLASS.readingMode} .tbl-handle`]: { display: "none" },
  [`&.${CLASS.readingMode} .tbl-menu-tooltip`]: { display: "none" },
  [`&.${CLASS.readingMode} .${CLASS.taskCheckbox}`]: {
    pointerEvents: "none",
    cursor: "default",
  },
});
