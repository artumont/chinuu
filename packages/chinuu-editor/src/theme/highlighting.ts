import { HighlightStyle } from "@codemirror/language";
import { tags as t } from "@lezer/highlight";
import { v } from "./tokens.ts";

/**
 * Inline highlighting. Constant across themes every value is a variable.
 *
 * Deliberately defines **no rule for `tags.heading1`…`tags.heading6`**. That tag
 * is what `defaultHighlightStyle` styles, and its rule is
 * `{text-decoration: underline, font-weight: bold}` a code-editor convention
 * for headings that are inline source. Worse, `@lezer/markdown` registers
 * `"ATXHeading1/..."`, and the `/...` suffix propagates the tag to every
 * descendant, so the `#` HeaderMark inherits it too and gets underlined as well.
 * Heading size and weight come from the `cm-md-h*` line classes instead.
 *
 * Same reasoning for `tags.quote`: it is registered as `"Blockquote/..."` and
 * would colour every descendant. The `cm-md-quote` line class owns that.
 */
export const syntaxHighlightingStyle = HighlightStyle.define([
  // Syntax marks, shown only while the caret is inside their construct. Muted so
  // the prose stays dominant this is the difference between "the `**` appeared"
  // and "bold text appeared".
  { tag: t.processingInstruction, color: v("mark") },
  { tag: t.labelName, color: v("mark") },

  // Inline content
  { tag: t.strong, fontWeight: "700" },
  { tag: t.emphasis, fontStyle: "italic" },
  {
    tag: t.strikethrough,
    textDecoration: "line-through",
    color: v("strikethrough"),
  },
  // No padding or background here: `InlineCode` and `CodeText` both carry this
  // tag, so a box on it would nest and double the padding. The box comes
  // from the `cm-md-inline-code` mark decoration on the outer node. `CodeText`
  // is also plain fenced and indented code content, so the colour stays the
  // code foreground; inline code recolours itself from its box rule.
  {
    tag: t.monospace,
    fontFamily: v("fontMono"),
    fontSize: "0.9em",
    color: v("codeForeground"),
  },

  // Links. Underlined as well as coloured: colour alone is a weak signal, and the
  // markdown source that would otherwise distinguish them is hidden.
  { tag: t.link, color: v("link"), textDecoration: "underline" },
  { tag: t.url, color: v("link") },

  { tag: t.contentSeparator, color: v("mark") },

  // Code-block syntax. Nested language parsing puts these tags inside fenced
  // code, where the markdown rules above say nothing, so without them every
  // token would fall back to the plain code foreground.
  {
    tag: [t.keyword, t.controlKeyword, t.moduleKeyword, t.operatorKeyword],
    color: v("codeKeyword"),
  },
  {
    tag: [t.string, t.special(t.string), t.regexp, t.escape],
    color: v("codeString"),
  },
  {
    tag: [t.number, t.bool, t.null, t.atom, t.constant(t.name)],
    color: v("codeNumber"),
  },
  {
    tag: [t.lineComment, t.blockComment, t.comment, t.docComment],
    color: v("codeComment"),
  },
  {
    tag: [
      t.function(t.variableName),
      t.function(t.propertyName),
      t.definition(t.function(t.variableName)),
    ],
    color: v("codeFunction"),
  },
  {
    tag: [t.typeName, t.className, t.namespace, t.definition(t.typeName)],
    color: v("codeType"),
  },
  // Muted punctuation keeps dense code readable in both light and dark themes.
  {
    tag: [t.operator, t.punctuation, t.separator, t.bracket],
    color: v("codeComment"),
  },
  {
    tag: [t.variableName, t.propertyName, t.definition(t.variableName)],
    color: v("codeForeground"),
  },
]);
