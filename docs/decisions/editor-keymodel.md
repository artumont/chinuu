# Editor and keymodel

How editing and keyboard navigation work.

- The editor is vim-first: modal editing is the primary way to use chinuu. The shell never touches keys meant for the editor, with one exception: Ctrl+W, the window prefix, which the shell handles to move between panels (h/l/w to focus or cycle).
- Inside a panel, navigation works like neovim: j/k and the arrows move the selection, gg and G jump to the top and bottom, Enter opens the selection, and h/l collapses or expands folders in the file tree.
- CodeMirror's built-in ex prompt is disabled. Typing : in normal mode opens chinuu's own command palette instead, with fuzzy search like Obsidian or VSCode. The palette is backed by a command registry in @chinuu/api, which is also the foundation for a future plugin system. The nvim habits still work: :w saves, :qa quits all.
- Mermaid diagrams render in place: a fenced block with the mermaid info string becomes a diagram via the mermaid library (securityLevel strict, no innerHTML of user content), the source reveals when the caret enters the block, and a bad diagram shows an error note instead of breaking the editor. Render state lives at module level keyed by the widget DOM, because CodeMirror swaps widget instances freely and per-instance state was proven unsound.
- Notes open in tabs, but there is only ever one CodeMirror instance. Switching tabs swaps the document state, which keeps memory flat and switching instant. gt/gT and Ctrl+Tab move between tabs, and closing a tab with unsaved changes asks first.
