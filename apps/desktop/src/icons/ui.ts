import { createRawSnippet, type Snippet } from "svelte";

function glyph(body: string): Snippet {
  return createRawSnippet(() => ({
    render: () =>
      `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`,
  }));
}

export const iconChevronRight = glyph('<path d="M6 3.5 10.5 8 6 12.5" />');

export const iconChevronDown = glyph('<path d="M3.5 6 8 10.5 12.5 6" />');

export const iconFolder = glyph(
  '<path d="M1.5 4.5a1 1 0 0 1 1-1h3l1.5 1.5h6a1 1 0 0 1 1 1v6.5a1 1 0 0 1-1 1h-10.5a1 1 0 0 1-1-1z" />',
);

export const iconFolderOpen = glyph(
  '<path d="M1.5 4.5a1 1 0 0 1 1-1h3l1.5 1.5h5.5a1 1 0 0 1 1 1v1.5" />' +
    '<path d="M1.5 12.5l1.7-5.25a1 1 0 0 1 .95-.7h9.6a1 1 0 0 1 .96 1.28l-1.5 4.67z" />',
);

export const iconRefresh = glyph(
  '<path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9" />' + '<path d="M13.5 2.5v3h-3" />',
);

export const iconClose = glyph('<path d="M4 4l8 8M12 4l-8 8" />');

export const iconGitBranch = glyph(
  '<circle cx="4.5" cy="3.5" r="1.5" />' +
    '<circle cx="4.5" cy="12.5" r="1.5" />' +
    '<circle cx="11.5" cy="5.5" r="1.5" />' +
    '<path d="M4.5 5v6M11.5 7v.5a3 3 0 0 1-3 3h-4" />',
);

export const iconThemeSwatch = glyph(
  '<rect x="2.5" y="2.5" width="11" height="11" rx="2" />' +
    '<path d="M2.5 8h11M8 2.5v11" />',
);

export const iconPlus = glyph('<path d="M8 3v10M3 8h10" />');

export const iconMinus = glyph('<path d="M3 8h10" />');

export const iconDiscard = glyph(
  '<path d="M4 6h5.5a3.5 3.5 0 1 1 0 7H7" />' +
    '<path d="M6.5 3.5 4 6l2.5 2.5" />',
);

export const iconCheck = glyph('<path d="M3 8.5 6.5 12 13 4.5" />');

export const iconSearch = glyph(
  '<circle cx="7" cy="7" r="4.5" />' + '<path d="M10.5 10.5 14 14" />',
);

export const iconArrowLeft = glyph(
  '<path d="M13 8H3" />' + '<path d="M7.5 3.5 3 8l4.5 4.5" />',
);

export const iconPin = glyph(
  '<path d="M5.5 2.5h5l-.6 3.4 2.1 2.1v1h-8v-1l2.1-2.1z" />' +
    '<path d="M8 9v4.5" />',
);

export const iconTag = glyph(
  '<path d="M2.5 8.2V3.5a1 1 0 0 1 1-1h4.7l5.3 5.3a1 1 0 0 1 0 1.4l-4.7 4.7a1 1 0 0 1-1.4 0z" />' +
    '<circle cx="5.5" cy="5.5" r="1" />',
);

export const iconLayout = glyph(
  '<rect x="2.5" y="2.5" width="11" height="11" rx="1.5" />' +
    '<path d="M6 2.5v11M6 6.5h7.5" />',
);

export const iconFileText = glyph(
  '<path d="M4 2.5h5l3 3v8H4z" />' + '<path d="M9 2.5v3h3M6 8h4M6 10.5h4" />',
);

export const iconProperties = glyph(
  '<path d="M2.5 4h11M2.5 8h11M2.5 12h11" />' +
    '<circle cx="5" cy="4" r="1.2" />' +
    '<circle cx="10.5" cy="8" r="1.2" />' +
    '<circle cx="6.5" cy="12" r="1.2" />',
);

export const iconNewFile = glyph(
  '<path d="M4 2.5h5l3 3v8H4z" />' + '<path d="M9 2.5v3h3M8 7.5v3M6.5 9h3" />',
);

export const iconNewFolder = glyph(
  '<path d="M1.5 4.5a1 1 0 0 1 1-1h3l1.5 1.5h6a1 1 0 0 1 1 1v6.5a1 1 0 0 1-1 1h-10.5a1 1 0 0 1-1-1z" />' +
    '<path d="M8 7v4M6 9h4" />',
);

