# @chinuu/api

Shared TypeScript API layer for chinuu. It provides typed Tauri command wrappers, data contracts, the command registry, keybinding helpers, and metadata definitions.

This is a private workspace package imported by `apps/desktop` and the editor integration.

## Modules

| Module           | Responsibility                                                                                          |
| ---------------- | ------------------------------------------------------------------------------------------------------- |
| `files.ts`       | Tauri `invoke` wrappers for notes, folders, indexing, metadata, media import, git, and trash operations |
| `devtools.ts`    | Devtools command wrapper                                                                                |
| `commands.ts`    | Command registry, typed arguments, execution, and fuzzy matching                                        |
| `keybindings.ts` | Chord and key sequence parsing, matching, resolution, conflicts, and validation                         |
| `metadata.ts`    | Metadata field registry, value normalization, parsing, and card presentation rules                      |
| `types.ts`       | Shared data contracts: files, folders, index nodes, note content, git entries, errors                   |

## Usage

```ts
import { indexFolder, openNote, saveNote } from "@chinuu/api";

const index = await indexFolder("/path/to/notes");
const note = await openNote(index.rootPath + "/Note.md");
await saveNote(note.file.path, note.content);
```

## Contracts

- Rust Tauri commands return camelCase JSON matching the interfaces in `types.ts`.
- Errors arrive as `{ kind, message }` objects.
- `commands.ts`, `keybindings.ts`, and `metadata.ts` are pure modules with no DOM or framework dependency so the shell, editor, and future plugin runtimes can share them.
- Registering commands and metadata fields supports dynamic providers and change listeners.

## Scripts

```sh
pnpm --filter @chinuu/api lint
pnpm --filter @chinuu/api typecheck
pnpm --filter @chinuu/api exec prettier --check .
```
