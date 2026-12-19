import { Facet, Text } from "@codemirror/state";

/** The opening fence: exactly three dashes, optional trailing horizontal space. */
const OPENING = /^---[ \t]*\r?$/;

/** The closing fence is either `---` or YAML's `...`, trailing space allowed. */
const CLOSING = /^(?:---|\.\.\.)[ \t]*\r?$/;

/**
 * A detected YAML frontmatter block at the very start of a document.
 *
 * `from`/`to` cover the opening fence through the end of the closing fence, so
 * a block replacement hides every line including both delimiters. `startLine`
 * and `endLine` are 1-based line numbers, matching CodeMirror's own numbering.
 */
export interface FrontmatterBlock {
  readonly from: number;
  readonly to: number;
  readonly startLine: number;
  readonly endLine: number;
  /** Text between the fences, without either delimiter line. */
  readonly body: string;
}

/**
 * Finds frontmatter only when the document's first line is the opening fence.
 *
 * Returns `null` for a missing or unclosed fence and for a malformed opening
 * line, so ordinary horizontal rules later in a note are untouched.
 */
export const findFrontmatter = (
  doc: Text | string,
): FrontmatterBlock | null => {
  const text = typeof doc === "string" ? Text.of(doc.split("\n")) : doc;
  if (text.lines < 2) return null;

  const first = text.line(1);
  if (!OPENING.test(first.text)) return null;

  for (let number = 2; number <= text.lines; number++) {
    const closing = text.line(number);
    if (!CLOSING.test(closing.text)) continue;

    const body = text
      .sliceString(first.to, closing.from)
      .replace(/^\r?\n/, "")
      .replace(/\r?\n$/, "");

    return {
      from: first.from,
      to: closing.to,
      startLine: 1,
      endLine: number,
      body,
    };
  }

  return null;
};

/**
 * Set by the frontmatter feature so syntax-tree rules know to leave a detected
 * block's lines alone. Without it the first `---` is still an ordinary
 * horizontal rule, preserving a feature set that does not include properties.
 */
export const frontmatterEnabled = Facet.define<boolean, boolean>({
  combine: (values) => values.some((value) => value),
});

export type FrontmatterValue =
  | { readonly kind: "empty" }
  | { readonly kind: "string"; readonly value: string }
  | { readonly kind: "number"; readonly value: string }
  | { readonly kind: "boolean"; readonly value: boolean }
  | { readonly kind: "null" }
  | { readonly kind: "list"; readonly items: readonly FrontmatterValue[] }
  | { readonly kind: "map"; readonly entries: readonly FrontmatterEntry[] }
  | { readonly kind: "raw"; readonly value: string };

export interface FrontmatterEntry {
  readonly key: string;
  readonly value: FrontmatterValue;
}

interface SourceLine {
  readonly text: string;
  readonly indent: number;
  readonly trimmed: string;
  readonly blank: boolean;
  readonly comment: boolean;
}

const toLines = (body: string): SourceLine[] =>
  body.split(/\r?\n/).map((text) => {
    const trimmed = text.trim();
    return {
      text,
      indent: text.length - text.trimStart().length,
      trimmed,
      blank: trimmed.length === 0,
      comment: trimmed.startsWith("#"),
    };
  });

const isIgnorable = (line: SourceLine): boolean => line.blank || line.comment;

const isSequenceLine = (trimmed: string): boolean =>
  /^-(?:[ \t]|$)/.test(trimmed);

const skipIgnorable = (
  lines: readonly SourceLine[],
  start: number,
  end: number,
): number => {
  let index = start;
  while (index < end && isIgnorable(lines[index])) index++;
  return index;
};

const findBlockEnd = (
  lines: readonly SourceLine[],
  start: number,
  end: number,
  parentIndent: number,
): number => {
  let index = start;
  while (index < end) {
    const line = lines[index];
    if (!isIgnorable(line) && line.indent <= parentIndent) break;
    index++;
  }
  return index;
};

const parseReference = (text: string): { key: string; rest: string } | null => {
  const trimmed = text.trim();
  if (!trimmed || trimmed.startsWith("#") || isSequenceLine(trimmed))
    return null;

  let quote: '"' | "'" | null = null;
  for (let index = 0; index < trimmed.length; index++) {
    const char = trimmed[index];
    if (quote) {
      if (quote === '"' && char === "\\" && index + 1 < trimmed.length) {
        index++;
        continue;
      }
      if (char === quote) {
        if (quote === "'" && trimmed[index + 1] === "'") {
          index++;
          continue;
        }
        quote = null;
      }
      continue;
    }

    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if (char !== ":") continue;
    if (index + 1 < trimmed.length && !/\s/.test(trimmed[index + 1])) continue;

    const key = unquote(trimmed.slice(0, index).trim());
    if (!key) return null;
    return { key, rest: trimmed.slice(index + 1).trim() };
  }
  return null;
};

