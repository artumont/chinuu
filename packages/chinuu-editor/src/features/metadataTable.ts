import { EditorSelection } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";

interface RawLine {
  readonly indent: number;
  readonly text: string;
  readonly raw: string;
}

type FrontmatterValue =
  | { readonly kind: "empty" }
  | { readonly kind: "scalar"; readonly value: string }
  | { readonly kind: "list"; readonly items: readonly FrontmatterValue[] }
  | { readonly kind: "map"; readonly entries: readonly FrontmatterEntry[] };

type FrontmatterEntry = readonly [string, FrontmatterValue];

const BLOCK_SCALAR_HEADER = /^([|>])([+-]?)(\d?)$/;

const splitTopLevel = (text: string, separator: string): string[] => {
  const parts: string[] = [];
  let start = 0;
  let quote: '"' | "'" | "" = "";
  let depth = 0;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quote === '"') {
      if (char === "\\") i += 1;
      else if (char === '"') quote = "";
      continue;
    }
    if (quote === "'") {
      if (char === "'") {
        if (text[i + 1] === "'") i += 1;
        else quote = "";
      }
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if (char === "[" || char === "{") {
      depth += 1;
      continue;
    }
    if (char === "]" || char === "}") {
      if (depth > 0) depth -= 1;
      continue;
    }
    if (char === separator && depth === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }

  parts.push(text.slice(start));
  return parts;
};

const stripInlineComment = (text: string): string => {
  let quote: '"' | "'" | "" = "";

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quote === '"') {
      if (char === "\\") i += 1;
      else if (char === '"') quote = "";
      continue;
    }
    if (quote === "'") {
      if (char === "'") {
        if (text[i + 1] === "'") i += 1;
        else quote = "";
      }
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if (char === "#" && (i === 0 || /\s/.test(text[i - 1]))) {
      return text.slice(0, i).trimEnd();
    }
  }

  return text.trimEnd();
};

const unescapeDoubleQuoted = (text: string): string => {
  const inner = text.slice(1, -1);
  let result = "";

  for (let i = 0; i < inner.length; i += 1) {
    const char = inner[i];
    if (char !== "\\") {
      result += char;
      continue;
    }
    const next = inner[i + 1];
    if (next === undefined) {
      result += "\\";
      break;
    }
    i += 1;
    if (next === "n") result += "\n";
    else if (next === "r") result += "\r";
    else if (next === "t") result += "\t";
    else if (next === '"') result += '"';
    else if (next === "\\") result += "\\";
    else if (next === "/") result += "/";
    else result += `\\${next}`;
  }

  return result;
};

const parseKey = (raw: string): string => {
  const trimmed = raw.trim();
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return unescapeDoubleQuoted(trimmed);
  }
  if (trimmed.length >= 2 && trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return trimmed.slice(1, -1).replace(/''/g, "'");
  }
  return trimmed;
};

const splitKeyValue = (text: string): { key: string; rest: string } | null => {
  let quote: '"' | "'" | "" = "";
  let depth = 0;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quote === '"') {
      if (char === "\\") i += 1;
      else if (char === '"') quote = "";
      continue;
    }
    if (quote === "'") {
      if (char === "'") {
        if (text[i + 1] === "'") i += 1;
        else quote = "";
      }
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if (char === "[" || char === "{") {
      depth += 1;
      continue;
    }
    if (char === "]" || char === "}") {
      if (depth > 0) depth -= 1;
      continue;
    }
    if (char === ":" && depth === 0) {
      const next = text[i + 1];
      if (
        next === undefined ||
        /\s/.test(next) ||
        next === "[" ||
        next === "{" ||
        next === '"' ||
        next === "'"
      ) {
        const rawKey = text.slice(0, i).trim();
        if (rawKey === "") return null;
        return {
          key: parseKey(rawKey),
          rest: text.slice(i + 1).trim(),
        };
      }
    }
  }

  return null;
};

