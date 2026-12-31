![chinuu banner](docs/assets/banner.svg)

Local-first Markdown desktop editor that works directly on folders of plain files. Notes stay as normal `.md` files on disk; there is no database or proprietary vault format. Built with Tauri 2, Svelte 5, CodeMirror 6, and Rust.

![chinuu desktop editor](docs/assets/editor.png)

Editor view with Manager sidebar, live Markdown preview, inline image embed, and git changes panel.

## Features

### Editor

- Vim-first CodeMirror 6 editor with modal editing and live Vim mode reporting.
- Live preview that renders Markdown in place and reveals source under the caret.
- Reading mode with read-only transactions.
- Tabs with per-note state, dirty tracking, and unsaved-change prompts.
- Command palette on `:`, with fuzzy search and registered commands.
- Autosave by default (800 ms after typing, on tab switch, and on window blur), with a manual-save setting.
- Atomic note saves: writes go to a temporary sibling file and rename over the target.
- Chinuu Light, Chinuu Dark, Tokyo Night, Tokyo Night Light, and Tokyo Night Storm themes.

### Markdown

- GitHub-flavored Markdown tables, task lists, headings, links, inline code, and fenced code blocks.
- Fenced code blocks with a language header, SVG language icon, language picker, and line numbers.
- KaTeX math and Mermaid diagrams rendered inline.
- YAML frontmatter properties, metadata completion, and a metadata editor modal.
- Wiki links (`[[Note]]`) and workspace file links.
- Wiki image embeds (`![[image.png]]`) and Markdown image embeds, resolved relative to the note with a fallback to the note's `media/` folder.
- Drag and drop of files and images into the editor. Images are copied into the note's `media/` folder when outside the workspace; files insert encoded Markdown references.

### Workspace

- Start dashboard with quick actions and persistent recent folders.
- Opens any folder without converting it into a vault.
- Gitignore-aware file tree that skips hidden files and symlinks. The Files panel supports keyboard navigation, `?` for its keybindings help overlay, `.` to set the tree root to a hovered folder, and `Backspace` to move the tree root up one level.
- Manager panel with notes, shortcuts, recent files, tags, properties, and folder tree.
- Git status, staging, discard, commit, and push panel. Repository state uses `git2`; pushes use the system `git` CLI.
- Resizable left and right panel zones with persisted layout state.
- User settings stored in `localStorage` and workspace overrides stored in `.chinuu-workspace`.
- Settings open as an editor tab, covering appearance, editor, keybindings, files, layout, and plugins.
- Pending key chords show a which-key overlay with the available next keys, commands, and descriptions.

### Images

![chinuu image preview tab](docs/assets/image-preview.png)

Image files open in an asset-backed preview tab instead of being read as UTF-8 text.

## Status

Early development. The desktop app currently covers folder opening, recent folders, file tree, Markdown editing, tabs, autosave, themes, metadata, wiki links, images, image previews, drag and drop, git status, commit and push, and settings. Remaining work is tracked in [`docs/decisions/roadmap.md`](docs/decisions/roadmap.md).

## Project layout

| Path                     | Contents                                                                  |
| ------------------------ | ------------------------------------------------------------------------- |
| `apps/desktop`           | Tauri 2 + Svelte 5 desktop shell, panels, workspace UI, and Rust commands |
| `packages/chinuu-editor` | CodeMirror 6 Markdown editor, live preview, features, and themes          |
| `packages/chinuu-api`    | Typed bindings for Tauri commands, command registry, and settings types   |
| `packages/chinuu-core`   | Rust file I/O core: indexing, reading, writing, renaming, media import    |
| `docs/decisions`         | Architecture, UI, config, key model, and roadmap notes                    |
| `docs/specs/parity.md`   | Feature research and scope reference                                      |

## Development

Requirements: Node 24, pnpm 10, Rust stable, and the Tauri system dependencies listed in [`.github/workflows/pr-lint-test.yml`](.github/workflows/pr-lint-test.yml).

```sh
pnpm install
pnpm --filter desktop exec tauri dev
```

Run tests:

```sh
pnpm --filter @chinuu/editor test
pnpm --filter desktop test
cargo test --workspace
```

Run checks:

```sh
pnpm --filter @chinuu/api lint
pnpm --filter @chinuu/api typecheck
pnpm --filter @chinuu/editor lint
pnpm --filter @chinuu/editor typecheck
pnpm --filter desktop lint
pnpm --filter desktop typecheck
pnpm --filter desktop build
cargo fmt --all -- --check
cargo clippy --workspace --all-targets --all-features -- -D warnings
```