export const iconSave = glyph(
  '<path d="M3 2.5h8l2 2v9H3z" />' +
    '<path d="M5.5 2.5v3.5h4V2.5M5 13.5v-4h6v4" />',
);

export const iconEdit = glyph(
  '<path d="M3 13l.7-3.2L10.8 2.7a1 1 0 0 1 1.4 0l1.1 1.1a1 1 0 0 1 0 1.4L6.2 12.3z" />' +
    '<path d="M9.8 3.8l2.4 2.4" />',
);

export const iconCopy = glyph(
  '<rect x="5.5" y="5.5" width="8" height="8" rx="1" />' +
    '<path d="M10.5 5.5V4a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v5.5a1 1 0 0 0 1 1h1.5" />',
);

export const iconCut = glyph(
  '<circle cx="4.5" cy="12" r="1.5" />' +
    '<circle cx="11.5" cy="12" r="1.5" />' +
    '<path d="M5.5 10.8 11 3M10.5 10.8 5 3" />',
);

export const iconPaste = glyph(
  '<rect x="3.5" y="3.5" width="9" height="10" rx="1" />' +
    '<path d="M6 3.5V2.5h4v1M6 7h4M6 9.5h4M6 12h2.5" />',
);

export const iconUndo = glyph(
  '<path d="M5.5 3 2.5 6l3 3" />' + '<path d="M2.5 6H9a3.5 3.5 0 0 1 0 7H6" />',
);

export const iconRedo = glyph(
  '<path d="M10.5 3 13.5 6l-3 3" />' +
    '<path d="M13.5 6H7a3.5 3.5 0 0 0 0 7h3" />',
);

export const iconQuit = glyph(
  '<path d="M8 2v6" />' + '<path d="M4 4a5.5 5.5 0 1 0 8 0" />',
);

export const iconCommand = glyph('<path d="M3 4.5l4 3.5-4 3.5M8.5 12H13" />');

export const iconHelp = glyph(
  '<circle cx="8" cy="8" r="5.5" />' +
    '<path d="M6.3 6.2a1.7 1.7 0 0 1 3.3.5c0 1.1-1.6 1.4-1.6 2.4" />' +
    '<path d="M8 11.6h.01" />',
);

export const iconInfo = glyph(
  '<circle cx="8" cy="8" r="5.5" />' + '<path d="M8 7.2v3.8M8 5.1h.01" />',
);

export const iconKeyboard = glyph(
  '<rect x="2" y="4" width="12" height="8" rx="1.5" />' +
    '<path d="M4.5 6.5h.01M7 6.5h.01M9.5 6.5h.01M12 6.5h.01M5 9.5h6" />',
);

export const iconSelectAll = glyph(
  '<rect x="2.5" y="2.5" width="11" height="11" rx="1.5" />' +
    '<path d="M5.5 5.5h5v5h-5z" />',
);

export const iconTrash = glyph(
  '<path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.7 9h5.6l.7-9M6.8 7v4M9.2 7v4" />',
);

export const iconUnpin = glyph(
  '<path d="M5.5 2.5h5l-.6 3.4 2.1 2.1v1h-8v-1l2.1-2.1z" />' +
    '<path d="M8 9v4.5M3 13L13 3" />',
);

export const UI_ICONS: Record<string, Snippet> = {
  "chevron-right": iconChevronRight,
  "chevron-down": iconChevronDown,
  folder: iconFolder,
  "folder-open": iconFolderOpen,
  refresh: iconRefresh,
  close: iconClose,
  "git-branch": iconGitBranch,
  "theme-swatch": iconThemeSwatch,
  plus: iconPlus,
  minus: iconMinus,
  discard: iconDiscard,
  check: iconCheck,
  search: iconSearch,
  "arrow-left": iconArrowLeft,
  pin: iconPin,
  unpin: iconUnpin,
  tag: iconTag,
  layout: iconLayout,
  "file-text": iconFileText,
  "new-file": iconNewFile,
  "new-folder": iconNewFolder,
  save: iconSave,
  edit: iconEdit,
  copy: iconCopy,
  "copy-path": iconCopy,
  cut: iconCut,
  paste: iconPaste,
  undo: iconUndo,
  redo: iconRedo,
  quit: iconQuit,
  command: iconCommand,
  help: iconHelp,
  info: iconInfo,
  keyboard: iconKeyboard,
  "select-all": iconSelectAll,
  trash: iconTrash,
  properties: iconProperties,
};

export function uiIcon(iconId: string): Snippet {
  return UI_ICONS[iconId] ?? iconFolder;
}