const parseInline = (raw: string): FrontmatterValue => {
  const text = stripInlineComment(raw).trim();
  if (text === "") return { kind: "empty" };

  if (text.startsWith("[") && text.endsWith("]")) {
    const inner = text.slice(1, -1).trim();
    if (inner === "") return { kind: "list", items: [] };
    return {
      kind: "list",
      items: splitTopLevel(inner, ",").map((part) => parseInline(part.trim())),
    };
  }

  if (text.startsWith("{") && text.endsWith("}")) {
    const inner = text.slice(1, -1).trim();
    if (inner === "") return { kind: "map", entries: [] };
    const entries: FrontmatterEntry[] = [];
    for (const part of splitTopLevel(inner, ",")) {
      const pair = splitKeyValue(part.trim());
      if (pair) entries.push([pair.key, parseInline(pair.rest)]);
    }
    return { kind: "map", entries };
  }

  if (text.startsWith('"') && text.endsWith('"')) {
    return { kind: "scalar", value: unescapeDoubleQuoted(text) };
  }
  if (text.startsWith("'") && text.endsWith("'")) {
    return { kind: "scalar", value: text.slice(1, -1).replace(/''/g, "'") };
  }
  if (/^(true|false)$/i.test(text)) {
    return { kind: "scalar", value: text.toLowerCase() };
  }
  if (/^(null|~)$/i.test(text)) return { kind: "empty" };
  return { kind: "scalar", value: text };
};

const isListItem = (text: string): boolean =>
  text === "-" || text.startsWith("- ");

const collectBlockScalar = (
  lines: readonly RawLine[],
  startIndex: number,
  keyIndent: number,
  header: string,
): { value: FrontmatterValue; nextIndex: number } => {
  const folded = header[0] === ">";
  const indentText = header.slice(1).replace(/[+-]/g, "");
  const explicitIndent = indentText.length > 0 ? Number(indentText) : null;
  const collected: string[] = [];
  let blockIndent =
    explicitIndent !== null && explicitIndent > 0
      ? keyIndent + explicitIndent
      : null;
  let i = startIndex;

  while (i < lines.length && lines[i].indent > keyIndent) {
    const line = lines[i];
    if (blockIndent === null) blockIndent = line.indent;
    collected.push(
      line.raw.slice(Math.min(blockIndent, line.raw.length)).trimEnd(),
    );
    i += 1;
  }

  const value = folded ? collected.join(" ").trim() : collected.join("\n");
  return { value: { kind: "scalar", value }, nextIndex: i };
};

const parseValueAfterKey = (
  rest: string,
  lines: readonly RawLine[],
  nextIndex: number,
  keyIndent: number,
): { value: FrontmatterValue; nextIndex: number } => {
  const trimmed = rest.trim();
  if (BLOCK_SCALAR_HEADER.test(trimmed)) {
    return collectBlockScalar(lines, nextIndex, keyIndent, trimmed);
  }
  if (trimmed !== "") {
    return { value: parseInline(trimmed), nextIndex };
  }
  if (nextIndex < lines.length && lines[nextIndex].indent > keyIndent) {
    const block = parseBlock(lines, nextIndex, lines[nextIndex].indent);
    return { value: block.value, nextIndex: block.nextIndex };
  }
  return { value: { kind: "empty" }, nextIndex };
};

function parseMap(
  lines: readonly RawLine[],
  index: number,
  indent: number,
): { value: FrontmatterValue; nextIndex: number } {
  const entries: FrontmatterEntry[] = [];
  let i = index;

  while (i < lines.length) {
    const line = lines[i];
    if (line.indent < indent) break;
    if (line.indent > indent) {
      i += 1;
      continue;
    }
    if (isListItem(line.text)) break;

    const pair = splitKeyValue(line.text);
    if (!pair) {
      i += 1;
      continue;
    }
    const parsed = parseValueAfterKey(pair.rest, lines, i + 1, indent);
    entries.push([pair.key, parsed.value]);
    i = parsed.nextIndex > i ? parsed.nextIndex : i + 1;
  }

  return { value: { kind: "map", entries }, nextIndex: i };
}

