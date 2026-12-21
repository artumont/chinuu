import { EditorView } from "@codemirror/view";
import { CLASS, HEADING_CLASSES } from "../core/classes.ts";
import { v } from "./tokens.ts";

/**
 * Heading sizes, one entry per level.
 *
 * `paddingTop` rather than `marginTop`: CM6 measures line boxes, and collapsed
 * margins make it guess wrong about scroll height.
 */
const HEADING_STYLES: readonly Record<string, string>[] = [
  {
    fontSize: "1.9em",
    fontWeight: "700",
    lineHeight: "1.3",
    paddingTop: "0.6em",
    color: v("heading1"),
  },
  {
    fontSize: "1.5em",
    fontWeight: "700",
    lineHeight: "1.3",
    paddingTop: "0.55em",
    color: v("heading2"),
  },
  {
    fontSize: "1.22em",
    fontWeight: "650",
    lineHeight: "1.35",
    paddingTop: "0.45em",
    color: v("heading3"),
  },
  {
    fontSize: "1.08em",
    fontWeight: "650",
    paddingTop: "0.35em",
    color: v("headingMuted"),
  },
  {
    fontSize: "1em",
    fontWeight: "650",
    paddingTop: "0.3em",
    color: v("headingMuted"),
  },
  {
    fontSize: "0.92em",
    fontWeight: "650",
    color: v("headingMuted"),
    paddingTop: "0.3em",
  },
];

const headingRules: Record<string, Record<string, string>> = {};
HEADING_CLASSES.forEach((headingClass, index) => {
  headingRules[`.${headingClass}`] = HEADING_STYLES[index];
});

/**
 * What makes the editor read as a page instead of a text buffer. Constant across
 * themes: every colour is a `--chinuu-*` variable.
 *
 * The `cm-md-*` classes are applied as line decorations by the live-preview
 * feature rules, straight from the Lezer tree.
 */
