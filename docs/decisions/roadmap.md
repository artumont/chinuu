# Roadmap

Where the project is going and the scope decisions for upcoming milestones.

```mermaid
flowchart LR
    M2["M2 / M2.5 / M2.6 done: shell, git, themes, icons, layout, palette, tabs, autosave, config"] --> M3["M3: view modes + outline"]
    M3 --> M4["M4: files workflow"]
    M4 --> M5["M5: writing surface"]
    M5 --> M7["M7: palette extras"]
    M7 --> M6["M6: workspace intelligence"]
    M6 --> M8["M8: export"]
```

## Milestone order

1. **M3**: editing modes (source/live toggle, reading view, focus, typewriter, word count) and the outline tab.
2. **M4**: files workflow (quick open, recents, file operations from the tree, draft recovery).
3. **M5**: writing surface (Mermaid, TOC, callouts, folder search).
4. **M7**: palette extras.
5. **M6**: workspace intelligence (wikilinks, backlinks, global search).
6. **M8**: export.

Shipped ahead of those slots: Mermaid diagrams, frontmatter metadata editing and completion, math, tables, wiki links, wiki and Markdown image embeds, image preview tabs, and drag and drop media import.

## Out of scope

Features skipped on purpose because they conflict with plain Markdown or local-first behavior:

- Smart punctuation that mutates source text.
- Flow mode that blocks undo.
- Multi-column layouts and databases without a Markdown representation.
- Cloud embeds and image uploaders that require external services.
- Vault-shaped features.

## M4 scope

- Core gets rename and folder operations: create, rename, and move.
- Deleting from the tree sends files to the system trash, not permanent deletion. A settings toggle controls confirmation.
- Unsaved drafts are stored by Rust in the app data directory, keyed by note id, and offered for recovery on startup.
- Quick open runs over the folder index in the frontend, with recent files first and a small fuzzy matcher for the rest.

## M5 scope

- Folder search walks the tree with the same ignore rules as the indexer and matches case-insensitive substrings. Regex can come later.
- The CodeMirror `search()` extension provides find-and-replace plus a folder-wide results panel that opens notes at the match.
- Frontmatter, GitHub alert callouts, TOC heading extraction, and table polish follow the existing feature model used by math and code blocks.

## Research

Feature research lives in [`docs/specs/parity.md`](../specs/parity.md), with Typora, Obsidian, and Notion catalogs and fit labels.
