import {
  registerCommands,
  unregisterCommand,
  type ChinuuCommand,
} from "@chinuu/api";

/**
 * Actions the shell supplies to the command registry.
 *
 * Commands that need shell state close over these handlers; the registry itself
 * stays a plain package-level map with no knowledge of Svelte or Tauri.
 */
export interface AppCommandHandlers {
  save: () => void | Promise<void>;
  saveAll: () => void | Promise<void>;
  quitWindow: () => void | Promise<void>;
  forceQuitWindow: () => void | Promise<void>;
  quitApp: () => void | Promise<void>;
  forceQuitApp: () => void | Promise<void>;
  closeTab: () => void | Promise<void>;
  nextTab: () => void | Promise<void>;
  previousTab: () => void | Promise<void>;
  openSettings: () => void | Promise<void>;
  refreshFolder: () => void | Promise<void>;
  focusFiles: () => void | Promise<void>;
  focusGit: () => void | Promise<void>;
  toggleFileManager: () => void | Promise<void>;
  openDevtools: () => void | Promise<void>;
  clearSearchHighlight: () => void;
  toggleReadingView: () => void;
}

/**
 * Register the built-in app commands and return a cleanup that unregisters them.
 *
 * Toggles whose surface does not exist yet are still registered with a no-op
 * `run` so the palette stays complete; they are marked in their descriptions
 * rather than throwing.
 */
export function registerAppCommands(handlers: AppCommandHandlers): () => void {
  const commands: ChinuuCommand[] = [
    {
      id: "save",
      name: "Save",
      aliases: ["w", "save"],
      description: "Save the active note",
      run: handlers.save,
    },
    {
      id: "save-all",
      name: "Save all",
      aliases: ["wa"],
      description: "Save all modified notes",
      run: handlers.saveAll,
    },
    {
      id: "quit-close-window",
      name: "Quit window",
      aliases: ["q"],
      description: "Close this window",
      run: handlers.quitWindow,
    },
    {
      id: "quit-close-window-force",
      name: "Quit window (force)",
      aliases: ["q!"],
      description: "Close this window without saving",
      run: handlers.forceQuitWindow,
    },
    {
      id: "quit-app",
      name: "Quit app",
      aliases: ["qa"],
      description: "Quit chinuu",
      run: handlers.quitApp,
    },
    {
      id: "quit-app-force",
      name: "Quit app (force)",
      aliases: ["qa!"],
      description: "Quit chinuu without saving",
      run: handlers.forceQuitApp,
    },
    {
      id: "close-tab",
      name: "Close tab",
      aliases: ["bd"],
      description: "Close the active tab",
      run: handlers.closeTab,
    },
    {
      id: "next-tab",
      name: "Next tab",
      aliases: ["gt"],
      description: "Switch to the next editor tab",
      run: handlers.nextTab,
    },
    {
      id: "previous-tab",
      name: "Previous tab",
      aliases: ["gT"],
      description: "Switch to the previous editor tab",
      run: handlers.previousTab,
    },
    {
      id: "refresh-folder",
      name: "Refresh folder",
      aliases: ["e"],
      description: "Refresh the file tree and Git status",
      run: handlers.refreshFolder,
    },
    {
      id: "open-settings",
      name: "Open settings",
      aliases: ["settings", "pref"],
      description: "Open the settings tab",
      run: handlers.openSettings,
    },
    {
      id: "toggle-sidebar",
      name: "Toggle sidebar",
      description: "Toggle sidebar (not available yet)",
      run: () => {},
    },
    {
      id: "focus-files",
      name: "Focus files",
      description: "Focus the file tree",
      run: handlers.focusFiles,
    },
    {
      id: "focus-git",
      name: "Focus git",
      description: "Focus the Git panel",
      run: handlers.focusGit,
    },
    {
      id: "toggle-file-manager",
      name: "Toggle file manager mode",
      aliases: ["fm", "manager"],
      description: "Switch between the Files sidebar and the file manager view",
      run: handlers.toggleFileManager,
    },
    {
      id: "open-devtools",
      name: "Open developer tools",
      aliases: ["devtools", "inspect", "dev", "console"],
      description: "Open the web inspector for this window",
      run: handlers.openDevtools,
    },
    {
      id: "clear-search-highlight",
      name: "Clear search highlight",
      aliases: ["noh"],
      description: "Clear the current search highlight",
      run: handlers.clearSearchHighlight,
    },
    {
      id: "toggle-focus-mode",
      name: "Toggle focus mode",
      description: "Toggle focus mode (not available yet)",
      run: () => {},
    },
    {
      id: "toggle-typewriter",
      name: "Toggle typewriter",
      description: "Toggle typewriter scrolling (not available yet)",
      run: () => {},
    },
    {
      id: "toggle-reading-view",
      name: "Toggle reading view",
      description: "Switch between live editing and reading view",
      run: handlers.toggleReadingView,
    },
  ];

  registerCommands(commands);
  return () => {
    for (const command of commands) {
      unregisterCommand(command.id);
    }
  };
}