const stripComment = (text: string): string => {
  let quote: '"' | "'" | null = null;
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (quote) {
      if (quote === '"' && char === "\\" && index + 1 < text.length) {
        index++;
        continue;
      }
      if (char === quote) {
        if (quote === "'" && text[index + 1] === "'") index++;
        else quote = null;
      }
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if (char === "#" && (index === 0 || /\s/.test(text[index - 1]))) {
      return text.slice(0, index).trimEnd();
    }
  }
  return text;
};

const unquote = (value: string): string => {
  if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) {
    const escapes: Record<string, string> = {
      '"': '"',
      "\\": "\\",
      n: "\n",
      r: "\r",
      t: "\t",
    };
    return value
      .slice(1, -1)
      .replace(/\\(["\\nrt])/g, (sequence) => escapes[sequence[1]] ?? sequence);
  }
  if (value.length >= 2 && value.startsWith("'") && value.endsWith("'")) {
    return value.slice(1, -1).replace(/''/g, "'");
  }
  return value;
};

const splitTopLevel = (text: string, separator: string): string[] => {
  const parts: string[] = [];
  let current = "";
  let quote: '"' | "'" | null = null;
  let depth = 0;

  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (quote) {
      current += char;
      if (quote === '"' && char === "\\" && index + 1 < text.length) {
        current += text[++index];
        continue;
      }
      if (char === quote) {
        if (quote === "'" && text[index + 1] === "'") {
          current += text[++index];
        } else {
          quote = null;
        }
      }
      continue;
    }

    if (char === '"' || char === "'") {
      quote = char;
      current += char;
      continue;
    }
    if (char === "[" || char === "{") {
      depth++;
      current += char;
      continue;
    }
    if (char === "]" || char === "}") {
      depth = Math.max(0, depth - 1);
      current += char;
      continue;
    }
    if (char === separator && depth === 0) {
      parts.push(current.trim());
      current = "";
      continue;
    }
    current += char;
  }
  if (current.trim().length > 0) parts.push(current.trim());
  return parts.filter((part) => part.length > 0);
};

const NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;

const parseInlineValue = (raw: string): FrontmatterValue => {
  const value = raw.trim();
  if (!value) return { kind: "empty" };

  if (value.startsWith("[") && value.endsWith("]")) {
    const inner = value.slice(1, -1).trim();
    if (!inner) return { kind: "list", items: [] };
    return {
      kind: "list",
      items: splitTopLevel(inner, ",").map((part) => parseInlineValue(part)),
    };
  }

  if (value.startsWith("{") && value.endsWith("}")) {
    const inner = value.slice(1, -1).trim();
    if (!inner) return { kind: "map", entries: [] };
    const entries: FrontmatterEntry[] = [];
    for (const part of splitTopLevel(inner, ",")) {
      const reference = parseReference(part);
      if (reference) {
        entries.push({
          key: reference.key,
          value: parseInlineValue(stripComment(reference.rest)),
        });
      }
    }
    return { kind: "map", entries };
  }

  if (
    value.length >= 2 &&
    ((value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'")))
  ) {
    return { kind: "string", value: unquote(value) };
  }

  const lower = value.toLowerCase();
  if (lower === "true") return { kind: "boolean", value: true };
  if (lower === "false") return { kind: "boolean", value: false };
  if (lower === "null" || value === "~") return { kind: "null" };
  if (NUMBER.test(value)) return { kind: "number", value };
  return { kind: "string", value };
};

const BLOCK_SCALAR_HEADER = /^[|>][+-]?\d*$/;

const parseBlockScalar = (
  lines: readonly SourceLine[],
  start: number,
  end: number,
  parentIndent: number,
  folded: boolean,
): { value: FrontmatterValue; next: number } => {
  const next = findBlockEnd(lines, start, end, parentIndent);
  const collected = lines.slice(start, next);
  while (collected.length > 0 && collected[0].blank) collected.shift();

  const contentLines = collected.filter((line) => !isIgnorable(line));
  const minIndent =
    contentLines.length > 0
      ? Math.min(...contentLines.map((line) => line.indent))
      : 0;

  let content = collected
    .map((line) => (line.blank ? "" : line.text.slice(minIndent)))
    .join("\n")
    .trimEnd();

  if (folded) {
    content = content
      .split(/\n{2,}/)
      .map((paragraph) => paragraph.replace(/\n/g, " "))
      .join("\n");
  }

  return { value: { kind: "raw", value: content }, next };
};

interface ParsedValue {
  readonly value: FrontmatterValue;
  readonly next: number;
}

const parseValue = (
  lines: readonly SourceLine[],
  index: number,
  end: number,
  keyIndent: number,
  restRaw: string,
): ParsedValue => {
  const rest = stripComment(restRaw).trim();
  if (rest.length > 0) {
    if (BLOCK_SCALAR_HEADER.test(rest)) {
      return parseBlockScalar(
        lines,
        index,
        end,
        keyIndent,
        rest.startsWith(">"),
      );
    }
    return { value: parseInlineValue(rest), next: index };
  }

  const first = skipIgnorable(lines, index, end);
  if (first >= end) return { value: { kind: "empty" }, next: index };

  const line = lines[first];
  if (line.indent > keyIndent) {
    const blockEnd = findBlockEnd(lines, first, end, keyIndent);
    return {
      value: parseBlock(lines, first, blockEnd, line.indent),
      next: blockEnd,
    };
  }

  if (line.indent === keyIndent && isSequenceLine(line.trimmed)) {
    const result = parseSequence(lines, first, end, keyIndent);
    return { value: result.value, next: result.next };
  }

  return { value: { kind: "empty" }, next: index };
};

const parseMapping = (
  lines: readonly SourceLine[],
  start: number,
  end: number,
  baseIndent: number,
): FrontmatterEntry[] => {
  const entries: FrontmatterEntry[] = [];
  let index = skipIgnorable(lines, start, end);

  while (index < end) {
    const line = lines[index];
    if (isIgnorable(line)) {
      index++;
      continue;
    }
    if (line.indent < baseIndent) break;
    if (line.indent > baseIndent) {
      index++;
      continue;
    }
    if (isSequenceLine(line.trimmed)) break;

    const reference = parseReference(line.trimmed);
    index++;
    if (!reference) continue;

    const parsed = parseValue(lines, index, end, baseIndent, reference.rest);
    entries.push({ key: reference.key, value: parsed.value });
    index = parsed.next;
  }

  return entries;
};

const parseSequence = (
  lines: readonly SourceLine[],
  start: number,
  end: number,
  baseIndent: number,
): { value: FrontmatterValue; next: number } => {
  const items: FrontmatterValue[] = [];
  let index = start;

  while (index < end) {
    const line = lines[index];
    if (isIgnorable(line)) {
      index++;
      continue;
    }
    if (line.indent !== baseIndent || !isSequenceLine(line.trimmed)) break;

    const rawAfterDash = line.text.slice(line.indent + 1);
    const afterDash = rawAfterDash.trimStart();
    const contentIndent =
      line.indent + 1 + (rawAfterDash.length - afterDash.length);
    const itemEnd = findBlockEnd(lines, index + 1, end, baseIndent);

    if (afterDash.length > 0) {
      const reference = parseReference(afterDash);
      if (reference) {
        const first = parseValue(
          lines,
          index + 1,
          itemEnd,
          contentIndent,
          reference.rest,
        );
        const entries: FrontmatterEntry[] = [
          { key: reference.key, value: first.value },
        ];

        const moreStart = skipIgnorable(lines, first.next, itemEnd);
        if (moreStart < itemEnd) {
          const nested = parseMapping(
            lines,
            moreStart,
            itemEnd,
            lines[moreStart].indent,
          );
          entries.push(...nested);
        }

        items.push({ kind: "map", entries });
        index = itemEnd;
        continue;
      }

      const scalar = parseInlineValue(stripComment(afterDash).trim());
      const continuation: string[] = [];
      for (let next = index + 1; next < itemEnd; next++) {
        if (!isIgnorable(lines[next])) continuation.push(lines[next].trimmed);
      }
      if (
        scalar.kind === "string" &&
        continuation.length > 0 &&
        !scalar.value.includes("\n")
      ) {
        items.push({
          kind: "string",
          value: `${scalar.value} ${continuation.join(" ")}`,
        });
      } else {
        items.push(scalar);
      }
      index = itemEnd;
      continue;
    }

    const nextContent = skipIgnorable(lines, index + 1, itemEnd);
    if (nextContent < itemEnd) {
      items.push(
        parseBlock(lines, nextContent, itemEnd, lines[nextContent].indent),
      );
    } else {
      items.push({ kind: "empty" });
    }
    index = itemEnd;
  }

  return { value: { kind: "list", items }, next: index };
};

const parseBlock = (
  lines: readonly SourceLine[],
  start: number,
  end: number,
  baseIndent: number,
): FrontmatterValue => {
  const first = skipIgnorable(lines, start, end);
  if (first >= end) return { kind: "empty" };

  const line = lines[first];
  if (isSequenceLine(line.trimmed)) {
    return parseSequence(lines, first, end, baseIndent).value;
  }
  if (parseReference(line.trimmed)) {
    return {
      kind: "map",
      entries: parseMapping(lines, first, end, baseIndent),
    };
  }

  const parts: string[] = [];
  for (let index = first; index < end; index++) {
    if (!isIgnorable(lines[index])) parts.push(lines[index].trimmed);
  }
  return parts.length > 0
    ? { kind: "string", value: parts.join(" ") }
    : { kind: "empty" };
};

/**
 * Parses the mini-YAML subset Obsidian properties use.
 *
 * It is intentionally self-contained: scalars (including quoted strings),
 * booleans, numbers, inline arrays/maps, indented and indentless block lists,
 * nested maps and block scalars. Malformed structure is skipped rather than
 * throwing so a half-typed frontmatter block never breaks the editor.
 */
export const parseFrontmatter = (source: string): FrontmatterEntry[] => {
  const lines = toLines(source);
  return parseMapping(lines, 0, lines.length, 0);
};
