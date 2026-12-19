# UI

How the interface looks and behaves.

```mermaid
flowchart TD
    subgraph Window
        subgraph L["Left zone (resizable)"]
            F["Files"] --- G["Git"] --- O["Outline"]
        end
        E["Editor: tab strip + one CodeMirror instance"]
        subgraph R["Right zone (optional, any panel dragged here)"]
            A["panels"]
        end
        S["Status bar: mode + word count"]
    end
```

- Icons are real SVG files from the devicon set, vendored into the repo: no icon fonts, no emoji. Their colors follow the mini.icons model (the same one the user's neovim setup uses): each file type belongs to a color category, and the active theme paints the categories. Switching themes recolors every icon instantly, nvim-style. The dark Tokyo Night themes use the tokyonight storm palette; Tokyo Night Light uses the light icon palette so icons stay legible on its light background.
- The file tree follows neo-tree: folders start collapsed, remembering what you expanded is persisted per workspace, and everything is reachable with the keyboard.
- The layout is modular like VSCode. Panels register in a layout store and live in side zones (left and right, editor in the middle). Tabs can be dragged to reorder or to move a panel to the other side, hidden panels come back through the Layout menu, and the sidebar edge can be dragged to resize it (minimum 180px, at most 40% of the window). The whole layout is persisted.
- Settings are not topbar chrome. They open as a tab in the editor area, VSCode settings style, via the command palette or Ctrl+Comma.
- The Manager panel is a Notion-style notes overview and card browser in the sidebar. Toggle it with View > File manager, Ctrl+Shift+M, or the Toggle file manager mode command; showing it from hidden widens the left sidebar to at least 320px, and toggling it off returns focus to Files.
