# @chinuu/core

Rust file I/O core for chinuu. The desktop Tauri commands call into this crate; the crate has no Tauri dependency.

## Modules

| Module | Responsibility |
| --- | --- |
| `fileio/reader.rs` | File and folder metadata, `read_string`, and binary-safe `read_bytes` |
| `fileio/writer.rs` | Create files and folders, atomic `write_string` and `write_bytes` |
| `fileio/manager.rs` | Rename, copy, move, media import, trash, and permanent deletion |
| `fileio/indexer.rs` | Folder indexing with `.gitignore`, hidden-file, and symlink rules |
| `fileio/types.rs` | `File`, `Folder`, `FsNode`, `FsIndex`, and the UUIDv5 namespace |
| `fileio/errors.rs` | `ChinuuFileIoError` variants and IO path context |

## Behavior

- File and folder ids are UUIDv5 values derived from canonical absolute paths.
- Writes go to a temporary sibling file and rename over the target so partial writes do not destroy existing content.
- `import_file` copies a file into a destination directory, creates the directory when missing, and picks collision-safe names such as `photo-1.jpg`. A file already in the destination is returned unchanged.
- Indexing respects `.gitignore` even outside a git repository, and skips hidden files and symlinks.
- Deleting through `delete_file` and `delete_folder` uses the system trash; `delete_permanently` bypasses it.

## Consumers

- `apps/desktop/src-tauri` exposes these operations as Tauri commands.
- `@chinuu/api` provides the typed TypeScript bindings used by the desktop frontend.
