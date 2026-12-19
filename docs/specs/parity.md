# Feature parity spec: Typora, Obsidian, Notion

Research specs produced for chinuu: a local-first, free, open-source, cross-platform markdown editor with vim keybindings, not vault-bound. Fit labels per feature: adopt, adapt, skip. Sources verified Dec 2026.

---

# Typora feature/function spec for chinuu

Baseline: public stable Typora 1.14.18. Official docs now also describe the 2.0.0 beta; beta-only behavior is quarantined in the final section and not treated as stable. Fit labels are chinuu-specific: **adopt**, **adapt**, **skip**.

## Summary

Stable Typora is a hybrid live-rendered Markdown editor over plain local files, with optional folder/workspace UI, no vault, and no documented built-in Vim keybindings. Chinuu should adopt its editing, export, and navigation core, adapt table UI, auto-pair, save defaults, and rich clipboard paste for modal Vim and source fidelity, and skip service-dependent or source-mutating defaults. Typora 2.0 beta now adds Vim keybindings and revised writing modes; those are labeled separately below.

## Editing model and writing modes

- **Hybrid live rendering** — Markdown renders inline while typing; syntax expands when the caret enters; no split preview pane. **Default:** on; normal editing mode. **Fit:** adopt — preserves Typora's writing-first feel without preview sync.
- **Source Code Mode** — Toggle `Ctrl/Cmd + /` for raw Markdown with syntax highlighting. **Default:** off. **Fit:** adopt — essential for Vim normal-mode editing and precise Markdown fixes.
- **Focus Mode** — `F8` fades all content except the current line/block. **Default:** off. **Fit:** adopt — low-cost distraction control for long-form prose.
- **Typewriter Mode** — `F9` scrolls the document to keep the caret vertically fixed; by default the caret stays centered even after mouse selection. **Default:** off; optional preference limits fixed scrolling to typing only. **Fit:** adopt — familiar long-form mode with no data-model cost.

## Markdown syntax and document structure

- **GFM/CommonMark-compatible core** — Standard headings, emphasis, lists, blockquotes, links, images, and fenced code; optional strict parsing. **Default:** GFM-tolerant, strict mode off. **Fit:** adopt — portable files are the no-vault contract.
- **Paragraphs and breaks** — Blank line starts a paragraph; `Shift+Enter` inserts a line break; two trailing spaces or trailing backslash make a hard break. **Default:** standard Markdown behavior. **Fit:** adopt — source must round-trip predictably.
- **Task lists, reference footnotes, GitHub alerts** — `- [ ]`, `[^1]`, and `> [!NOTE]`-style blocks; checkboxes toggle in the editor. **Default:** supported. **Fit:** adopt — broad compatibility at low implementation cost.
- **Optional Markdown syntax** — Highlight, superscript, subscript, and similar extensions are preference-gated. **Default:** off/opt-in. **Fit:** adapt — gate nonstandard syntax per document/export so files stay portable.
- **TOC block** — `[toc]` on its own line plus `Enter`; updates with headings and is included in exports. **Default:** supported. **Fit:** adapt — convenient, but `[toc]` is nonstandard; keep a portable source form.
- **YAML front matter** — Optional top-of-file `---` metadata block. **Default:** supported. **Fit:** adapt — useful metadata, but do not let it become hidden workspace configuration.
- **Raw HTML** — Inline and block HTML pass through for styling/media. **Default:** supported. **Fit:** adapt — preserve it as an escape hatch, but sandbox active content in preview.

## Typing helpers

- **Auto Pair** — Closes brackets/quotes, optionally Markdown markers, and wraps selected text when a marker is typed. **Default:** 1.x docs treat normal bracket/quote pairing and Markdown-symbol pairing as opt-in; 2.0 beta enables both. **Fit:** adapt — behavior must be Vim-mode-aware and avoid double insertion.
- **Smart punctuation** — Smart Quotes and Smart Dashes; conversion can happen on input or only while rendering; ignored in code, math, YAML, and Source Code Mode. **Default:** configurable; stable 1.x docs do not state the factory setting (2.0 beta: off). **Fit:** skip — default conversion mutates source and can break Markdown; offer explicit on-render opt-in.
- **Text replacement** — User-defined or OS-backed typing substitutions, including locale presets. **Default:** optional/off. **Fit:** skip — OS-specific nondeterminism adds little for a cross-platform editor.

## Tables, math, diagrams, and code

- **Table editing** — GFM pipe tables with graphical add/delete/move/alignment controls, cell navigation, and source editing; column widths follow content. **Default:** `Ctrl/Cmd+T` inserts a table; `Tab` moves cells, `Ctrl+Enter` adds a row below. **Fit:** adapt — keep source/normal-mode commands primary; use handles as an optional overlay.
- **Math** — `$$` blocks and inline `$…$`; MathJax rendering, equation numbering, `\label`/`\ref`, and built-in `mhchem`; physics package optional. **Default:** block math on; inline math and LaTeX delimiters opt-in in 1.x; AMS numbering. **Fit:** adopt — text-native, local rendering with no vault dependency.
- **Diagrams** — Fenced `mermaid`, `flow`, and `sequence` blocks render in place; copy/save as SVG, PNG, or JPG; exported with supported formats. **Default:** 1.x requires enabling Diagrams under Preferences → Markdown. **Fit:** adopt — Mermaid from plain code fences fits local-first; render only when present.
- **Code fences** — Triple-backtick blocks with language autocomplete/syntax highlighting, optional line numbers, copy button, and auto-indent tools. **Default:** line numbers off. **Fit:** adopt — core Markdown behavior and Vim-adjacent editing.

## Images, links, and clipboard

- **Image insertion and local paths** — Images are Markdown references to paths/URLs; paste, drag-in, or insert local files. **Default:** no special image action; relative paths preferred. **Fit:** adopt — path-based references preserve portability and avoid an asset database.
- **Copy image to folder** — Optional action copies local images to a destination such as `./assets`; YAML can override the target. **Default:** no copy unless enabled; front matter can set `typora-copy-images-to`. **Fit:** adapt — make destination explicit; avoid silent YAML-driven file writes.
- **Image sizing** — Zoom from 25%–200% by rewriting to HTML `<img>` with inline style; images cannot be resized by dragging. **Default:** natural size. **Fit:** adapt — prefer plain dimensions/CSS over HTML-only sizing.
- **Image upload** — Optional third-party uploaders for clipboard/local images. **Default:** off. **Fit:** skip — service dependency conflicts with local-first.
- **Link handling** — Inline, reference, and auto links; heading anchors and relative/absolute local paths; click edits, `Ctrl/Cmd+click` opens. **Default:** as described. **Fit:** adopt — document-relative links work without a vault.
- **Clipboard and paste** — Copies HTML/RTF/plain text plus Markdown; pasting HTML converts it to Markdown; `Ctrl/Cmd+Shift+V` pastes as Markdown/plain source. **Default:** rich clipboard multi-format; source mode always pastes plain text. **Fit:** adapt — plain/Markdown should be the predictable default; HTML conversion explicit.

