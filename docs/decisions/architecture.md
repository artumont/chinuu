# Architecture

How the app is put together.

```mermaid
flowchart LR
    UI["Svelte app (apps/desktop)"] --> API["@chinuu/api (typed bindings)"] --> CMD["Rust commands (desktop crate)"]
    CMD --> CORE["chinuu-core fileio"] --> FS[("files on disk")]
    CMD --> GIT["git2 status"]
    UI --> ED["@chinuu/editor (CodeMirror 6 + vim)"]
```

- The desktop app is Tauri 2 with a Svelte 5 + Vite frontend (apps/desktop). The editor is its own CodeMirror 6 package (@chinuu/editor), and all file operations go through the Rust core (chinuu-core).
- The Rust layer exposes thin commands over the core. Data crosses to the frontend as camelCase JSON, and every error arrives as a simple { kind, message } object the UI can match on.
- Every file gets an id: a UUIDv5 derived from its canonical absolute path. Writer and indexer agree on it, so a note opened from the editor and the same note found by indexing always share the same id.
- Saving a note writes to a temporary sibling file first and then renames it onto the real one. A crash or a full disk mid-save never destroys the original content.
- The folder index respects .gitignore even when the folder is not a git repository, and skips hidden files and symlinks.
- Local images render through Tauri's asset protocol (scope open to any path, since the whole product is about opening arbitrary folders) plus a resolver that joins relative paths against the open note's folder. Remote, data: and blob: images stay allowed by the CSP.
- Git status runs in the desktop crate with git2, not in the core. When a file is both staged and modified, the working tree state wins, because that is what the user needs to act on next.
