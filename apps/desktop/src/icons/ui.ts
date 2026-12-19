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
};

export function uiIcon(iconId: string): Snippet {
  return UI_ICONS[iconId] ?? iconFolder;
}