## Files, autosave, and export

- **Vaultless file model** — Edits plain Markdown on disk directly; no database, import step, vault, or required workspace. **Default:** open any file; a folder is optional. **Fit:** adopt — exactly chinuu's no-vault requirement.
- **Optional folder workspace** — `Open Folder…` shows a file tree with create/rename/move/trash/reveal and search; hidden/non-Markdown visibility is configurable. **Default:** no folder required; tree is sidebar UI. **Fit:** adopt — file navigation without a vault.
- **Tabs, windows, and recents** — Open in current window, new tab, or new window; recent files, reopen closed, and drag-to-titlebar. **Default:** current window; recent-file recording on. **Fit:** adopt — standard desktop file workflow.
- **Autosave** — macOS autosaves via OS behavior; Windows/Linux autosave is off by default. **Default:** on only where the OS supplies it; when enabled, stable docs cite a 5-minute interval. **Fit:** adapt — explicit-save default fits Vim; keep always-on recovery.
- **Unsaved-draft recovery** — `Recover Unsaved Drafts` works even with autosave off; drafts use date/filename and can be copied back. **Default:** available. **Fit:** adopt — cheap safety net for unsaved local files.
- **Native export** — PDF, HTML, HTML without styles, and image without Pandoc; PDF page/header/footer/break options, HTML outline option, image default 640 px. **Default:** `File → Export`; destination auto, next to file, or custom. **Fit:** adopt — covers required outputs without dependencies.
- **Pandoc export** — Optional `.docx`, ODT, RTF, EPUB, LaTeX, MediaWiki, reStructuredText, and other formats; Pandoc 2.0+ required. **Default:** unavailable until Pandoc is detected/set. **Fit:** adapt — optional bridge; detect at runtime and never require it for core export.

## Navigation and search

- **Outline** — Sidebar lists headings; click jumps, current heading is marked, sections collapse, and headings can be filtered. **Default:** available; toggle from View. **Fit:** adopt — long-form navigation with no workspace model.
- **Jump to heading** — Internal links use `#lowercase-heading-with-hyphens`; duplicate headings get numeric suffixes; clicking opens the target. **Default:** standard Markdown heading links. **Fit:** adopt — portable within-document navigation.
- **Find and Replace** — Current-document bar with case, whole-word, and regex toggles; regex replacements support `$1` captures. **Default:** `Ctrl/Cmd+F`; replace via `Ctrl+H`. **Fit:** adopt — baseline text editing.
- **Folder search** — Searches the open folder by file name or full content with case/whole-word/regex; results open at the match, no replace. **Default:** sidebar search. **Fit:** adapt — keep folder-scoped, with no persistent index or vault.
- **Quick Open** — Fuzzy file picker for the open folder or recent files. **Default:** `Ctrl+P` or `Cmd+Shift+O`. **Fit:** adopt — fast switching without a project database.

## Themes and appearance

- **Built-in themes** — Six themes selected from the Themes menu; light/dark appearance and OS-following dark mode. **Default:** one built-in light theme; dark mode selectable/follows system. **Fit:** adopt — expected visual baseline at low cost.
- **Custom CSS themes** — Each theme is CSS in a theme folder; custom CSS can restyle the document and chrome. **Default:** optional user customization. **Fit:** adapt — use portable CSS/tokens, not proprietary theme packages.

## Other writing aids

- **Word count** — Document and selection counts for words, characters, lines, and estimated reading time. **Default:** on-demand; counting method configurable. **Fit:** adopt — expected local writing metric.
- **Spell check** — System-dictionary spellcheck; automatic correction is off; language can follow the system. **Default:** on. **Fit:** adapt — use local dictionaries and per-document language because OS APIs vary.

## Typora 2.0 beta deltas (not stable)

- **Vim key bindings** — Normal/Insert/Visual modes in the editor and Source Code Mode, bottom mode indicator, and Ex commands such as `:w`, `:q`, `:x`, `:<line>`, `:s/old/new/`, `:noh`; `:q!` still prompts. **Default:** off; enable via Settings/Edit. **Fit:** adopt — directly validates chinuu's niche; stable Typora lacks it, so chinuu can differentiate on Vim breadth.
- **Paragraph/sentence Focus and Zen Mode** — Beta adds paragraph vs sentence focus and a Zen mode that hides title/toolbars, optionally combining Focus, Typewriter, or full screen. **Default:** off. **Fit:** adopt — finer focus granularity and chrome hiding are cheap wins.
- **Flow Mode** — Allows only typing, Enter, and Tab; blocks caret movement, deletion, undo, and clipboard until exit. **Default:** off. **Fit:** skip — contradicts Vim normal mode and undo expectations.
- **Command palette** — `Ctrl/Cmd+Shift+P` exposes every command; shortcuts are customisable. **Default:** available. **Fit:** adopt — discoverability and remapping complement modal editing.
- **Smart Tab** — Tab exits inline formatting and skips a closing delimiter; Shift+Tab moves before the opener. **Default:** on. **Fit:** skip — default Tab semantics conflict with Vim indent/navigation.

## Contradictions and gaps

- Official docs now describe Typora 2.0.0-beta5, while the stable channel remains 1.14.18; main bullets use stable 1.x support docs, with beta behavior labeled separately.
- Defaults changed between lines: 1.x docs imply inline math, diagrams, and normal auto-pair are opt-in; 2.0 beta docs show inline math and auto-pair on by default and smart punctuation off. Do not assume parity.
- Stable 1.x's factory default for Smart Quotes/Smart Dashes is not stated in official docs; only configurable conversion modes are documented. Unverified.
- Stable support docs cite a 5-minute autosave interval when Windows/Linux autosave is enabled; 2.0 docs omit the interval and describe 30-day draft retention. Treat exact interval/retention as build-dependent.
- Stable 1.x docs do not document built-in Vim keybindings; full Vim behavior appears only in 2.0 beta docs. Beta docs list modes and Ex commands but do not document motion/operator/text-object coverage.
- Stable docs require enabling Diagrams in Preferences; current 2.0 docs do not state a factory toggle. The stable baseline treats it as off.

