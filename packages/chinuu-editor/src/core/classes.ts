/**
 * Every `cm-md-*` class the live-preview rules apply, in one place.
 *
 * The rules add these as decorations and `theme/documentTheme.ts` styles them, so the
 * two sides have to agree on the exact strings. Declaring them once turns a
 * typo into a compile error instead of a silently unstyled element.
 */
export const CLASS = {
  quote: "cm-md-quote",
  code: "cm-md-code",
  /** The language picker on a fence's opening line. */
  codeLanguage: "cm-md-code-language",
  /** The language logo shown in the picker. */
  codeLanguageIcon: "cm-md-code-language-icon",
  /** The language name shown in the picker. */
  codeLanguageLabel: "cm-md-code-language-label",
  /** The native select overlaid on the picker. */
  codeLanguageSelect: "cm-md-code-language-select",
  /** The opening fence line, which anchors the picker to the block's top-left. */
  codeOpen: "cm-md-code-open",
  /** A code line carrying a number in its left gutter. */
  codeLine: "cm-md-code-line",
  // Normal GFM tables have no classes here: `codemirror-markdown-tables` owns
  // their DOM and themes them through its own `--tbl-theme-*` / `--tbl-style-*`
  // variables. The metadata table uses the dedicated classes below.
  /** Rendered inline math. */
  math: "cm-md-math",
  /** The `<a>` standing in for a `Link`. */
  link: "cm-md-link",
  /** An unresolved file link, kept as markdown source until the host owns it. */
  linkSource: "cm-md-link-source",
  /** The `<img>` standing in for an `Image`. */
  image: "cm-md-image",
  /** An image whose destination failed to load, drawn as a placeholder. */
  imageBroken: "cm-md-image-broken",
  /** The `<a>` standing in for a `[[wiki link]]`, and its revealed source. */
  wikiLink: "cm-md-wiki-link",
  /** Rendered display math (a `$$` block). */
  mathDisplay: "cm-md-math-display",
  /** The `$$` source lines, boxed while the block is revealed for editing. */
  mathBlock: "cm-md-math-block",
  /** Applied when KaTeX rejects the source, so it falls back visibly. */
  mathError: "cm-md-math-error",
  /** Rendered mermaid diagram in place of a `mermaid` fence. */
  mermaidBlock: "cm-md-mermaid-block",
  /** Placeholder drawn while mermaid renders asynchronously. */
  mermaidPlaceholder: "cm-md-mermaid-placeholder",
  /** Shown when mermaid rejects the diagram source. */
  mermaidError: "cm-md-mermaid-error",
  /** The right-click menu. */
  menu: "cm-md-menu",
  /** A top-level row: icon, label, chevron. Opens a submenu. */
  menuRow: "cm-md-menu-row",
  /** The row whose submenu is showing. */
  menuRowActive: "cm-md-menu-row-active",
  /** The flyout holding a row's items. */
  menuSubmenu: "cm-md-menu-submenu",
  /** Leading icon slot on a row. */
  menuIcon: "cm-md-menu-icon",
  /** Trailing chevron marking a row as having a submenu. */
  menuChevron: "cm-md-menu-chevron",
  /** The checkbox standing in for `[ ]` / `[x]`. */
  taskCheckbox: "cm-md-task-checkbox",
  /** Mark over a completed task's text. */
  taskDone: "cm-md-task-done",
  /** On the editor root while in reading mode. */
  readingMode: "cm-md-reading",
  menuItem: "cm-md-menu-item",
  /** Keyboard-selected item in an open flyout. */
  menuItemActive: "cm-md-menu-item-active",
  /** Leading icon slot on an item. */
  menuItemIcon: "cm-md-menu-item-icon",
  menuLabel: "cm-md-menu-label",
  /** Right-aligned marker hint, e.g. `**`. */
  menuHint: "cm-md-menu-hint",
  /** Tints the `---` source, which is only visible while the caret is on its line. */
  rule: "cm-md-rule",
  /** The element drawn in place of `---`. */
  horizontalRule: "cm-md-hr",
  /** The Obsidian-style frontmatter properties panel. */
  frontmatter: "cm-md-frontmatter",
  /** The rows inside the properties panel. */
  frontmatterList: "cm-md-frontmatter-list",
  frontmatterRow: "cm-md-frontmatter-row",
  frontmatterKey: "cm-md-frontmatter-key",
  frontmatterValue: "cm-md-frontmatter-value",
  /** Inline wrapping row used for `tags` and other tag-like lists. */
  frontmatterTags: "cm-md-frontmatter-tags",
  /** Vertical stack used for ordinary list properties. */
  frontmatterItems: "cm-md-frontmatter-items",
  frontmatterChip: "cm-md-frontmatter-chip",
  frontmatterTag: "cm-md-frontmatter-tag",
  frontmatterLink: "cm-md-frontmatter-link",
  frontmatterCheckbox: "cm-md-frontmatter-checkbox",
  frontmatterMap: "cm-md-frontmatter-map",
  frontmatterMapRow: "cm-md-frontmatter-map-row",
  frontmatterMapKey: "cm-md-frontmatter-map-key",
  frontmatterEmpty: "cm-md-frontmatter-empty",
  frontmatterRaw: "cm-md-frontmatter-raw",
  /** Applied to the raw YAML lines while the caret is inside frontmatter. */
  frontmatterSource: "cm-md-frontmatter-source",
  /** Read-only renderer for a Property / Value metadata table. */
  metadataTable: "cm-md-metadata-table",
  metadataTableList: "cm-md-metadata-table-list",
  metadataTableRow: "cm-md-metadata-table-row",
  metadataTableKey: "cm-md-metadata-table-key",
  metadataTableValue: "cm-md-metadata-table-value",
  metadataTableTags: "cm-md-metadata-table-tags",
  metadataTableTag: "cm-md-metadata-table-tag",
  metadataTableLink: "cm-md-metadata-table-link",
  metadataTableItems: "cm-md-metadata-table-items",
  metadataTableItem: "cm-md-metadata-table-item",
  metadataTableBoolean: "cm-md-metadata-table-boolean",
  metadataTableNumber: "cm-md-metadata-table-number",
  metadataTableColor: "cm-md-metadata-table-color",
  metadataTableIcon: "cm-md-metadata-table-icon",
  metadataTableEmpty: "cm-md-metadata-table-empty",
  /** Applied to the raw table lines while the caret is inside the table. */
  metadataTableSource: "cm-md-metadata-table-source",
  inlineCode: "cm-md-inline-code",
  h1: "cm-md-h1",
  h2: "cm-md-h2",
  h3: "cm-md-h3",
  h4: "cm-md-h4",
  h5: "cm-md-h5",
  h6: "cm-md-h6",
} as const;

/** Indexed by heading level, so level 1 → `cm-md-h1`. */
export const HEADING_CLASSES = [
  CLASS.h1,
  CLASS.h2,
  CLASS.h3,
  CLASS.h4,
  CLASS.h5,
  CLASS.h6,
] as const;
