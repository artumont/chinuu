# chinuu

WIP. Local-first markdown editor with vim keybindings, for easy documentation. Think Typora-like editing without being vault-bound, running locally. Free and open source, all platforms.

## Status

Early development, not usable yet. Current state: desktop shell opens a folder, shows a gitignore-aware file tree, edits markdown with vim-mode CodeMirror, saves atomically.

## Layout

- `apps/desktop` - Tauri 2 + Svelte 5 shell
- `packages/chinuu-editor` - CodeMirror 6 markdown editor with vim mode
- `packages/chinuu-api` - typed Tauri command bindings
- `packages/chinuu-core` - Rust file I/O core
