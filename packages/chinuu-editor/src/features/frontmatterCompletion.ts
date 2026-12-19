import type {
  Completion,
  CompletionContext,
  CompletionResult,
} from "@codemirror/autocomplete";
import { EditorState, Facet, type Line } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { findFrontmatter, parseFrontmatter } from "../core/frontmatter.ts";
import { v } from "../theme/tokens.ts";
import type { EditorFeature } from "./types.ts";

/**
 * Plain description of one metadata field for frontmatter completion.
 *
 * The editor has no dependency on `@chinuu/api`; the host maps registry fields
 * into this shape and supplies them through `EditorOptions`.
 */
export interface FrontmatterFieldSuggestion {
  readonly id: string;
  readonly label?: string;
  readonly type?: string;
  readonly description?: string;
  readonly options?: readonly string[];
  readonly aliases?: readonly string[];
  readonly multiple?: boolean;
}

/** Host options for frontmatter completion. */
export interface FrontmatterCompletionConfig {
  /** Called lazily for each completion request; thrown errors are ignored. */
  readonly fieldProvider?: () => readonly FrontmatterFieldSuggestion[];
  /** Icon ids offered for `icon:` values. */
  readonly iconOptions?: readonly string[];
}

export const frontmatterCompletionConfig = Facet.define<
  FrontmatterCompletionConfig,
  FrontmatterCompletionConfig
>({
  combine: (values) => values[values.length - 1] ?? {},
});

// Mirrors NOTE_COLORS in @chinuu/api. Kept local so the editor stays free of
// API dependencies; a host-supplied field `options` list still wins.
const DEFAULT_COLOR_OPTIONS: readonly string[] = [
  "blue",
  "yellow",
  "purple",
  "green",
  "red",
  "cyan",
  "indigo",
  "orange",
];

const isWordCharacter = /[A-Za-z0-9_-]/;
const KEY_BEFORE = /^[A-Za-z0-9_-]*$/;
const VALUE_BEFORE = /^([A-Za-z0-9_-]+)[ \t]*:[ \t]*([A-Za-z0-9_-]*)$/;

interface KeyContext {
  readonly from: number;
}

interface ValueContext {
  readonly key: string;
  readonly from: number;
}

const frontmatterAt = (state: EditorState, pos: number) => {
  const block = findFrontmatter(state.doc);
  if (!block) return null;
  const line = state.doc.lineAt(pos);
  if (line.number <= block.startLine || line.number >= block.endLine) {
    return null;
  }
  return block;
};

const keyContextAt = (line: Line, pos: number): KeyContext | null => {
  const column = pos - line.from;
  const before = line.text.slice(0, column);
  const after = line.text.slice(column);
  if (line.text.includes(":") || isWordCharacter.test(after)) return null;
  if (!KEY_BEFORE.test(before)) return null;
  return { from: pos - before.length };
};

const valueContextAt = (line: Line, pos: number): ValueContext | null => {
  const column = pos - line.from;
  const before = line.text.slice(0, column);
  const after = line.text.slice(column);
  if (isWordCharacter.test(after)) return null;
  const match = VALUE_BEFORE.exec(before);
  if (!match) return null;
  return { key: match[1], from: pos - match[2].length };
};

const loadFields = (
  provider: FrontmatterCompletionConfig["fieldProvider"],
): readonly FrontmatterFieldSuggestion[] => {
  if (!provider) return [];
  try {
    const raw: unknown = provider();
    if (!Array.isArray(raw)) return [];
    return (raw as readonly unknown[]).filter(
      (field): field is FrontmatterFieldSuggestion =>
        typeof field === "object" &&
        field !== null &&
        "id" in field &&
        typeof (field as { id?: unknown }).id === "string" &&
        (field as { id: string }).id.length > 0,
    );
  } catch {
    return [];
  }
};

const presentKeys = (body: string): Set<string> => {
  const keys = new Set<string>();
  for (const entry of parseFrontmatter(body)) {
    keys.add(entry.key.trim().toLowerCase());
  }
  return keys;
};

const fieldKeys = (field: FrontmatterFieldSuggestion): string[] => [
  field.id.toLowerCase(),
  ...(field.aliases ?? []).map((alias) => alias.trim().toLowerCase()),
];

const isFieldPresent = (
  field: FrontmatterFieldSuggestion,
  present: ReadonlySet<string>,
): boolean => fieldKeys(field).some((key) => present.has(key));

const findField = (
  fields: readonly FrontmatterFieldSuggestion[],
  key: string,
): FrontmatterFieldSuggestion | undefined => {
  const normalized = key.trim().toLowerCase();
  return fields.find((field) => fieldKeys(field).includes(normalized));
};

const uniqueStrings = (values: readonly string[]): string[] => {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    if (typeof value !== "string") continue;
    const trimmed = value.trim();
    if (trimmed.length === 0) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
};