function parseList(
  lines: readonly RawLine[],
  index: number,
  indent: number,
): { value: FrontmatterValue; nextIndex: number } {
  const items: FrontmatterValue[] = [];
  let i = index;

  while (i < lines.length) {
    const line = lines[i];
    if (line.indent < indent) break;
    if (line.indent > indent) {
      i += 1;
      continue;
    }
    if (!isListItem(line.text)) break;

    const afterDash = line.text.slice(1);
    if (afterDash !== "" && !/^\s/.test(afterDash)) break;
    const spacing = afterDash.length - afterDash.trimStart().length;
    const remainder = afterDash.trim();
    const contentStart = i + 1;
    const keyIndent = indent + 1 + spacing;

    if (remainder === "") {
      if (contentStart < lines.length && lines[contentStart].indent > indent) {
        const block = parseBlock(
          lines,
          contentStart,
          lines[contentStart].indent,
        );
        items.push(block.value);
        i = block.nextIndex > i ? block.nextIndex : contentStart;
      } else {
        items.push({ kind: "empty" });
        i = contentStart;
      }
      continue;
    }

    const pair = splitKeyValue(remainder);
    if (pair) {
      const first = parseValueAfterKey(
        pair.rest,
        lines,
        contentStart,
        keyIndent,
      );
      const entries: FrontmatterEntry[] = [[pair.key, first.value]];
      let cursor = first.nextIndex;
      if (
        cursor < lines.length &&
        lines[cursor].indent === keyIndent &&
        !isListItem(lines[cursor].text)
      ) {
        const rest = parseMap(lines, cursor, keyIndent);
        if (rest.value.kind === "map") entries.push(...rest.value.entries);
        cursor = rest.nextIndex > cursor ? rest.nextIndex : cursor + 1;
      }
      items.push({ kind: "map", entries });
      i = cursor > i ? cursor : contentStart;
      continue;
    }

    items.push(parseInline(remainder));
    i = contentStart;
  }

  return { value: { kind: "list", items }, nextIndex: i };
}

function parseBlock(
  lines: readonly RawLine[],
  index: number,
  indent: number,
): { value: FrontmatterValue; nextIndex: number } {
  const line = lines[index];
  if (!line) return { value: { kind: "empty" }, nextIndex: index };
  if (isListItem(line.text)) return parseList(lines, index, indent);
  return parseMap(lines, index, indent);
}

const frontmatterLines = (doc: string): RawLine[] | null => {
  const normalized = doc.startsWith("\uFEFF") ? doc.slice(1) : doc;
  const lines = normalized.split(/\r?\n/);
  if (lines[0]?.trim() !== "---") return null;

  let closeIndex = -1;
  for (let i = 1; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();
    if (trimmed === "---" || trimmed === "...") {
      closeIndex = i;
      break;
    }
  }
  if (closeIndex === -1) return null;

  const result: RawLine[] = [];
  for (const raw of lines.slice(1, closeIndex)) {
    if (raw.trim() === "" || raw.trimStart().startsWith("#")) continue;
    const indent = raw.length - raw.trimStart().length;
    result.push({ indent, text: raw.slice(indent).trimEnd(), raw });
  }
  return result;
};

const flattenMap = (
  entries: readonly FrontmatterEntry[],
  prefix = "",
): string[] => {
  const parts: string[] = [];
  for (const [key, item] of entries) {
    if (item.kind === "map") {
      parts.push(...flattenMap(item.entries, `${prefix}${key}.`));
    } else {
      parts.push(`${prefix}${key}: ${renderValue(item)}`.trimEnd());
    }
  }
  return parts;
};

const renderValue = (value: FrontmatterValue): string => {
  switch (value.kind) {
    case "empty":
      return "";
    case "scalar":
      return value.value;
    case "list":
      return value.items
        .map((item) => renderValue(item))
        .filter((item) => item.length > 0)
        .join(", ");
    case "map":
      return flattenMap(value.entries).join("; ");
  }
};

const escapeCell = (value: string): string =>
  value
    .replace(/\s*\r?\n\s*/g, " ")
    .replace(/\|/g, "\\|")
    .trim();

export interface MetadataTableRow {
  readonly key: string;
  readonly value: string;
}

/** `title` is a legacy key: ignored, never rendered or treated as metadata. */
const isIgnoredMetadataTableKey = (key: string): boolean =>
  key.trim().toLowerCase() === "title";

/** True when `line` contains a pipe that is not escaped as `\|`. */
export const hasMetadataTablePipe = (line: string): boolean => {
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === "\\" && line[i + 1] === "|") {
      i += 1;
      continue;
    }
    if (char === "|") return true;
  }
  return false;
};

/**
 * Splits one GFM table row into trimmed, unescaped cells.
 *
 * Handles the optional leading/trailing pipes GFM allows and turns `\|` back
 * into a literal pipe, so values generated by `escapeCell` round-trip.
 */