## Sources

- [Typora stable release channel](https://typora.io/releases/stable) — latest stable 1.14.18.
- [Typora 2.0 changelog](https://docs.typora.io/changelogs) — 2.0.0-beta5 and beta-only deltas.
- [Focus and Typewriter Mode](https://support.typora.io/Focus-and-Typewriter-Mode/) — stable mode behavior and options.
- [Shortcut Keys](https://support.typora.io/Shortcut-Keys/) — stable mode, source, outline, search, table, and math shortcuts.
- [Markdown Reference](https://support.typora.io/Markdown-Reference/) — stable syntax, extensions, and opt-in features.
- [Table Of Contents](https://support.typora.io/TOC/) — `[toc]`, update, and export behavior.
- [Auto Pair](https://support.typora.io/Auto-Pair/) — pairing modes and extended Markdown pairing.
- [Smart Punctuation](https://support.typora.io/SmartyPants/) — conversion modes and exclusions.
- [Table Editing](https://support.typora.io/Table-Editing/) — stable table controls, navigation, and limits.
- [Math](https://support.typora.io/Math/) — stable math, numbering, refs, chemistry, and opt-ins.
- [Diagrams](https://support.typora.io/Draw-Diagrams-With-Markdown/) — stable diagram languages, opt-in, export, and save formats.
- [Code Fences](https://support.typora.io/Code-Fences/) — stable code block behavior and tools.
- [Images](https://support.typora.io/Images/) — local image references, paste/drag, copy-folder, and paths.
- [Copy and Paste](https://support.typora.io/Copy-and-Paste/) — clipboard formats and Markdown paste behavior.
- [Auto Save](https://support.typora.io/Auto-Save/) — stable autosave defaults and draft recovery.
- [Export](https://support.typora.io/Export/) — native formats, Pandoc formats, and options.
- [Search](https://support.typora.io/Search/) — find/replace, folder search, and Quick Open.
- [Outline / Catalog](https://support.typora.io/Outline/) — outline navigation, filtering, and collapse.
- [About Themes](https://support.typora.io/About-Themes/) — six built-in themes and CSS theme folder.
- [Files and Folders](https://docs.typora.io/guide/files-and-folders) — vaultless model, folder workspace, tabs, autosave, and recovery.
- [Writing Modes](https://docs.typora.io/guide/writing-modes) — 2.0 beta Focus/Flow/Zen behavior.
- [Editing](https://docs.typora.io/guide/editing) — 2.0 beta Vim key bindings and Ex commands.
- [Settings](https://docs.typora.io/guide/settings) — word count, spellcheck, and default settings.
- [Links](https://docs.typora.io/guide/links) — heading anchors, local links, and click behavior.
- Rejected: third-party comparisons, release aggregators, and SEO theme/editor listicles.


---

# Obsidian feature spec for chinuu (no-vault)

**Baseline:** public Obsidian 1.15.1 (2026-11-12); 1.16.x Catalyst early-access changes excluded. Official Help + changelog reviewed Dec 2026. [S19][S31]
**Vault dependency:** Obsidian's "vault" is a folder plus vault-local config/index; links resolve inside that folder, and nested vaults are discouraged because links may not update correctly. [S28]
**Working model below:** workspace = opened root folder(s) + their indexes; config is app/workspace-level, not a required `.obsidian` folder. This is a chinuu design inference, not an Obsidian behavior.

## Editor experience

| Feature          | What it is                                  | Behavior                                                                                                                                                                                                                                                                                                                                              | Fit for no-vault                                                                                 |
| ---------------- | ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| **Live Preview** | Default inline Markdown editing.            | Formatted text while editing; Markdown syntax revealed when the cursor enters the element. Toggle from view switcher/status bar; set as default editing mode; `Ctrl/Cmd`-click view switcher for side-by-side reading + editing. [S1]                                                                                                                 | **Adopt** — renderer needs only the current file.                                                |
| **Source mode**  | Raw Markdown editing.                       | Shows all Markdown syntax exactly as written. Can be default editing mode; switch between Live Preview/Source via command or hotkey. [S1][S2]                                                                                                                                                                                                         | **Adopt** — raw text path must open any file anyway.                                             |
| **Reading view** | Read-only rendered note.                    | Hides Markdown syntax; toggle via view switcher/status bar or `Ctrl/Cmd+E`; can open beside the editor. [S1]                                                                                                                                                                                                                                          | **Adopt** — file-local preview.                                                                  |
| **Vim mode**     | Optional modal Vim keybindings.             | Enable at Settings → Editor → Advanced → Vim key bindings. Uses CodeMirror Vim emulation, not full Vim: Normal/Insert/Visual incl. block, motions, text objects, macros, marks, `:` maps/substitute. No Vim plugins; prompt mappings not persisted; yank not system clipboard by default; `.vimrc` needs Vimrc Support community plugin. [S2][S3][S4] | **Adopt** — editor layer; choose a fuller Vim engine if full parity matters.                     |
| **Folding**      | Collapse headings and indented lists.       | Hover shows fold arrow; folded sections keep their arrow. On by default; settings `Fold heading` / `Fold indent`; commands Fold all/Unfold all, Fold more/less. [S5]                                                                                                                                                                                  | **Adopt** — parser-local.                                                                        |
| **Properties**   | Structured YAML frontmatter.                | YAML at top of file; types Text/List/Number/Checkbox/Date/Date & time/Tags; type assigned by property name across the vault; defaults `tags`, `aliases`, `cssclasses`; visible/hidden/source display; no Markdown values, nested properties, or bulk edit. [S6]                                                                                       | **Adapt** — keep YAML/types; replace vault-wide type-by-name registry with workspace/app config. |
| **Tags**         | Inline and frontmatter tags; nested by `/`. | `#tag` inline or `tags:` list in YAML; case-insensitive; no spaces; letters/numbers/`_`/`-`/`/`/Unicode; at least one non-digit; `#inbox/to-read`; `tag:inbox` matches children; Tags view builds hierarchy. [S7]                                                                                                                                     | **Adapt** — index per workspace; tag syntax and nested matching are portable.                    |

## Linking

| Feature                        | What it is                                                                                        | Behavior                                                                                                                                                                                                                                                                                                       | Fit for no-vault                                                                                                                 |
| ------------------------------ | ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| **Wikilinks / internal links** | `[[Note]]`, `[[Note\|label]]`, `[[Note#Heading]]`, `[[Note#^id]]`; Markdown links also supported. | Wikilink and Markdown forms are equivalent. Heading/block targets; paths start at vault root with `/`; non-Markdown files need extension; Markdown destinations URL-encoded; unresolved target can create the note; disabling wikilinks still autocompletes Markdown links; rename can auto-update links. [S8] | **Adapt** — resolve relative to note/workspace root; no vault-global name matching; Markdown relative links as portable default. |
| **Aliases**                    | Alternate note names in `aliases` property.                                                       | YAML list; suggested in internal links; inserts `[[Real Note\|Alias]]`; unlinked mentions include aliases; Quick switcher matches aliases. [S9][S16]                                                                                                                                                           | **Adapt** — workspace alias lookup; disambiguate collisions by path.                                                             |
| **Embeds**                     | `![[...]]` inline transclusion.                                                                   | Notes, headings, blocks, images, audio, PDFs, canvases, search results; update when source changes; image size `\|WxH`; PDF page/height; Markdown image embeds for external URLs; Canvas embed omits card text. [S10]                                                                                          | **Adapt** — relative paths in workspace; block refs are Obsidian-specific and need stable IDs.                                   |
| **Backlinks**                  | Incoming links to the active note.                                                                | Sidebar tab follows active note. Sections: Linked mentions + Unlinked mentions (unlinked occurrences of name/alias); collapse/context/sort/filter; linked tab for a specific note; can show at bottom of note. [S11][S9]                                                                                       | **Adapt** — index only opened workspaces; unlinked mentions are expensive, cap or scan explicitly.                               |
| **Outgoing links**             | Outgoing links + candidate unlinked mentions.                                                     | Lists links in active note; unlinked mentions match other notes' names/aliases; button converts mention to link; links created inside code blocks do not appear under Links. [S12][S9]                                                                                                                         | **Adapt** — same workspace-scoped index.                                                                                         |
| **Graph view**                 | Node-link visualization of notes and links.                                                       | Global graph covers all vault notes; node size tracks backlink count. Filters search/tags/attachments/orphans; groups by query; arrows, forces, time-lapse. Local graph shows active note's connections with depth slider. [S13]                                                                               | **Adapt** — keep local graph from workspace index; global graph presumes a closed vault corpus.                                  |

## Organization

| Feature             | What it is                                                                    | Behavior                                                                                                                                                                                                    | Fit for no-vault                                                                                                      |
| ------------------- | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| **Outline**         | Heading tree for active note.                                                 | Lists headings; click navigates to section; drag heading reorders the section in the note. [S14]                                                                                                            | **Adopt** — pure per-file structure.                                                                                  |
| **Bookmarks**       | Saved shortcuts to files, folders, searches, headings, blocks, graphs, links. | Add from context menu/command; organize into collapsible groups; drag to reorder/move; local graphs cannot be bookmarked; removing a group removes its bookmarks. [S15]                                     | **Adapt** — persist workspace-relative targets; graph/link kinds optional.                                            |
| **Starred**         | Legacy name for Bookmarks.                                                    | Official docs alias Starred to Bookmarks; no separate model. [S15]                                                                                                                                          | **Skip** — Bookmarks supersedes it; avoid duplicate concepts.                                                         |
| **Quick switcher**  | Keyboard fuzzy finder for notes.                                              | `Ctrl/Cmd+O`; fuzzy name/alias matching; Enter opens; Enter on no match creates note; `Shift+Enter` creates exact-name note; `Ctrl/Cmd+Enter` new tab; empty query shows recents; aliases searchable. [S16] | **Adapt** — index open workspace; new-note action needs explicit target folder; duplicate names disambiguate by path. |
| **Command palette** | Fuzzy launcher for app commands.                                              | `Ctrl/Cmd+P`; fuzzy matching; recent commands shown at top but filtered by fuzzy match; pinned commands at top; discovers hotkeys. [S17]                                                                    | **Adopt** — app command registry; no note data dependency.                                                            |

## Search

| Feature             | What it is                                                    | Behavior                                                                                                                                                                                                                                                                                                                                           | Fit for no-vault                                                                 |
| ------------------- | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| **Global search**   | Workspace/vault-wide full-text search.                        | `Ctrl/Cmd+Shift+F`; searches note/canvas content; filenames/paths only via `file:`/`path:`; selected text seeds query; each word matches independently; excluded files omitted; collapse/context; sort name/modified/created/relevance (1.15.1); accent-insensitive (1.15.1); recent queries; copy results. [S18][S19]                             | **Adapt** — scope to open workspace; make scope visible; index only those roots. |
| **Query syntax**    | Boolean + field-operator query language.                      | Space = AND; `OR`; `-` = NOT; quotes = exact; parentheses; `/regex/` (JS). Operators: `file:`, `path:`, `content:`, `tag:`, `line:`, `block:`, `section:`, `task:`, `task-todo:`, `task-done:`, `match-case:`, `ignore-case:`. Property tests: `[prop]`, `[prop:value]`, `[prop:null]`, comparisons `[duration:<5]`; nested operator groups. [S18] | **Adapt** — reuse grammar; redefine `file`/`path` relative to workspace roots.   |
| **Embedded search** | `query` code block renders live search results inside a note. | Uses search query language; not supported in Obsidian Publish. [S18]                                                                                                                                                                                                                                                                               | **Adapt** — useful, but scope must be explicit or inherited from workspace.      |

## Plugin ecosystem highlights

| Feature                  | What it is                                     | Behavior                                                                                                                                                                                                                                               | Fit for no-vault                                                                  |
| ------------------------ | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------- |
| **Daily notes** (core)   | Open/create today's dated note.                | Command/hotkey; default `YYYY-MM-DD`; date format can build subfolders; configurable new-file location; template file; when enabled, date properties auto-link to the matching daily note. [S20]                                                       | **Adapt** — configured daily-notes directory; not a vault setting.                |
| **Calendar** (community) | Month grid for daily notes.                    | Right-sidebar view; reads daily-note format/template/location; click opens/creates; `Ctrl/Cmd`-click opens split; confirm-before-create; locale week start; word-count dots (default 250, max 5); hollow dot for incomplete tasks; week numbers. [S21] | **Adapt** — point at same configured directory; dot stats require optional index. |
| **Templates** (core)     | Insert reusable template snippets.             | Template folder setting; `{{title}}`, `{{date}}`, `{{time}}`, `{{date:format}}`; insert at cursor; current date/time commands; daily notes reuse date variables. [S22]                                                                                 | **Adapt** — template folder from app config; variables are file-local.            |
| **Bases** (core)         | Database-like views over notes and properties. | View/edit/sort/filter/group files by properties; multiple views/layouts (table, cards); formulas; saved as `.base` or embedded code block. [S23]                                                                                                       | **Adapt** — query only opened folder/workspace; no implicit vault-wide dataset.   |
| **Canvas** (core)        | Infinite 2D canvas of notes/media/links.       | `.canvas` open JSON Canvas format; note/media/web cards; labeled directed edges; text-only cards absent from Backlinks; embeddable in notes; PNG export desktop. [S24]                                                                                 | **Adapt** — JSON + relative note paths fit; large separate UI surface.            |
|                          |                                                |                                                                                                                                                                                                                                                        |                                                                                   |

## Appearance

| Feature                  | What it is                                                   | Behavior                                                                                                                                                                                       | Fit for no-vault                                                               |
| ------------------------ | ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| **Themes**               | Built-in color schemes + community themes.                   | Base scheme adapt/light/dark; accent color; install/apply community themes; manual updates; stop using reverts to default; themes use CSS variables. [S25][S26]                                | **Adopt** — app-level UI theme; no note storage dependency.                    |
| **CSS snippets**         | User CSS files layered over theme.                           | Snippets folder in config; add `.css`, reload, toggle; enabled snippets auto-apply when saved; may need "Reload Obsidian without saving"; used to tweak UI without building a theme. [S27][S2] | **Adapt** — store in app/workspace config, not `.obsidian`; retain hot reload. |
| **Per-note CSS classes** | `cssclasses` frontmatter list applies CSS classes to a note. | Default property; snippets/themes can style one or several notes; plural form since 1.9; singular `cssclass` deprecated. [S6][S27]                                                             | **Adopt** — parse frontmatter and scope classes to that note view.             |

## Vault-only mechanics to leave behind

- **Mandatory vault container** — Obsidian puts per-vault prefs in `.obsidian` at vault root and treats nested vaults as link hazards. [S28][S29] **Skip** as required architecture; chinuu should open folders directly and keep config app/workspace-level.
- **Vault-global identity** — shortest-name link resolution, vault-wide property types, vault-wide tag/backlink indexes assume one enclosing corpus. [S6][S8][S28] **Skip**; make workspace scope explicit.
- **Global graph** — meaningful as "all notes in the vault"; without a corpus it becomes "all notes in some selected roots". [S13] **Adapt** to local graph or per-workspace graph.
- **Starred** — replaced by Bookmarks. [S15] **Skip** as a separate feature.

## Chinuu implications (researcher inference, not Obsidian claims)

- Define a **workspace root set**; every index (search, tags, backlinks, quick switcher, graph, Bases) carries that scope and shows it in the UI.
- Make **relative Markdown links** the portable baseline. Offer wikilinks as an opt-in syntax resolved within the workspace; never silently match titles across unrelated roots.
- Keep **anchor/block IDs** stable if embeds/backlinks are supported; block refs are Obsidian-specific, not standard Markdown. [S8][S10]
- Do **not** write config into note folders by default. Use app-level config; optional per-folder config for portable profiles. [S28][S29]
- Daily notes, Calendar, and Templates need a **configured target folder**, not a vault; this is the cleanest way to ship "daily" features without a container.

## Research limits

- Official Help documents only the Vim toggle; Vim capability details come from a 2026 independent guide plus Obsidian Hub/community sources. `source_check` returned `unclear (confidence 0.30)` for the CodeMirror claim; retrieved passages manually support "CodeMirror Vim emulation, not full Vim." Command coverage may drift by version. [S3][S4]
- Calendar is a community plugin, so its dot/task behavior follows that plugin's README, not core Obsidian. [S21]
- 1.16.x Catalyst items (e.g. newer Quick switcher file menus, tag rename, date-time picker) are not counted as shipped in this spec. [S31]
- "Skip global graph" and workspace scoping are fit judgments for chinuu, not Obsidian statements.

## Sources

- [S1] Views and editing mode — https://obsidian.md/help/edit-and-read — Live Preview, Source, Reading view, defaults.
- [S2] Settings — https://obsidian.md/help/settings — Vim toggle, default editing mode, fold settings, snippets storage.
- [S3] Vim mode in Obsidian: setup, `.obsidian.vimrc`, limits — https://www.vimninja.com/vim-in/obsidian — behavior/limits of CodeMirror Vim mode.
- [S4] for Vim users — https://publish.obsidian.md/hub/04+-+Guides%2C+Workflows%2C+%26+Courses/for+Vim+users — CodeMirror Vim, partial command coverage.
- [S5] Folding — https://obsidian.md/help/folding — heading/list folding, commands.
- [S6] Properties — https://obsidian.md/help/properties — YAML types, defaults, vault-wide type binding, limitations.
- [S7] Tags — https://obsidian.md/help/tags — syntax, nested tags, search/view behavior.
- [S8] Internal links — https://obsidian.md/help/links — wikilink/Markdown forms, headings, blocks, paths.
- [S9] Aliases — https://obsidian.md/help/aliases — alias storage, link suggestions, mentions.
- [S10] Embed files — https://obsidian.md/help/embeds — transclusion behavior and supported embeds.
- [S11] Backlinks — https://obsidian.md/help/plugins/backlinks — linked/unlinked mentions, pane options.
- [S12] Outgoing links — https://obsidian.md/help/plugins/outgoing-links — outgoing list and mention-to-link conversion.
- [S13] Graph view — https://obsidian.md/help/plugins/graph — global/local graph, filters, forces, depth.
- [S14] Outline — https://obsidian.md/help/plugins/outline — heading navigation and drag reorder.
- [S15] Bookmarks — https://obsidian.md/help/plugins/bookmarks — bookmark kinds, groups, Starred alias.
- [S16] Quick switcher — https://obsidian.md/help/plugins/quick-switcher — fuzzy search, alias, create/open, recents.
- [S17] Command palette — https://obsidian.md/help/plugins/command-palette — fuzzy, recents, pinned commands.
- [S18] Search — https://obsidian.md/help/plugins/search — search UX, operators, property filters, embedded query.
- [S19] Obsidian 1.15.1 Desktop (Public) — https://obsidian.md/changelog/2026-11-12-desktop-v1.15.1/ — relevance sort, accent-insensitive search.
- [S20] Daily notes — https://obsidian.md/help/plugins/daily-notes — date naming, locations, templates, date-property links.
- [S21] Calendar plugin README — https://github.com/liamcain/obsidian-calendar-plugin — sidebar view, date handling, dots, settings.
- [S22] Templates — https://obsidian.md/help/plugins/templates — template variables and insertion.
- [S23] Introduction to Bases — https://obsidian.md/help/bases — property views, layouts, `.base` storage, formulas.
- [S24] Canvas — https://obsidian.md/help/plugins/canvas — `.canvas` format, cards, edges, embeds.
- [S25] Appearance — https://obsidian.md/help/appearance — light/dark, accent color, themes.
- [S26] Themes — https://obsidian.md/help/themes — community theme install/update/revert.
- [S27] CSS snippets — https://obsidian.md/help/snippets — snippet folder, reload, per-note CSS property.
- [S28] How Obsidian stores data — https://obsidian.md/help/data-storage — vault-local config/index, nested-vault link warning.
- [S29] Configuration folder — https://obsidian.md/help/configuration-folder — `.obsidian` per-vault config.
- [S30] Obsidian changelog — https://obsidian.md/changelog/ — release timeline.
- [S31] Obsidian 1.16.0 Desktop (Early access) — https://obsidian.md/changelog/2026-12-02-desktop-v1.16.0/ — Catalyst release channel.


---

# Notion Feature Spec for chinuu

Notion reference for editing ergonomics and structure only. Target: chinuu — local-first, free, open-source, cross-platform Markdown editor with Vim keybindings.

**Fit labels:** **Adopt** = keep Notion behavior; **Adapt** = keep intent, change for Markdown/local-first/Vim; **Skip** = no local Markdown equivalent.

**Out of scope:** Notion AI and synced blocks (per brief); comments, sharing/permissions, workspace admin, notifications, cloud sync.

## 1. Block editing

### Block model and vocabulary
- **Description:** Every content unit is a block; pages are blocks and contain blocks.
- **Behavior:** Default block is text. Basic: text, page, H1–H3, to-do, bulleted/numbered lists, toggle list, quote, divider, callout. Media: image, bookmark, video, audio, code, file. Advanced: equation, template button, breadcrumb, TOC. Database blocks: table, board, calendar, gallery, list. Blocks can be dragged, duplicated, converted, indented, deleted, and colored.
- **Fit:** **Adapt** — page-as-block and database blocks do not map to a Markdown file; keep only Markdown/HTML block types.

### Slash commands
- **Description:** Keyboard menu to insert blocks and run block actions by typing `/`.
- **Behavior:** `/` opens the block menu; `/h1`, `/bullet`, `/todo`, `/toggle`, `/code`, `/table`, `/embed` insert; `/duplicate`, `/delete`, `/moveto`, `/toc`, `/bread` run actions; `/red` applies color; `Esc` dismisses. `/turn` and `/color` work at the start/end of a block.
- **Fit:** **Adapt** — normal-mode `/` must remain Vim search; show the menu only in insert mode at line start and expose it via the command palette.

### `+` menu and `⋮⋮` block handle
- **Description:** Hover affordances to add, move, or act on a block.
- **Behavior:** `+` in the left margin opens the content menu for a new line; `⋮⋮` drags a block or opens actions (Turn into, duplicate, delete, move, color); the selected-block menu shows word/character counts.
- **Fit:** **Adapt** — hover menus are not keyboard-first; mirror every action in the command palette/Vim commands and keep handles for pointer parity.

### Drag, drop, and duplicate
- **Description:** Pointer reordering for blocks/pages with modifier-drag duplication.
- **Behavior:** Drag via `⋮⋮`; blue guides show the target; `Option/Alt`-drag duplicates; selected blocks move with `Cmd/Ctrl+Shift+arrows`; blocks drop into columns; sidebar pages drag to nest/reorder.
- **Fit:** **Adapt** — pointer drag cannot be the only reorder path in a Vim-first editor; add keyboard move commands and keep drag as optional.

### Turn into
- **Description:** Convert a block to another block type without retyping.
- **Behavior:** `⋮⋮` → Turn into; `/turn` at the start/end; converts bullet → checkbox, text → heading, block → page.
- **Fit:** **Adapt** — conversion targets must remain valid Markdown/HTML; block-to-page conversion becomes file creation/move.

### Markdown input shortcuts
- **Description:** Type Markdown-like syntax to create/format blocks in place.
- **Behavior:** Inline: `**bold**`, `*italic*`, `` `code` ``, `~strike~`. Line start: `*`/`-`/`+` + space = bullet; `[]` + space = to-do; `1.`/`a.`/`i.` + space = numbered; `#`/`##`/`###` + space = H1–H3; `>` + space = toggle; `"` + space = quote; `---` = divider. `Enter` creates a new block; `Shift+Enter` inserts a line break within a block. With selection: `Cmd/Ctrl+B` bold, `I` italic, `U` underline, `Shift+S` strikethrough, `E` inline code, `K` link.
- **Fit:** **Adapt** — Notion's `>` toggle and `"` quote triggers conflict with Markdown; keep `>` as blockquote and use `/toggle` or `<details>` for toggles.

### Nesting and indentation
- **Description:** Tab indents a block under the block above; Shift+Tab un-nests.
- **Behavior:** `Tab` nests the block inside the block above; `Shift+Tab` un-nests; selecting a parent includes nested children; content nested under a toggle sits inside that toggle.
- **Fit:** **Adapt** — Markdown has no arbitrary block nesting; support list, blockquote, and `<details>` nesting and flatten other containers in source.

### Multi-column layouts
- **Description:** Side-by-side resizable columns of blocks.
- **Behavior:** Drag `⋮⋮` left/right along blue guides to create a column; add multiple columns across the page; drag shared edges to resize; supported on tablet but not mobile (phones stack the right column under the left).
- **Fit:** **Skip** — no standard Markdown source representation; side-by-side layout breaks portable plain-text editing.

### Toggle lists
- **Description:** Collapsible block that contains other content and opens/closes.
- **Behavior:** Create with `/toggle`, `>` + space, or `+` → Toggle List; holds other blocks; open/close manually; `Cmd/Ctrl+Enter` opens/closes a selected toggle item; keyboard help lists `Cmd/Ctrl+Option/Alt+T` for all toggles, while writing basics says no all-at-once/default state (docs conflict).
- **Fit:** **Adapt** — no native Markdown toggle; serialize as `<details>/<summary>` or an editor-only fold, and reserve `>` for blockquotes.

### Callout blocks
- **Description:** Boxed text block for tips, warnings, and disclaimers, with emoji/icon.
- **Behavior:** Create with `/callout` or `+` → Callout; icon editable (upload, image URL, random), background color; can contain other blocks; headings inside appear in the page TOC; draggable and can be placed in columns.
- **Fit:** **Adapt** — no native Markdown callout; use `> [!NOTE]`/admonition blockquotes and drop background color.

### Embedded content
- **Description:** Inline external embeds, bookmarks, link mentions, and uploaded media.
- **Behavior:** `/embed` or `+` → Embed; paste an `https` URL/embed link (not `<iframe>`); 1,900+ domains via Iframely, with preconfigured blocks (file, image, PDF, video, audio, CodePen, Loom, Miro, Tweet); `/embed` can upload local media; pasted URLs offer bookmark, inline mention, or preview; bookmarks show title/description/URL; resize via side bars; blocked sites show `Failed to Load`; login-gated embeds fail in desktop/mobile apps.
- **Fit:** **Adapt** — keep local attachments and Markdown image/link/bookmark blocks; skip third-party iframes, remote metadata caches, and login-gated previews because they add network/security dependencies.

### Simple tables
- **Description:** Non-database grid of rows and columns for plain text.
- **Behavior:** `/table` (first option) or `+` → Table; add rows/columns via `+`; drag bottom-right corner to add/remove rows/columns; resize columns; shade first row/column as header; cell text/background colors; Fit to page width; cannot paste multiple cells at once; table `•••` → Turn into database.
- **Fit:** **Adapt** — GFM pipe tables are the portable target; drop cell colors, sizing, and database conversion.

### TOC and math blocks
- **Description:** Generated table of contents and TeX equation blocks.
- **Behavior:** `/toc` links all headings on the page; `/equation` inserts inline TeX; `/math` or `/latex` writes block equations and symbols.
- **Fit:** **Adapt** — generate TOC from Markdown headings and render math via `$...$`/`$$...$$` when enabled; TOC and math are derived, not source blocks.

## 2. Writing aids

### Page templates
- **Description:** Reusable prebuilt pages from starter templates and Marketplace.
- **Behavior:** Starter templates are added at signup; Marketplace templates are added into the workspace; duplicate a template page via `•••` → Duplicate; template content is ordinary blocks.
- **Fit:** **Adapt** — local template files/folders replace account-bound Marketplace; keep "new note from template" and duplicate-page as local actions.

### Template buttons
- **Description:** Clickable button that inserts a reusable block set and can run automation.
- **Behavior:** Create via `/button` or `/template`; set name and emoji; add actions: Insert blocks (above/below button or top/bottom of page), add page to database, edit database pages; some actions are paid and permission-gated.
- **Fit:** **Adapt** — only Insert blocks transfers, becoming local snippet/template expansion; drop database actions and paid automation.

### Database templates
- **Description:** Per-database page templates applied when creating new records.
- **Behavior:** `+ New template` from the `New` menu; define default properties and content, including images/embeds/subpages; apply from the New menu or a gray menu; supports recurring schedules and bounded nested templates.
- **Fit:** **Skip** — requires database records and typed properties; the local equivalent is a static Markdown template note.

### Database views
- **Description:** Multiple independent layouts over one database of pages.
- **Behavior:** Layouts: Table, Board, Timeline, Calendar, List, Gallery, Chart; per-view filters (AND/OR groups), sorts, and groups; reorderable view tabs nested in the sidebar; linked views across databases; pages open in side peek, center peek, or full page.
- **Fit:** **Skip** — filters, sorts, groups, and views require a typed database model; only a static Markdown table survives.

## 3. Organization

### Nested pages (subpages)
- **Description:** Pages contain pages recursively; no folders.
- **Behavior:** Any page can have any number of subpages; create via `/page` or the `+` beside a parent in the sidebar; subpages appear under the parent's sidebar toggle; drag into/out of a parent to nest/unnest; nesting is infinite; breadcrumbs show the hierarchy.
- **Fit:** **Adapt** — map pages to `.md` files and subpages to nested folders; filesystem path replaces block-parent links.

### Page links and mentions
- **Description:** Inline links to pages whose text updates when the target is renamed.
- **Behavior:** Type `[[` and a page name to link/create; type `@` and a page name to mention; renaming the target updates link text; `Esc` dismisses the `@` menu; dropdown lists page-linking and page-creation options.
- **Fit:** **Adapt** — only page links transfer; trigger `[[`/`@` in insert mode so Vim normal-mode `[[` motion and `@` macro stay free, and write relative Markdown links.

### Breadcrumbs
- **Description:** UI path showing where the current page sits in the hierarchy.
- **Behavior:** Top of page; click any crumb to jump; long paths abridged with `...`, click to see intermediate pages; `/bread` inserts a breadcrumb block showing workspace location.
- **Fit:** **Adapt** — derive from folder path in app chrome; omit the stored `/bread` block because hierarchy is path-derived.

### Sidebar page tree
- **Description:** Expandable navigation tree for pages and subpages.
- **Behavior:** Pages nest infinitely; toggles reveal children; collapse via `>>`/`<<`, section headings, or `Cmd/Ctrl+\`; drag right edge to resize; drag/drop reorders and nests; hover `+` nests, `•••` offers Delete, Duplicate, Copy link, Rename, Move to.
- **Fit:** **Adapt** — render a local file/folder tree with collapse, resize, drag/drop, move, rename, duplicate; drop database-view children and sharing actions.

### Sidebar tabs and workspace sections
- **Description:** Customizable tabs holding shortcuts and sections such as Recents, Favorites, Teamspaces, Shared, Private, and Inbox.
- **Behavior:** Add/remove/reorder/reset tabs; section headings collapse; dragging pages between Teamspaces/Shared/Private changes access; Inbox sits top-right; workspace name at bottom.
- **Fit:** **Skip** — teamspaces, inbox, tabs, and permission semantics are cloud/workspace model; one local vault needs one tree.

### Favorites, recents, and quick find
- **Description:** Shortcuts for frequently used and recently opened pages plus search.
- **Behavior:** Star pages as favorites; Recents lists recently visited; page shortcuts can be added to sidebar tabs; `Cmd/Ctrl+K` opens search/jump to recent page; `Cmd/Ctrl+F` finds within a page.
- **Fit:** **Adapt** — store favorites, recents, and page shortcuts in local app state, not Markdown files, to keep notes portable.

## 4. Keyboard-first ergonomics

### Global navigation shortcuts
- **Description:** Keyboard access to search, find, history, new page, and sidebar.
- **Behavior:** `Cmd/Ctrl+K` search or jump to recent; `Cmd/Ctrl+P` search or jump to recent; `Cmd/Ctrl+F` find in page; `Cmd/Ctrl+[`/`]` back/forward; `Cmd/Ctrl+N` new page; `Cmd/Ctrl+\` toggle sidebar.
- **Fit:** **Adopt** — all map to local file index, in-note search, and navigation history; no cloud dependency.

### Block selection and manipulation
- **Description:** Keyboard model for selecting and acting on whole blocks.
- **Behavior:** `Esc` selects current block/clears selection; `Cmd/Ctrl+A` once selects current block; arrow keys move block selection; `Shift+Up/Down` extends; `Shift+click` selects a range; `Cmd/Ctrl+D` duplicates; `Backspace/Delete` deletes; `Enter` edits/opens page; `Cmd/Ctrl+Enter` opens page, checks to-do, toggles toggle item, or fullscreens media; `Cmd/Ctrl+Shift+arrows` moves selected blocks; selection menu shows word/character counts.
- **Fit:** **Adapt** — Notion's modeless selection bindings collide with Vim modes; implement block selection as normal/visual commands and leave `Esc` as mode exit.

### Block type shortcuts
- **Description:** Direct keyboard creation of common blocks.
- **Behavior:** Mac `Cmd+Option+0–9`; Windows/Linux `Ctrl+Shift+0–9`: text, H1, H2, H3, to-do, bulleted list, numbered list, toggle list, code block, page.
- **Fit:** **Adapt** — OS-specific chords collide with desktop/browser shortcuts and ignore user keymaps; make them remappable and non-blocking.

### Command menu and block-change menu
- **Description:** Searchable menu to change one or more blocks, plus inline slash commands.
- **Behavior:** `Cmd/Ctrl+/` on selected blocks opens a searchable menu to change type/color or edit/duplicate/move; `/turn` changes type; `/color` applies color; `Esc` clears the `/` menu.
- **Fit:** **Adapt** — split Notion's modeless menu into a normal-mode command palette and insert-mode slash menu; drop color actions because Markdown has no block color.

### Vim mapping constraints
- Normal-mode `/` is search → slash menu only in insert mode or via command palette.
- Markdown `>` is blockquote → do not copy Notion's `>` toggle trigger; use `/toggle` or `<details>`.
- Normal-mode `[[` and `@` are motion/macro → page-link/mention triggers only in insert mode.
- `Esc` and `Cmd/Ctrl+A` are core mode/select bindings → expose block selection through Vim normal/visual commands, not Notion's modeless selection.
- `Cmd/Ctrl+D` duplicates a block in Notion but scrolls/unindents in Vim → bind duplicate outside core Vim mappings.
- Hover/drag affordances (`+`, `⋮⋮`, sidebar drag) need keyboard equivalents; make OS-specific chords remappable.

## Verification notes
- Toggle all docs conflict: the keyboard shortcuts page lists `Cmd/Ctrl+Option/Alt+T` to expand/close all toggles; writing basics says toggle lists open/close manually with no all-at-once/default state. Do not rely on the shortcut.
- No dedicated current Notion Help article for toggles was found; toggle behavior above comes from keyboard shortcuts and writing basics.
- Columns: current help documents drag/drop creation and resize; an older personal-dashboard guide mentions `/columns`. Current behavior described here uses drag/drop; `/columns` is unconfirmed.
- Embed counts differ across Notion pages (500+ embeds vs 1,900+ Iframely domains); this spec treats embeds as a provider matrix and avoids counts.
- Notion Help pages were fetched live for this run; publication dates were not shown and behavior may change.
- Fit labels and Vim mapping constraints are chinuu recommendations, not Notion claims.

## Sources
- Keyboard shortcuts — Notion Help: https://www.notion.com/help/keyboard-shortcuts
- Intro to writing & editing in Notion: https://www.notion.com/help/writing-and-editing-basics
- Types of content blocks: https://www.notion.com/help/guides/types-of-content-blocks
- Columns, headings & dividers: https://www.notion.com/help/columns-headings-and-dividers
- Style & customize your Notion page: https://www.notion.com/help/customize-and-style-your-content
- Embeds, bookmarks & link mentions in Notion: https://www.notion.com/help/embed-and-connect-other-apps
- Create a subpage in Notion: https://www.notion.com/help/create-a-subpage
- Navigate Notion with the sidebar: https://www.notion.com/help/navigate-with-the-sidebar
- Intro to workspaces: https://www.notion.com/help/intro-to-workspaces
- Start with a Notion template: https://www.notion.com/help/start-with-a-template
- Create & use buttons in Notion: https://www.notion.com/help/buttons
- Database templates in Notion: https://www.notion.com/help/database-templates
- Database views, filters, sorts & groups: https://www.notion.com/help/views-filters-and-sorts

---

# Triage roadmap (chinuu, orchestrator)

Cross-referenced against the current state: @chinuu/editor already ships live-preview decorations, vim mode, math (katex), tables, task lists, links, wikilinks, images and themes; the desktop shell has folder open, tree, git panel, atomic save. Milestones below close the gaps, smallest first.

## M3 Editing modes and navigation
Source/live toggle, reading view, outline tab (headings of active note, click to jump), focus mode, typewriter mode, word count in the status bar. Typora/Obsidian: adopt.

## M4 Files workflow
Quick open (Ctrl+P fuzzy over index), recent files, note tabs (multiple open notes), create/rename/move/trash from the tree, unsaved-draft recovery. Typora: adopt/adapt.

## M5 Writing surface
Mermaid diagrams, TOC generation, GitHub alert callouts, table editing polish, frontmatter display, folder content search (new core search command + results panel). Typora/Obsidian/Notion: adapt.

## M7 Command palette and shortcuts
Command palette (Ctrl+Shift+P) over all app commands, remappable bindings, insert-mode slash insert menu (Notion: adapted, never in vim normal mode). Typora 2.0/Obsidian/Notion converge here: adopt.

## M6 Workspace intelligence
Wikilinks resolved within the open workspace, backlinks panel, tags index, global search with query syntax, quick switcher. Obsidian: adapted to no-vault, workspace-scoped.

## M8 Export
PDF/HTML native export; optional Pandoc bridge detected at runtime. Typora: adopt/adapt.

## Explicit skips
Smart punctuation, flow mode, multi-column layouts, databases/boards, cloud embeds, image uploaders, teamspaces/sharing, starred (superseded by bookmarks/favorites), vault architecture.

Proposed order: M3 -> M4 -> M5 -> M7 -> M6 -> M8.
