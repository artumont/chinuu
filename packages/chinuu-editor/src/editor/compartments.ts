import { Compartment, type Extension } from "@codemirror/state";
import { markdownSupport } from "../core/extensions.ts";
import { frontmatterCompletionConfig } from "../features/frontmatterCompletion.ts";
import { imageOpener, imageResolver } from "../features/images.ts";
import {
  blockRulesFor,
  extensionsFor,
  inlineRulesFor,
  markdownSupportFor,
} from "../features/index.ts";
import {
  fileLinkOpener,
  fileLinkResolver,
  webLinkOpener,
} from "../features/links.ts";
import type { EditorFeature } from "../features/types.ts";
import { wikiLinkOpener, wikiLinkResolver } from "../features/wikiLinks.ts";
import {
  createBlockDecorations,
  createLivePreview,
} from "../livePreview/plugin.ts";
import type { EditorOptions } from "./options.ts";

export interface EditorCompartments {
  readonly theme: Compartment;
  readonly mode: Compartment;
  readonly markdown: Compartment;
  readonly feature: Compartment;
  readonly block: Compartment;
  readonly menu: Compartment;
  readonly blink: Compartment;
}

/**
 * Per-editor, not module-level: a shared compartment is shared mutable state, so
 * one view's swap would reach every other view.
 */
export const createCompartments = (): EditorCompartments => ({
  theme: new Compartment(),
  mode: new Compartment(),
  markdown: new Compartment(),
  feature: new Compartment(),
  block: new Compartment(),
  menu: new Compartment(),
  blink: new Compartment(),
});

export interface FeatureSet {
  readonly markdown: Extension;
  readonly extensions: Extension[];
  readonly blocks: Extension;
}

/**
 * Everything a feature set contributes to the view.
 *
 * Both decoration sources come from the same feature set, so replacing that set
 * at runtime swaps the whole rendering without rebuilding the document.
 */
export const featureSetOf = (
  features: readonly EditorFeature[],
): FeatureSet => ({
  markdown: markdownSupport(markdownSupportFor(features)),
  extensions: [
    ...extensionsFor(features),
    createLivePreview(inlineRulesFor(features)),
  ],
  blocks: createBlockDecorations(blockRulesFor(features)),
});

/** Feature-specific host facets supplied through `EditorOptions`. */
export const hostFacetExtensions = (options: EditorOptions): Extension[] => {
  const extensions: Extension[] = [];

  // A note's image paths are relative to the note, which a webview cannot resolve
  // on its own. Without a resolver they are used verbatim.
  if (options.resolveImage) {
    extensions.push(imageResolver.of(options.resolveImage));
  }
  if (options.openImage) {
    extensions.push(imageOpener.of(options.openImage));
  }
  // Related, but not the same: an image path can at least be fetched as-is, while a
  // wiki link's target means nothing until the host maps it.
  if (options.resolveWikiLink) {
    extensions.push(wikiLinkResolver.of(options.resolveWikiLink));
  }
  // A wiki link names a note, pathed or not. The opener is what lets a Tauri app
  // own the press instead of letting the webview navigate away from the editor.
  if (options.openWikiLink) {
    extensions.push(wikiLinkOpener.of(options.openWikiLink));
  }
  // A file link is a destination the webview cannot resolve on its own, so it
  // renders only once the host can either say what the `href` is or take the
  // press. With neither, the markdown stays as source.
  if (options.resolveFileLink) {
    extensions.push(fileLinkResolver.of(options.resolveFileLink));
  }
  if (options.openFileLink) {
    extensions.push(fileLinkOpener.of(options.openFileLink));
  }
  if (options.openWebLink) {
    extensions.push(webLinkOpener.of(options.openWebLink));
  }
  if (options.frontmatterFieldProvider || options.frontmatterIconOptions) {
    extensions.push(
      frontmatterCompletionConfig.of({
        ...(options.frontmatterFieldProvider
          ? { fieldProvider: options.frontmatterFieldProvider }
          : {}),
        ...(options.frontmatterIconOptions
          ? { iconOptions: options.frontmatterIconOptions }
          : {}),
      }),
    );
  }

  return extensions;
};