const valueChoices = (
  field: FrontmatterFieldSuggestion,
  iconOptions: readonly string[] | undefined,
): readonly string[] => {
  if (field.options && field.options.length > 0) {
    return uniqueStrings(field.options);
  }
  switch (field.type) {
    case "boolean":
      return ["true", "false"];
    case "color":
      return DEFAULT_COLOR_OPTIONS;
    case "icon":
      return uniqueStrings(iconOptions ?? []);
    default:
      return [];
  }
};

const isListField = (field: FrontmatterFieldSuggestion): boolean =>
  field.type === "list" || field.type === "tags" || field.multiple === true;

const fieldDetail = (field: FrontmatterFieldSuggestion): string | undefined => {
  const label = field.label?.trim();
  const type = field.type?.trim();
  if (label && type) return `${label} (${type})`;
  return label || type || undefined;
};

const keyCompletion = (field: FrontmatterFieldSuggestion): Completion => {
  const detail = fieldDetail(field);
  return {
    label: field.id,
    type: "property",
    apply: isListField(field) ? `${field.id}: []` : `${field.id}: `,
    ...(detail ? { detail } : {}),
    ...(field.description ? { info: field.description } : {}),
  };
};

const valueCompletion = (
  field: FrontmatterFieldSuggestion,
  value: string,
): Completion => ({
  label: value,
  type: "enum",
  ...(field.label ? { detail: field.label } : {}),
  ...(field.description ? { info: field.description } : {}),
});

/**
 * Completion source for YAML frontmatter.
 *
 * Only called through `EditorState.languageDataAt`, which the provider below
 * registers strictly inside the frontmatter block. Outside it the source is
 * never queried, so body text keeps whatever completion sources markdown has.
 */
export const frontmatterCompletionSource = (
  context: CompletionContext,
): CompletionResult | null => {
  const block = frontmatterAt(context.state, context.pos);
  if (!block) return null;
  const line = context.state.doc.lineAt(context.pos);
  const config = context.state.facet(frontmatterCompletionConfig);

  const keyContext = keyContextAt(line, context.pos);
  if (keyContext) {
    const fields = loadFields(config.fieldProvider);
    if (fields.length === 0) return null;
    const present = presentKeys(block.body);
    const options = fields
      .filter((field) => !isFieldPresent(field, present))
      .map(keyCompletion);
    return options.length > 0 ? { from: keyContext.from, options } : null;
  }

  const valueContext = valueContextAt(line, context.pos);
  if (!valueContext) return null;
  const fields = loadFields(config.fieldProvider);
  const field = findField(fields, valueContext.key);
  if (!field) return null;
  const choices = valueChoices(field, config.iconOptions);
  if (choices.length === 0) return null;
  return {
    from: valueContext.from,
    options: choices.map((choice) => valueCompletion(field, choice)),
  };
};

const frontmatterLanguageData = EditorState.languageData.of((state, pos) => {
  if (frontmatterAt(state, pos) === null) return [];
  return [{ autocomplete: frontmatterCompletionSource }];
});

const frontmatterCompletionTheme = EditorView.theme({
  ".cm-tooltip.cm-tooltip-autocomplete": {
    border: `1px solid ${v("menuBorder")}`,
    borderRadius: "0.5rem",
    backgroundColor: v("menuBackground"),
    color: v("foreground"),
    fontFamily: v("fontBody"),
    fontSize: "13px",
    boxShadow: "0 8px 24px rgba(0, 0, 0, 0.28)",
    overflow: "hidden",
  },
  ".cm-tooltip.cm-tooltip-autocomplete > ul": {
    fontFamily: v("fontMono"),
    maxHeight: "14em",
  },
  ".cm-tooltip.cm-tooltip-autocomplete > ul > li": {
    padding: "0.25rem 0.5rem",
    color: v("foreground"),
  },
  ".cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected]": {
    backgroundColor: v("menuHighlight"),
    color: v("foreground"),
  },
  ".cm-tooltip.cm-tooltip-autocomplete .cm-completionDetail": {
    color: v("mark"),
    fontStyle: "normal",
    marginLeft: "0.5em",
  },
  ".cm-tooltip.cm-tooltip-autocomplete .cm-completionMatchedText": {
    color: v("link"),
    textDecoration: "none",
    fontWeight: "600",
  },
  ".cm-tooltip.cm-completionInfo": {
    border: `1px solid ${v("menuBorder")}`,
    borderRadius: "0.4rem",
    backgroundColor: v("menuBackground"),
    color: v("foreground"),
    fontFamily: v("fontBody"),
    fontSize: "12px",
  },
});

export const frontmatterCompletionFeature: EditorFeature = {
  id: "frontmatter-completion",
  extensions: [frontmatterLanguageData, frontmatterCompletionTheme],
};
