# Config

How settings are layered, persisted, and applied.

```mermaid
flowchart LR
    D["Defaults"] --> U["User settings (localStorage)"] --> W["Workspace settings (.chinuu-workspace)"] --> E["Effective config"]
```

## Layers

- **Defaults**: built-in `defaultConfig()` values.
- **User settings**: stored in `localStorage` under `chinuu.config.v1`. They apply across all folders.
- **Workspace settings**: stored in `.chinuu-workspace` at the open folder root. The file is hidden from the file tree.
- **Effective config**: user settings with workspace keys overriding matching keys. Workspace values win per key, not per section.

## Config sections

| Section       | Keys                                                                         |
| ------------- | ---------------------------------------------------------------------------- |
| `appearance`  | `theme`                                                                      |
| `editor`      | `defaultViewMode`, `defaultFocusMode`, `defaultTypewriterMode`, `vimEnabled` |
| `files`       | `autosave.enabled`, `confirmOnDelete`, `defaultNewNoteExtension`, `pinned`   |
| `layout`      | `zones`, `hiddenPanels`, `activePanels`, `widths`                            |
| `keybindings` | `leader`, `timeoutMs`, `bindings`                                            |
| `plugins`     | free-form record for future plugin settings                                  |

`defaultFocusMode`, `defaultTypewriterMode`, and `vimEnabled` are reserved values shown as unavailable in settings until those editor modes exist. Vim keybindings are always installed.

## Layout persistence

- Layout changes update the user layout baseline and, when the workspace file already exists, the workspace layout.
- Layout changes do not create a missing `.chinuu-workspace` file.
- New folders without a workspace layout inherit the latest user layout.
- A workspace file with a layout overrides the user baseline.
- Layout state includes side zones, panel order, hidden panels, active panel per zone, and side zone widths.

## Autosave

- Enabled by default.
- Saves fire about 800 ms after typing stops and immediately on tab switch, note change, or window blur.
- Disabling autosave switches to manual saves through `:w`, `Ctrl+S`, or the save command.

## Workspace file behavior

- Invalid `.chinuu-workspace` JSON falls back to user settings and reports the parse error in the UI.
- A missing workspace file leaves the folder writable; the app creates the file when a workspace-scoped setting changes. Layout-only changes do not create it.

## Migration

- The theme used to live under `chinuu.theme` and older config under `chinuu.config`.
- On first run with the current config store, legacy values migrate into `chinuu.config.v1`.