export const documentTheme = EditorView.theme({
  "&": {
    height: "100%",
    fontSize: "16px",
    color: v("foreground"),
    backgroundColor: v("background"),
  },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": {
    overflow: "auto",
    fontFamily: v("fontBody"),
    lineHeight: "1.7",
  },
  ".cm-content": {
    // Host shells may widen the page measure through these inherited variables;
    // the defaults keep the editor's standalone 44rem page.
    maxWidth: "var(--chinuu-content-max-width, 44rem)",
    margin: "0 auto",
    padding: "3rem var(--chinuu-content-inline-padding, 1.5rem) 60vh",
    caretColor: v("caret"),
  },
  ".cm-line": { padding: "0" },
  ".cm-activeLine": { backgroundColor: v("activeLine") },

  // `drawSelection` renders selection into its own layer, and CM6's built-in
  // rule for the focused case is a four-class selector. Matching that shape is
  // required or the built-in light/dark selection colour wins on specificity.
  ".cm-selectionBackground": { backgroundColor: v("selection") },
  "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground": {
    backgroundColor: v("selection"),
  },

  // Caret. `caretColor` on `.cm-content` is not enough: it only colours the
  // native text caret, which `drawSelection()` hides because it paints the
  // caret itself into a separate layer.
  //
  // The bar cursor. CM6 ships `border-left: 1.2px solid black`
  // (`.\u0341 3 .cm-cursor {border-left-color: #ddd}` is its dark variant) both
  // two-class selectors. `.cm-scroller` makes these three, so they win on
  // specificity instead of on whichever stylesheet StyleModule injected last.
  ".cm-scroller .cm-cursor": { borderLeftColor: v("caret") },
  ".cm-scroller .cm-dropCursor": { borderLeftColor: v("caret") },

  // Vim's block cursor (normal mode). `@replit/codemirror-vim` hardcodes
  // `background: #ff9696` in `.\u0341 o .cm-fat-cursor` two classes. Qualifying
  // with `.cm-vimMode` (set on the scroller) and the cursor layer takes this to
  // four. Text under the block inverts to the page background, so `caret` plus
  // `background` compose into a readable block for any theme without needing a
  // separate token.
  ".cm-vimMode .cm-cursorLayer .cm-fat-cursor": {
    backgroundColor: v("caret"),
    color: v("background"),
  },
  // Unfocused vim cursor is an outline, not a filled block. Vim sets
  // `color: transparent !important`, which is fine only the outline needs the
  // theme colour.
  "&:not(.cm-focused) .cm-vimMode .cm-cursorLayer .cm-fat-cursor": {
    outlineColor: v("caret"),
  },

  ...headingRules,

  // Blockquote. The `>` marks are hidden, so the rule and indent are the only
  // signal that this is a quote.
  [`.${CLASS.quote}`]: {
    borderLeft: `3px solid ${v("quoteBorder")}`,
    paddingLeft: "1em",
    color: v("quoteText"),
    fontStyle: "italic",
  },

  // Fenced code. `FencedCode` includes the fence lines, whose content is hidden,
  // so the block gets blank first/last lines that read as padding.
  //
  // The background sits on a pseudo-element below CM6's selection layer
  // (z-index -2), so selection stays visible over the block.
  [`.${CLASS.code}`]: {
    position: "relative",
    fontFamily: v("fontMono"),
    fontSize: "0.9em",
    lineHeight: "1.55",
  },
  [`.${CLASS.code}::after`]: {
    content: '""',
    position: "absolute",
    inset: "0",
    zIndex: "-3",
    pointerEvents: "none",
    backgroundColor: v("codeBackground"),
  },

  // Inline code box. Applied as a mark decoration on the `InlineCode` node only.
  // The highlighter paints the inner text span with `codeForeground` because
  // `t.monospace` also covers plain fenced and indented `CodeText`; inherit the
  // inline-code colour across that span (0,1,1 beats the highlighter's class).
  [`.${CLASS.inlineCode}`]: {
    backgroundColor: v("inlineCodeBackground"),
    border: `1px solid ${v("inlineCodeBorder")}`,
    borderRadius: "4px",
    padding: "0.08em 0.28em",
    color: v("inlineCodeForeground"),
  },
  [`.${CLASS.inlineCode} span`]: { color: "inherit" },

  // Tints the `---` source, which is only visible while the caret is on the
  // line; otherwise the widget below draws a real rule instead.
  [`.${CLASS.rule}`]: { color: v("mark") },

  // The widget that replaces `---`. Zero-height inline-block with a top border:
  // a real element rather than a row of dashes. `vertical-align: middle` puts
  // the border through the middle of the line box.
  [`.${CLASS.horizontalRule}`]: {
    display: "inline-block",
    width: "100%",
    borderTop: `1px solid ${v("rule")}`,
    verticalAlign: "middle",
  },

  // The language header. A point widget sitting where the hidden info string
  // was, so the opening fence line shows the language logo and name instead of
  // nothing.
  [`.${CLASS.codeOpen}`]: { position: "relative" },

  [`.${CLASS.codeLanguage}`]: {
    position: "relative",
    display: "inline-flex",
    alignItems: "center",
    gap: "0.4em",
    fontFamily: v("fontMono"),
    fontSize: "0.72em",
    color: v("mark"),
    padding: "0 0.3em",
    lineHeight: "1.6",
    cursor: "pointer",
    userSelect: "none",
  },
  [`.${CLASS.codeLanguage}:hover`]: { color: v("foreground") },
  [`.${CLASS.codeLanguageIcon}`]: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: "0",
    width: "1.15em",
    height: "1.15em",
  },
  [`.${CLASS.codeLanguageIcon} svg`]: {
    display: "block",
    width: "100%",
    height: "100%",
  },
  [`.${CLASS.codeLanguageLabel}`]: { whiteSpace: "nowrap" },
  [`.${CLASS.codeLanguageSelect}`]: {
    position: "absolute",
    inset: "0",
    width: "100%",
    height: "100%",
    opacity: "0",
    cursor: "pointer",
    fontSize: "1em",
  },

  // The line-number gutter. `::before` rather than a widget, so the numbers stay
  // out of selections and the clipboard.
  [`.${CLASS.codeLine}`]: { position: "relative", paddingLeft: "2.4em" },
  [`.${CLASS.codeLine}::before`]: {
    content: "attr(data-code-line)",
    position: "absolute",
    left: "0",
    width: "1.9em",
    textAlign: "right",
    color: v("mark"),
    opacity: "0.65",
    userSelect: "none",
  },
  // The caret line's number reads brighter, as in the reference.
  [`.${CLASS.codeLine}.cm-activeLine::before`]: {
    color: v("foreground"),
    opacity: "1",
  },

  // The `<a>` that stands in for a `Link`. A real anchor, so hover, the pointer
  // cursor and copy-link-address come from the browser rather than from us.
  [`.${CLASS.link}`]: {
    color: v("link"),
    textDecoration: "underline",
    textUnderlineOffset: "0.15em",
    cursor: "pointer",
  },

  // A file link with no host capability, kept as markdown source. Coloured and
  // underlined like the syntax highlight it stands in for, but with the text
  // cursor: it is not clickable, and a pointer would promise otherwise.
  [`.${CLASS.linkSource}`]: {
    color: v("link"),
    textDecoration: "underline",
    textUnderlineOffset: "0.15em",
    cursor: "text",
  },

  // A wiki link, and the `[[…]]` source while it is revealed. Same colour as an
  // external link, because to a reader they are the same thing. The pointer is
  // scoped to the anchor, so the revealed source keeps the normal text cursor.
  [`.${CLASS.wikiLink}`]: {
    color: v("link"),
    textDecoration: "underline",
    textUnderlineOffset: "0.15em",
  },
  [`a.${CLASS.wikiLink}`]: { cursor: "pointer" },

  // The `<img>` that stands in for an `Image`. Inline, so it grows the line box
  // rather than becoming a block of its own; `max-width` keeps a wide image from
  // pushing the page sideways.
  [`.${CLASS.image}`]: {
    maxWidth: "100%",
    height: "auto",
    verticalAlign: "middle",
    borderRadius: "4px",
  },

  // An image whose destination would not load. The alt text is the browser's own
  // broken-image rendering; the border and fill turn it from an empty gap into
  // something that reads as a placeholder, which matters most under Tauri, where
  // a scope or permission refusal is otherwise indistinguishable from a slow load.
  [`.${CLASS.imageBroken}`]: {
    padding: "0.2em 0.4em",
    border: `1px dashed ${v("mark")}`,
    borderRadius: "4px",
    background: v("codeBackground"),
    color: v("codeForeground"),
    fontFamily: v("fontMono"),
    fontSize: "0.9em",
    minWidth: "1em",
    minHeight: "1em",
  },

  // Rendered inline math. The same chip as inline code, so `$…$` and `` `…` ``
  // read as one kind of thing a span of non-prose and each has a visible edge.
  // The colours are the inline-code tokens rather than new ones, because matching
  // them is the entire point of the rule; adding `--chinuu-math-*` would make the
  // two drift apart the first time one of them was tuned.
  [`.${CLASS.math}`]: {
    backgroundColor: v("inlineCodeBackground"),
    border: `1px solid ${v("inlineCodeBorder")}`,
    borderRadius: "4px",
    padding: "0.08em 0.28em",
  },
  // Display math wears the code block's background, so a `$$` block reads as a
  // delimited block instead of as loose text that happens to be centred. The
  // `$$` delimiters are hidden while the caret is elsewhere, so this box is the
  // only thing marking where the block starts and ends. A radius is safe here
  // because the whole block is one element unlike a fence, which paints its
  // background per line and so cannot have rounded corners.
  [`.${CLASS.mathDisplay}`]: {
    display: "block",
    textAlign: "center",
    padding: "0.9em 1em",
    overflowX: "auto",
    backgroundColor: v("codeBackground"),
    borderRadius: "4px",
  },
  // The `$$` source lines, shown while the block is revealed for editing. Same
  // background as a fence so the two read alike, but with horizontal padding of its
  // own: a fence line gets its inset from the line-number gutter, which this has
  // none of, so the TeX would otherwise sit flush against the edge.
  [`.${CLASS.mathBlock}`]: {
    backgroundColor: v("codeBackground"),
    fontFamily: v("fontMono"),
    fontSize: "0.9em",
    paddingLeft: "1em",
    paddingRight: "1em",
  },

  // Shown when KaTeX rejects the source, so a typo is visible rather than silent.
  [`.${CLASS.mathError}`]: {
    fontFamily: v("fontMono"),
    color: v("mark"),
    borderBottom: `1px dashed ${v("mark")}`,
  },

  // A rendered mermaid diagram, in place of its fence. Centred like display
  // math and capped to the content width so a wide graph cannot push the page
  // sideways.
  [`.${CLASS.mermaidBlock}`]: {
    display: "block",
    textAlign: "center",
    padding: "0.9em 1em",
    maxWidth: "100%",
    overflow: "hidden",
    backgroundColor: v("codeBackground"),
    borderRadius: "4px",
  },
  [`.${CLASS.mermaidBlock} svg`]: {
    display: "block",
    maxWidth: "100%",
    height: "auto",
    margin: "0 auto",
  },

  // Shown while mermaid renders asynchronously. The min-height reserves space so
  // the line box does not collapse and then jump when the diagram arrives.
  [`.${CLASS.mermaidPlaceholder}`]: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: "6em",
    fontFamily: v("fontMono"),
    fontSize: "0.85em",
    color: v("mark"),
  },

  // Shown when mermaid rejects the source, so a bad diagram is visible rather
  // than silent. `--danger` is the host app's error colour; the token fallback
  // keeps the note on-palette when the editor runs without a host.
  [`.${CLASS.mermaidError}`]: {
    fontFamily: v("fontMono"),
    fontSize: "0.85em",
    color: `var(--danger, ${v("mark")})`,
    border: `1px dashed var(--danger, ${v("mark")})`,
    borderRadius: "4px",
    padding: "0.5em 0.75em",
    textAlign: "left",
    whiteSpace: "pre-wrap",
  },
});
