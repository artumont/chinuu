import { Decoration, type EditorView, WidgetType } from "@codemirror/view";
import type {
  InlineContext,
  InlineParser,
  MarkdownConfig,
} from "@lezer/markdown";
import { CLASS } from "../core/classes.ts";
import type { DecorationRule, RuleContext } from "../livePreview/types.ts";
import { mediaParts } from "./shared/media.ts";
import { isSafeSrc } from "./shared/urlSafety.ts";
import { optionalFacet } from "./shared/widget.ts";
import type { EditorFeature } from "./types.ts";

/**
 * Images, rendered inline as `<img>`.
 *
 * The destination in a document is a path relative to the note, which a webview
 * cannot resolve on its own its origin is the application, not the folder
 * holding the note. `imageResolver` is where a host maps that path onto something
 * loadable, such as Tauri's `asset:` protocol or a blob URL.
 *
 * With no resolver the path is used verbatim, which is correct when a server
 * hands out the note and its images from the same directory.
 */
export type ImageResolver = (src: string) => string;

export const imageResolver = optionalFacet<ImageResolver>();

/**
 * Called when a rendered image is pressed.
 *
 * A host that previews images passes this, so pressing an inline image opens
 * the full asset rather than doing nothing.
 */
export type ImageOpener = (src: string) => void;

export const imageOpener = optionalFacet<ImageOpener>();

const WIKI_IMAGE = "WikiImage";
const BANG = 0x21;
const OPEN_BRACKET = 0x5b;
const CLOSE_BRACKET = 0x5d;
const NEWLINE = 0x0a;

/**
 * Parses `![[destination]]` and `![[destination|alt]]`.
 *
 * `before: "Image"` makes this run ahead of the built-in image parser, which
 * otherwise treats `![[file.png]]` as an image whose label is a link. Running
 * before it keeps the wiki embed whole instead of leaving it as raw source.
 * The same refusal rules as wiki links apply: no nesting, no line breaks, and
 * an inner `]` that is not part of the closing `]]` declines the construct.
 */
const wikiImageParser: InlineParser = {
  name: "WikiImage",
  before: "Image",

  parse(cx: InlineContext, next: number, pos: number): number {
    if (
      next !== BANG ||
      cx.char(pos + 1) !== OPEN_BRACKET ||
      cx.char(pos + 2) !== OPEN_BRACKET
    ) {
      return -1;
    }

    const contentStart = pos + 3;
    let close = -1;

    for (let i = contentStart; i < cx.end - 1; i++) {
      const code = cx.char(i);
      if (code === NEWLINE || code === OPEN_BRACKET) return -1;
      if (code !== CLOSE_BRACKET) continue;
      if (cx.char(i + 1) === CLOSE_BRACKET) {
        close = i;
        break;
      }
      return -1;
    }

    if (close <= contentStart) return -1;

    return cx.addElement(cx.elt(WIKI_IMAGE, pos, close + 2));
  },
};

const wikiImageParserExtension: MarkdownConfig = {
  defineNodes: [WIKI_IMAGE],
  parseInline: [wikiImageParser],
};

/** Splits `destination|alt` out of a wiki image node's source text. */
const wikiImageParts = (
  text: string,
): { url: string; label: string } | null => {
  const inner = text.slice(3, -2);
  const pipe = inner.indexOf("|");
  const url = (pipe < 0 ? inner : inner.slice(0, pipe)).trim();
  if (url.length === 0) return null;
  const label = (pipe < 0 ? url : inner.slice(pipe + 1)).trim();
  return { url, label };
};

class ImageWidget extends WidgetType {
  constructor(
    private readonly src: string,
    private readonly alt: string,
  ) {
    super();
  }

  eq(other: ImageWidget): boolean {
    return other.src === this.src && other.alt === this.alt;
  }

  /**
   * `ignoreEvent` is deliberately left at its default of `true`, so pressing an
   * image does not move the caret onto it. The caret moving there would reveal the
   * source and swap the image out from under the pointer.
   *
   * The resolver is read here rather than when the rule runs, because a widget is
   * the first place with the view in hand.
   */
  toDOM(view: EditorView): HTMLElement {
    const resolve = view.state.facet(imageResolver);
    const open = view.state.facet(imageOpener);
    const image = document.createElement("img");
    image.className = CLASS.image;
    // Subscribed before `src` is set, so a destination that fails synchronously
    // still lands in the handler.
    image.addEventListener("error", () => {
      image.classList.add(CLASS.imageBroken);
      // A failed image with no alt renders as nothing at all in some webviews,
      // so fall back to the destination, which is at least the path to fix.
      if (!image.alt) image.alt = this.src;
    });
    image.src = resolve ? resolve(this.src) : this.src;
    image.alt = this.alt;
    // Otherwise a press-and-move starts a native drag of the image.
    image.draggable = false;
    if (open) {
      image.style.cursor = "pointer";
      image.tabIndex = 0;
      image.setAttribute("role", "button");
      image.addEventListener("click", () => open(this.src));
      image.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        open(this.src);
      });
    }
    return image;
  }
}

const addImage = (
  { from, to, reveals, add }: RuleContext,
  parts: { url: string; label: string } | null,
): void => {
  // Editing: show the source so it can be changed.
  if (reveals(from, to)) return;

  // An unsafe destination stays as source text rather than becoming a request.
  if (!parts || !isSafeSrc(parts.url)) return;

  add(
    Decoration.replace({ widget: new ImageWidget(parts.url, parts.label) }),
    from,
    to,
  );
};

const imageRule: DecorationRule = {
  id: "image",
  nodes: ["Image"],

  build(context) {
    addImage(context, mediaParts(context.node.node, context.text));
  },
};

const wikiImageRule: DecorationRule = {
  id: "wiki-image",
  nodes: [WIKI_IMAGE],

  build(context) {
    addImage(context, wikiImageParts(context.text));
  },
};

export const imagesFeature: EditorFeature = {
  id: "images",
  markdown: wikiImageParserExtension,
  rules: [imageRule, wikiImageRule],
};
