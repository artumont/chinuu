# Editor and key model

How editing, keyboard navigation, and inline rendering work.

## Vim-first editor

- Modal editing is the primary way to use chinuu. Vim keybindings are installed unconditionally and normal mode is the starting state.
- The shell leaves editor keys alone, except `Ctrl+W`, which is the window prefix for moving between panels.
- The editor reports mode changes through `vimModeCallback` using vim's names: `normal`, `insert`, `visual`, and `replace`.

## Panel navigation

- Panels use neovim-style navigation: `j`/`k` and arrows move selection, `gg` and `G` jump to top and bottom, `Enter` opens the selection, and `h`/`l` collapse or expand items in the file tree.
- `Ctrl+W` enters the window prefix. Follow with `h`, `l`, or `w` to focus or cycle panels.

## Command palette

- CodeMirror's built-in ex prompt is disabled. Typing `:` in normal mode opens chinuu's command palette with fuzzy search.
- Commands are registered in `@chinuu/api`, which also backs menu actions, keybindings, and future plugin commands.
- Common ex-style aliases still work, including `:w` for save and `:qa` for quit-all.

## Tabs

- Notes open in tabs, but there is only ever one CodeMirror instance. Switching tabs swaps document state.
- `gt`/`gT` and `Ctrl+Tab` move between tabs.
- Closing a tab with unsaved changes asks for confirmation first.

## View modes

- **Live** renders Markdown in place and reveals source while the caret is inside a construct.
- **Reading** renders without exposing source and blocks edits through a transaction filter.
- Reading mode disables interactive controls such as table handles, checkboxes, and editor mutations.

## Inline rendering

- Rendering is drawn as CodeMirror decorations over the source text; the document bytes never change.
- Images, links, tables, task lists, math, frontmatter, and wiki links reveal source when the caret enters them.
- Mermaid fenced blocks render in place with `securityLevel: strict` and no `innerHTML` of user content. Invalid diagrams show an error note. Render state is keyed by widget DOM because CodeMirror swaps widget instances.
