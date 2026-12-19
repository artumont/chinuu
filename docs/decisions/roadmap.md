# Roadmap

Where the project is going.

```mermaid
flowchart LR
    M2["M2/M2.5 done: git panel, nvim nav, themes, icons, layout zones"] --> M26["M2.6: : palette, tabs, autosave, config"] --> M3["M3: view modes + outline"] --> M4["M4: files workflow"] --> M5["M5: writing surface"] --> M7["M7: palette extras"] --> M6["M6: wikilinks + global search"] --> M8["M8: export"]
```

- Milestone order: M3 editing modes (source/live toggle, reading view, focus, typewriter, word count) and the outline tab, then M4 files workflow (quick open, recents, file operations from the tree, draft recovery), then M5 writing surface (mermaid, TOC, callouts, folder search), then M7 palette extras, M6 workspace intelligence (wikilinks, backlinks, global search) and M8 export.
- Some things are skipped on purpose because they fight the product: smart punctuation (mutates source), flow mode (blocks undo), multi-column layouts and databases (no markdown representation), cloud embeds and image uploaders (need services), and anything vault-shaped.
- The feature research for all of this lives in docs/specs/parity.md, with Typora, Obsidian and Notion catalogs and fit labels.

## M4 scope decisions

- The core gains a rename command and folder operations (create, rename, move), since moving today only works between directories and keeps the file name.
- Deleting from the tree sends files to the system trash, not straight to oblivion; a settings toggle decides whether to ask first.
- Unsaved drafts are stored by Rust in the app data directory, keyed by the note id, so a crash never loses work. The list is offered for recovery on startup.
- Quick open runs over the folder index in the frontend, with recent files first and a small fuzzy matcher for the rest.

## M5 scope decisions

- Folder search walks the tree with the same ignore rules as the indexer and matches case-insensitive substrings for now; regex can come later.
- The real CodeMirror search() extension gets installed (today only its keymap exists, so find was broken), giving a find-and-replace bar plus a folder-wide results panel that opens notes at the match.
- Frontmatter, GitHub alert callouts, TOC heading extraction and table polish become editor features, written like the existing math and code-block features. (Mermaid originally lived here but shipped early, in response to testing, with strict security and render-state keyed by widget DOM.)