export const splitMetadataTableCells = (line: string): string[] => {
  const text = line.trim();
  if (text.length === 0) return [];

  const cells: string[] = [];
  let current = "";
  let lastWasDelimiter = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (char === "\\" && text[i + 1] === "|") {
      current += "|";
      i += 1;
      lastWasDelimiter = false;
      continue;
    }
    if (char === "|") {
      cells.push(current);
      current = "";
      lastWasDelimiter = true;
      continue;
    }
    current += char;
    lastWasDelimiter = false;
  }
  cells.push(current);

  if (text.startsWith("|")) cells.shift();
  if (lastWasDelimiter) cells.pop();
  return cells.map((cell) => cell.trim());
};

export const isMetadataTableHeaderLine = (line: string): boolean => {
  const cells = splitMetadataTableCells(line);
  return (
    cells.length >= 2 &&
    cells[0].toLowerCase() === "property" &&
    cells[1].toLowerCase() === "value"
  );
};

export const isMetadataTableDelimiterCells = (
  cells: readonly string[],
): boolean =>
  cells.length >= 2 && cells.every((cell) => /^:?-+:?$/.test(cell.trim()));

/** Parses the body rows of a rendered Property / Value metadata table. */
export const parseMetadataTable = (source: string): MetadataTableRow[] => {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  let headerIndex = -1;
  let columns = 0;

  for (let i = 0; i < lines.length - 1; i += 1) {
    if (!isMetadataTableHeaderLine(lines[i])) continue;
    const headerCells = splitMetadataTableCells(lines[i]);
    const delimiterCells = splitMetadataTableCells(lines[i + 1]);
    if (
      delimiterCells.length !== headerCells.length ||
      !isMetadataTableDelimiterCells(delimiterCells)
    ) {
      continue;
    }
    headerIndex = i;
    columns = headerCells.length;
    break;
  }
  if (headerIndex < 0) return [];

  const rows: MetadataTableRow[] = [];
  for (let i = headerIndex + 2; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.trim().length === 0 || !hasMetadataTablePipe(line)) break;
    const cells = splitMetadataTableCells(line);
    if (cells.length === 0) continue;
    const key = cells[0];
    if (key.length === 0 || isIgnoredMetadataTableKey(key)) continue;
    const value = columns > 2 ? cells.slice(1).join(" | ") : (cells[1] ?? "");
    rows.push({ key, value });
  }
  return rows;
};

export const buildMetadataTable = (doc: string): string => {
  const lines = frontmatterLines(doc);
  let entries: readonly FrontmatterEntry[] = [];
  if (lines && lines.length > 0) {
    const parsed = parseBlock(lines, 0, lines[0].indent);
    if (parsed.value.kind === "map") entries = parsed.value.entries;
  }

  const filteredEntries = entries.filter(
    ([key]) => !isIgnoredMetadataTableKey(key),
  );
  const rows: readonly FrontmatterEntry[] =
    filteredEntries.length > 0
      ? filteredEntries
      : [["tags", { kind: "scalar", value: "" }]];
  const tableLines = [
    "| Property | Value |",
    "| --- | --- |",
    ...rows.map(
      ([key, value]) =>
        `| ${escapeCell(key)} | ${escapeCell(renderValue(value))} |`,
    ),
  ];
  return tableLines.join("\n");
};

export const insertMetadataTable = (view: EditorView): void => {
  const { state } = view;
  const range = state.selection.main;
  const table = buildMetadataTable(state.doc.toString());
  const before = state.sliceDoc(0, range.from);
  const after = state.sliceDoc(range.to);

  let leading = "";
  if (range.from > 0) {
    if (!before.endsWith("\n")) {
      leading = "\n\n";
    } else {
      const previousLine = before.slice(0, -1).split(/\r?\n/).pop() ?? "";
      if (previousLine.trim() !== "") leading = "\n";
    }
  }

  let trailing = "";
  if (range.to < state.doc.length) {
    if (!after.startsWith("\n")) {
      trailing = "\n\n";
    } else {
      const nextLine = after.slice(1).split(/\r?\n/, 1)[0] ?? "";
      if (nextLine.trim() !== "") trailing = "\n";
    }
  }

  const insert = `${leading}${table}${trailing}`;
  const cursor = range.from + leading.length + table.length;
  view.dispatch({
    changes: { from: range.from, to: range.to, insert },
    selection: EditorSelection.cursor(cursor),
  });
  view.focus();
};
