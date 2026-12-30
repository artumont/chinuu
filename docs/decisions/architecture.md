# Architecture

How the desktop app, editor package, API layer, and Rust core fit together.

```mermaid
flowchart LR
    UI["apps/desktop (Svelte 5)"] --> API["@chinuu/api (typed bindings)"]
    UI --> ED["@chinuu/editor (CodeMirror 6 + vim)"]
    API --> CMD["Rust commands (Tauri)"]
    CMD --> CORE["chinuu-core (file I/O)"]
    CORE --> FS[("files on disk")]
    CMD --> GIT["git2 status"]
```

## Packages

| Path                     | Package          | Role                                                                                                        |
| ------------------------ | ---------------- | ----------------------------------------------------------------------------------------------------------- |
| `apps/desktop`           | `desktop`        | Tauri 2 shell with Svelte 5 + Vite frontend, panels, tabs, workspace state, command palette, settings       |
| `packages/chinuu-editor` | `@chinuu/editor` | CodeMirror 6 Markdown editor, live preview decorations, vim keymap, images, links, math, Mermaid, themes    |
| `packages/chinuu-api`    | `@chinuu/api`    | Typed Tauri command wrappers, shared data contracts, command registry, keybinding model, metadata registry  |
| `packages/chinuu-core`   | `chinuu-core`    | Rust file I/O core for reading, writing, indexing, renaming, moving, copying, importing, and deleting files |

## Frontend to backend

- The Svelte app calls Rust commands through `invoke` wrappers in `@chinuu/api`.
- Data crosses the boundary as camelCase JSON.
- Errors cross as `{ kind, message }` objects that the UI matches on.
- The editor package knows nothing about the filesystem or Tauri. The desktop app supplies resolvers and openers for images, wiki links, and file links.

## File identity and writes

- Every file and folder gets a UUIDv5 derived from its canonical absolute path. The writer and indexer use the same namespace, so the same path always gets the same id.
- Saving writes to a temporary sibling file first, then renames it over the target. A crash or full disk mid-save leaves the previous file intact.
- The core separates `read_string` from `read_bytes`. Binary files such as images are not decoded as UTF-8 text.

## Indexing

- `index_folder` walks a folder into a flat index keyed by file id.
- The walker respects `.gitignore` even outside a git repository, and skips hidden files and symlinks.
- The file tree and file manager read from the same index.

## Images and drag and drop

- The editor parses both Markdown image syntax and wiki image embeds (`![[image.png]]`, `![[image.png|alt]]`).
- Image destinations resolve relative to the open note first, then fall back to `<noteDir>/media/<name>` when that file exists.
- Local images load through Tauri's asset protocol using `convertFileSrc`. The CSP also permits remote, `data:`, and `blob:` images.
- Opening an image file uses `file_metadata` and an asset-backed image preview tab instead of loading it through `open_note`.
- Native drag and drop uses Tauri's `onDragDropEvent`, maps the drop point to a CodeMirror document position, and inserts the resulting Markdown at the caret.
- External images are copied into `<noteDir>/media` by `import_media` with collision-safe names. Existing workspace images are referenced in place. Other files insert encoded Markdown reference links.

## Moving files and folders

- Dragging a note or folder onto a folder row, breadcrumb, or folder section moves it into that folder with a filesystem move. The Files panel and Manager support the same drop targets.
- Order inside a folder stays alphabetical from `tree.ts`. Chinuu does not persist a separate manual order in workspace config; the filesystem layout is the single source of truth.
- Drops into the current parent folder are ignored, and moving a folder into itself or a descendant is rejected in the UI and in `move_folder`.
- Existing files are never overwritten by a move. Open tabs and editor state are repointed to the new path after a move.

## Git

- Git status runs in the desktop crate with `git2`, not in `chinuu-core`.
- Staged and working tree states are reported separately. When a file has both, the working tree state takes precedence.
- The Git panel exposes status entries and commit actions for the open folder.
