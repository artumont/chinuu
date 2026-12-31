import type { ViewUpdate } from "@codemirror/view";
import type { ViewMode } from "../core/viewMode/viewMode.ts";
import type { FrontmatterFieldSuggestion } from "../features/frontmatterCompletion.ts";
import type { ImageOpener, ImageResolver } from "../features/images.ts";
import type {
  FileLinkOpener,
  FileLinkResolver,
  WebLinkOpener,
} from "../features/links.ts";
import type { EditorFeature } from "../features/types.ts";
import type {
  WikiLinkOpener,
  WikiLinkResolver,
} from "../features/wikiLinks.ts";
import type { MenuSection } from "../menu/types.ts";
import type { ChinuuTheme } from "../theme/index.ts";
import type { EditorPendingKeys } from "./vimPending.ts";

export interface ClipboardAdapter {
  readText(): Promise<string>;
  writeText(text: string): Promise<void>;
}

export interface EditorOptions {
  /** Colour theme. Defaults to `chinuuLight`. */
  readonly theme?: ChinuuTheme;
  /** Feature set. Defaults to `defaultFeatures`; pass `[]` for bare markdown. */
  readonly features?: readonly EditorFeature[];
  /**
   * Extra right-click menu sections, appended after the features' own.
   *
   * The lightest way to add an action no feature object needed:
   *
   * ```ts
   * initEditor(parent, doc, {
   *   menu: [{
   *     id: "my-actions",
   *     label: "My actions",
   *     items: [{
   *       id: "uppercase",
   *       label: "Uppercase",
   *       run: ({ view }) => {
   *         const target = targetOf(view.state);
   *         const upper = view.state.sliceDoc(target.from, target.to).toUpperCase();
   *         view.dispatch({ changes: { from: target.from, to: target.to, insert: upper } });
   *       },
   *     }],
   *   }],
   * });
   * ```
   *
   * For anything that also needs parser support, decorations or keymaps, use
   * `EditorFeature.menu` instead so the whole capability plugs and unplugs
   * together.
   */
  readonly menu?: readonly MenuSection[];
  /** Presentation mode. Defaults to `"live"`. */
  readonly mode?: ViewMode;
  /** Blink the caret. Defaults to `true`. */
  readonly blinkCursor?: boolean;
  /**
   * Called whenever vim changes mode, for a status bar.
   *
   * `@replit/codemirror-vim` emits `vim-mode-change` on its own CM5 compatibility
   * object rather than through CM6 state, so it is passed straight on. The names are
   * vim's own: `normal`, `insert`, `visual` or `replace`.
   */
  readonly vimModeCallback?: (mode: string) => void;
  /**
   * Called when `:` is pressed in vim normal mode.
   *
   * The editor always suppresses `@replit/codemirror-vim`'s built-in ex prompt;
   * the host can open its own command palette here. Without a callback `:` is
   * consumed as a no-op. Insert mode still types a literal colon.
   */
  readonly onExPrompt?: () => void;
  /** Called for every CodeMirror update; the app uses it for per-tab dirty state. */
  readonly onUpdate?: (update: ViewUpdate) => void;
  /**
   * Called when Vim is waiting for the next key of a normal/visual sequence.
   * Receives null when the pending input clears.
   */
  readonly vimPendingCallback?: (pending: EditorPendingKeys | null) => void;
  /** Vim normal-mode `gt`: switch to the next editor tab. */
  readonly onNextTab?: () => void;
  /** Vim normal-mode `gT`: switch to the previous editor tab. */
  readonly onPreviousTab?: () => void;
  /**
   * System clipboard used by vim's `+` register and normal-mode paste.
   *
   * When supplied, `p` and `P` paste the host clipboard and yanks or deletes
   * keep it in sync. Without it the editor falls back to codemirror-vim's own
   * `navigator.clipboard` handling.
   */
  readonly clipboard?: ClipboardAdapter;
  /**
   * Maps an image path from the document onto something the webview can load.
   *
   * A note says `![fig](./fig.png)`, and that path is relative to the note rather
   * than to the application, so a webview cannot fetch it unaided. The desktop app
   * should return a Tauri `asset:` URL here; `tauriImageResolver` builds that
   * resolver from a host-supplied `convertFileSrc`. With nothing supplied the path
   * is used verbatim, which is right when a server publishes notes and their
   * images from one directory.
   */
  readonly resolveImage?: ImageResolver;
  /**
   * Called when a rendered image is pressed.
   *
   * The host decides how to preview it, for example by opening the resolved
   * asset in an image tab. Without it an inline image stays inert.
   */
  readonly openImage?: ImageOpener;
  /**
   * Maps a wiki link's target onto an `href`.
   *
   * `[[another-note]]` names a note rather than a location, so only the host knows
   * how a note maps onto a route or an app scheme the desktop app can return its
   * own scheme here and intercept the navigation. With nothing supplied the anchor
   * renders inert but styled: there is no path to guess.
   */
  readonly resolveWikiLink?: WikiLinkResolver;
  /**
   * Called when a wiki link is pressed, instead of letting the webview navigate.
   *
   * This is the option a Tauri app wants. A plain `<a href>` makes the webview
   * navigate, which for a desktop app means leaving the application, so an app
   * that opens notes itself passes this and the editor cancels the press: a click
   * and a middle-click both call the callback and nothing navigates.
   */
  readonly openWikiLink?: WikiLinkOpener;
  /**
   * Maps a file destination written in a note (`[notes](./notes.md)`) onto an
   * `href`.
   *
   * A relative destination means nothing to a webview. Return an `asset:` URL, an
   * app scheme, or a path; the result is scheme-checked before it is used. On its
   * own this only fixes the `href`; add `openFileLink` to take the press too.
   *
   * Without either option, a file destination keeps rendering as markdown source.
   */
  readonly resolveFileLink?: FileLinkResolver;
  /**
   * Called when a file link is pressed, instead of letting the webview navigate.
   *
   * The host decides what the destination is: open a `.md` note in a tab, hand
   * anything else to the system opener, and so on. Supplying this is what makes a
   * file link render as a link at all, since only then does a press have an owner.
   */
  readonly openFileLink?: FileLinkOpener;
  /** Called when a web link is pressed, instead of letting the webview navigate. */
  readonly openWebLink?: WebLinkOpener;
  /**
   * Supplies metadata fields for YAML frontmatter completion.
   *
   * Called lazily for every completion request, so plugin fields registered
   * after the editor is created appear without rebuilding it. The host maps its
   * registry into the plain `FrontmatterFieldSuggestion` shape; throwing is
   * caught and treated as an empty field list. Without a provider frontmatter
   * key and value completion stays off.
   */
  readonly frontmatterFieldProvider?: () => readonly FrontmatterFieldSuggestion[];
  /** Icon ids offered when completing `icon:` values in frontmatter. */
  readonly frontmatterIconOptions?: readonly string[];
}
