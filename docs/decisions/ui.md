# UI

How the desktop interface is laid out and styled.

```mermaid
flowchart TD
    subgraph Window
        subgraph L["Left side zone (resizable)"]
            M["Manager"] --- F["Files"] --- G["Git"]
        end
        E["Editor area: note tab, image preview tab, or settings tab"]
        subgraph R["Right side zone (optional, resizable)"]
            P["Panels moved from the left zone"]
        end
    end
```

## Layout

- Panels register in the layout store and live in resizable left and right side zones. Current panels are Manager, Files, and Git.
- Sidebar width is clamped between 180 px and 40% of the window.
- Panels can move between zones, hide through the Layout menu, and return through the same menu.
- The layout, panel order, active panel per zone, and widths are persisted in user config and overridden by `.chinuu-workspace` when present.
- The editor area holds note tabs, image preview tabs, and the settings tab.

## Panels

- **Manager**: notes overview and card browser with shortcuts, recent files, folder notes, tags, and properties. Notes and folders can be dragged onto folder rows, breadcrumbs, and folder sections to move them.
- **Files**: gitignore-aware file tree. Folders start collapsed, expansion state persists per workspace, and the tree supports keyboard navigation and drag to move entries into folders. Press `?` for the Files keybindings help overlay, `.` to set the tree root to the hovered folder, and `Backspace` to move the tree root up one level (selecting the previous root) until the workspace root.
- **Git**: working tree and staged changes, commit message input, and commit action.

## Editor area

- Notes open in tabs with dirty indicators and unsaved-change prompts.
- Only one CodeMirror instance exists at a time; switching note tabs swaps document state.
- Image files open in an image preview tab instead of a note tab.
- Settings open as a regular tab in the editor area.
- Pending key chords show a which-key overlay with available next keys, commands, and descriptions for the active mode and focused panel.

## Icons and themes

- Icons are vendored SVG files, not icon fonts or emoji.
- File-type icon colors follow the mini.icons model and are painted by the active theme.
- Themes recolor editor syntax, UI chrome, and file icons together.
- Built-in themes include Chinuu Light, Chinuu Dark, Tokyo Night, Tokyo Night Light, and Tokyo Night Storm. Tokyo Night Light uses the light icon palette.

## Settings

- Open settings with `Ctrl+,` or the command palette.
- Settings sections are Appearance, Editor, Keybindings, Files, Layout, and Plugins.
- Metadata fields are edited from the metadata modal and file tree actions, not from a dedicated settings section.
- Settings can target User or Workspace scope. Workspace values are stored in `.chinuu-workspace`.
