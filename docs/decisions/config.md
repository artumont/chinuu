# Config

How settings work.

```mermaid
flowchart LR
    D["Defaults"] --> U["User settings (localStorage)"] --> W["Workspace settings (.chinuu-workspace)"] --> E["Effective config"]
```

- There are two layers with the same schema: user settings (stored in localStorage) and workspace settings (a .chinuu-workspace JSON file at the root of the opened folder, hidden from the file tree). The effective config is the user settings with the workspace file overriding anything it defines.
- Layout changes are saved to the workspace file while a workspace is open, and to user settings otherwise. That is what makes per-workspace layouts possible.
- The schema reserves a free-form plugins section. Future plugins will hang their settings there.
- Autosave is on by default: it fires 800ms after you stop typing, and also when switching tabs, changing notes or losing window focus. There is a settings toggle for people who prefer to save manually.
- The theme choice used to live under its own localStorage key; it migrates into the config store on first run.
