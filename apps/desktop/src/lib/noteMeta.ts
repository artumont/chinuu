export type NoteColor =
  "blue" | "yellow" | "purple" | "green" | "red" | "cyan" | "indigo" | "orange";

export const NOTE_COLORS: readonly NoteColor[] = [
  "blue",
  "yellow",
  "purple",
  "green",
  "red",
  "cyan",
  "indigo",
  "orange",
];

export interface ParsedNoteMeta {
  description: string | null;
  tags: string[];
  aliases: string[];
  cssclasses: string[];
  properties: Record<string, string>;
  pinned: boolean;
  color: NoteColor | null;
  icon: string | null;
  date: string | null;
  tasksDone: number;
  tasksTotal: number;
}

interface RawMap {
  [key: string]: RawValue;
}

type RawValue = string | boolean | RawValue[] | RawMap | null;

const CORE_KEYS = new Set([
  // Legacy `title` input is ignored, including as a custom property.
  "title",
  "description",
  "summary",
  "tags",
  "aliases",
  "cssclasses",
  "pinned",
  "color",
  "icon",
  "date",
  "created",
  "updated",
]);

function setRecordValue<T>(
  record: Record<string, T>,
  key: string,
  value: T,
): void {
  Object.defineProperty(record, key, {
    value,
    enumerable: true,
    configurable: true,
    writable: true,
  });
}

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const DESCRIPTION_MAX_LENGTH = 240;

const VOID_HTML_TAGS = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
]);

function unquote(trimmed: string): string | null {
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    let backslashes = 0;
    for (let i = trimmed.length - 2; i >= 1 && trimmed[i] === "\\"; i -= 1) {
      backslashes += 1;
    }
    if (backslashes % 2 === 1) return null;
    const inner = trimmed.slice(1, -1);
    let result = "";
    for (let i = 0; i < inner.length; i += 1) {
      const char = inner[i];
      if (char !== "\\") {
        result += char;
        continue;
      }
      if (i + 1 >= inner.length) {
        result += "\\";
        break;
      }
      const next = inner[i + 1];
      i += 1;
      if (next === '"') result += '"';
      else if (next === "\\") result += "\\";
      else if (next === "/") result += "/";
      else if (next === "n") result += "\n";
      else if (next === "r") result += "\r";
      else if (next === "t") result += "\t";
      else if (next === "b") result += "\b";
      else if (next === "f") result += "\f";
      else if (next === "0") result += "\0";
      else if (next === "u") {
        const hex = inner.slice(i + 1, i + 5);
        if (/^[0-9a-fA-F]{4}$/.test(hex)) {
          result += String.fromCharCode(parseInt(hex, 16));
          i += 4;
        } else {
          result += "\\u";
        }
      } else result += `\\${next}`;
    }
    return result;
  }
  if (trimmed.length >= 2 && trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return trimmed.slice(1, -1).replace(/''/g, "'");
  }
  return null;
}

function canStartQuote(input: string, index: number): boolean {
  if (index === 0) return true;
  const previous = input[index - 1];
  return (
    previous === "," ||
    previous === "[" ||
    previous === "{" ||
    previous === ":" ||
    /\s/.test(previous)
  );
}

function stripInlineComment(input: string): string {
  let quote = "";
  let depth = 0;
  for (let i = 0; i < input.length; i += 1) {
    const char = input[i];
    if (quote === '"') {
      if (char === "\\") {
        i += 1;
        continue;
      }
      if (char === '"') quote = "";
      continue;
    }
    if (quote === "'") {
      if (char === "'") {
        if (input[i + 1] === "'") {
          i += 1;
          continue;
        }
        quote = "";
      }
      continue;
    }
    if ((char === '"' || char === "'") && canStartQuote(input, i)) {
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
    if (char === "#" && depth === 0) {
      if (i === 0 || /\s/.test(input[i - 1])) {
        return input.slice(0, i).trimEnd();
      }
    }
  }
  return input.trimEnd();
}

interface BlockScalarHeader {
  style: "literal" | "folded";
  chomp: "clip" | "strip" | "keep";
  indentIndicator: number | null;
}

function parseKey(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length === 0) return "";
  if (trimmed.startsWith('"') || trimmed.startsWith("'")) {
    const value = unquote(trimmed);
    if (value !== null) return value.trim();
  }
  return trimmed;
}

function findMappingColon(input: string, requireSpaceAfter = false): number {
  let quote = "";
  let depth = 0;
  for (let i = 0; i < input.length; i += 1) {
    const char = input[i];
    if (quote === '"') {
      if (char === "\\") {
        i += 1;
        continue;
      }
      if (char === '"') quote = "";
      continue;
    }
    if (quote === "'") {
      if (char === "'") {
        if (input[i + 1] === "'") {
          i += 1;
          continue;
        }
        quote = "";
      }
      continue;
    }
    if ((char === '"' || char === "'") && canStartQuote(input, i)) {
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
      if (
        !requireSpaceAfter ||
        i + 1 >= input.length ||
        /\s/.test(input[i + 1])
      ) {
        return i;
      }
    }
  }
  return -1;
}

function splitFlowSegments(inner: string): string[] {
  const segments: string[] = [];
  let quote = "";
  let depth = 0;
  let current = "";
  for (let i = 0; i < inner.length; i += 1) {
    const char = inner[i];
    if (quote === '"') {
      current += char;
      if (char === "\\" && i + 1 < inner.length) {
        i += 1;
        current += inner[i];
      } else if (char === '"') {
        quote = "";
      }
      continue;
    }
    if (quote === "'") {
      current += char;
      if (char === "'") {
        if (inner[i + 1] === "'") {
          i += 1;
          current += inner[i];
        } else {
          quote = "";
        }
      }
      continue;
    }
    if ((char === '"' || char === "'") && canStartQuote(inner, i)) {
      quote = char;
      current += char;
      continue;
    }
    if (char === "[" || char === "{") {
      depth += 1;
      current += char;
      continue;
    }
    if (char === "]" || char === "}") {
      if (depth > 0) depth -= 1;
      current += char;
      continue;
    }
    if (char === "," && depth === 0) {
      segments.push(current);
      current = "";
      continue;
    }
    current += char;
  }
  if (current.trim().length > 0 || segments.length > 0) segments.push(current);
  return segments;
}

function parseFlowArray(inner: string): RawValue[] {
  const items: RawValue[] = [];
  for (const segment of splitFlowSegments(inner)) {
    const cleaned = stripInlineComment(segment).trim();
    if (cleaned.length === 0) continue;
    items.push(parseInlineValue(cleaned));
  }
  return items;
}

function parseFlowMap(inner: string): RawMap {
  const map: RawMap = {};
  for (const segment of splitFlowSegments(inner)) {
    const cleaned = stripInlineComment(segment).trim();
    if (cleaned.length === 0) continue;
    const colon = findMappingColon(cleaned);
    if (colon <= 0) continue;
    const key = parseKey(cleaned.slice(0, colon));
    if (key.length === 0) continue;
    setRecordValue(map, key, parseInlineValue(cleaned.slice(colon + 1)));
  }
  return map;
}

function parseScalar(raw: string): RawValue {
  const trimmed = raw.trim();
  if (trimmed.length === 0) return null;
  if (trimmed.startsWith('"') || trimmed.startsWith("'")) {
    const value = unquote(trimmed);
    return value !== null ? value : trimmed;
  }
  const lower = trimmed.toLowerCase();
  if (lower === "true") return true;
  if (lower === "false") return false;
  if (/^(?:null|~)$/i.test(trimmed)) return null;
  return trimmed;
}

function parseInlineValue(text: string): RawValue {
  const trimmed = text.trim();
  if (trimmed.length === 0) return null;
  if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
    return parseFlowArray(trimmed.slice(1, -1));
  }
  if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
    return parseFlowMap(trimmed.slice(1, -1));
  }
  return parseScalar(trimmed);
}

function parseBlockHeader(text: string): BlockScalarHeader | null {
  if (text.length === 0) return null;
  const styleChar = text[0];
  if (styleChar !== "|" && styleChar !== ">") return null;
  let chomp: BlockScalarHeader["chomp"] = "clip";
  let indentIndicator: number | null = null;
  let seenChomp = false;
  let seenDigit = false;
  for (const char of text.slice(1)) {
    if ((char === "+" || char === "-") && !seenChomp) {
      chomp = char === "+" ? "keep" : "strip";
      seenChomp = true;
      continue;
    }
    if (char >= "1" && char <= "9" && !seenDigit) {
      indentIndicator = Number(char);
      seenDigit = true;
      continue;
    }
    return null;
  }
  return {
    style: styleChar === "|" ? "literal" : "folded",
    chomp,
    indentIndicator,
  };
}

function foldBlockLines(lines: string[]): string {
  let result = "";
  let previousBlank = true;
  let previousMoreIndented = false;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const isBlank = line.length === 0;
    const moreIndented = /^[ \t]/.test(line);
    if (i === 0) {
      result = line;
    } else if (isBlank) {
      result += "\n";
    } else if (previousBlank) {
      result += line;
    } else if (moreIndented || previousMoreIndented) {
      result += `\n${line}`;
    } else {
      result += ` ${line}`;
    }
    previousBlank = isBlank;
    previousMoreIndented = moreIndented && !isBlank;
  }
  return result;
}

function parseFrontmatter(lines: string[]): Map<string, RawValue> {
  const values = new Map<string, RawValue>();
  let index = 0;

  function indentOf(line: string): number {
    let count = 0;
    while (
      count < line.length &&
      (line[count] === " " || line[count] === "\t")
    ) {
      count += 1;
    }
    return count;
  }

  function skipIgnorable(): void {
    while (index < lines.length) {
      const trimmed = lines[index].trim();
      if (trimmed.length === 0 || trimmed.startsWith("#")) {
        index += 1;
        continue;
      }
      break;
    }
  }

  function mergeMap(target: RawMap, source: RawMap): void {
    for (const [key, value] of Object.entries(source)) {
      setRecordValue(target, key, value);
    }
  }

  function parseBlockScalar(
    parentIndent: number,
    header: BlockScalarHeader,
  ): string {
    const rawLines: string[] = [];
    let blockIndent: number | null =
      header.indentIndicator !== null
        ? parentIndent + header.indentIndicator
        : null;
    while (index < lines.length) {
      const line = lines[index];
      if (line.trim().length === 0) {
        rawLines.push(line);
        index += 1;
        continue;
      }
      const indent = indentOf(line);
      if (indent <= parentIndent) break;
      if (blockIndent === null) blockIndent = indent;
      rawLines.push(line);
      index += 1;
    }
    const baseIndent = blockIndent ?? parentIndent + 1;
    const contentLines = rawLines.map((line) => {
      if (line.trim().length === 0) return "";
      const indent = indentOf(line);
      return line.slice(Math.min(indent, baseIndent));
    });
    let text =
      header.style === "literal"
        ? contentLines.join("\n")
        : foldBlockLines(contentLines);
    const hasContent = contentLines.some((line) => line.length > 0);
    if (header.chomp === "strip") {
      text = text.replace(/\n+$/, "");
    } else if (header.chomp === "clip") {
      text = text.replace(/\n+$/, "");
      if (hasContent) text += "\n";
    } else if (hasContent) {
      text += "\n";
    }
    return text;
  }

  function parseMap(blockIndent: number): RawMap {
    const map: RawMap = {};
    while (index < lines.length) {
      skipIgnorable();
      if (index >= lines.length) break;
      const line = lines[index];
      const indent = indentOf(line);
      if (indent < blockIndent) break;
      if (indent > blockIndent) {
        index += 1;
        continue;
      }
      const content = line.slice(indent);
      if (/^-(?:[ \t]+|$)/.test(content)) {
        index += 1;
        continue;
      }
      const colon = findMappingColon(content);
      if (colon <= 0) {
        index += 1;
        continue;
      }
      const key = parseKey(content.slice(0, colon));
      if (key.length === 0) {
        index += 1;
        continue;
      }
      const rest = content.slice(colon + 1);
      index += 1;
      setRecordValue(map, key, parseValue(rest, indent));
    }
    return map;
  }

  function parseSequence(blockIndent: number): RawValue[] {
    const items: RawValue[] = [];
    while (index < lines.length) {
      skipIgnorable();
      if (index >= lines.length) break;
      const line = lines[index];
      const indent = indentOf(line);
      if (indent !== blockIndent) break;
      const content = line.slice(indent);
      if (!/^-(?:[ \t]+|$)/.test(content)) break;
      const afterDash = content.slice(1);
      const leading = /^[ \t]*/.exec(afterDash)?.[0].length ?? 0;
      const itemContentIndent = blockIndent + 1 + leading;
      const restRaw = afterDash.slice(leading);
      index += 1;
      if (restRaw.trim().length === 0) {
        skipIgnorable();
        if (index < lines.length && indentOf(lines[index]) > blockIndent) {
          items.push(parseBlock(indentOf(lines[index])));
        } else {
          items.push(null);
        }
        continue;
      }
      const colon = findMappingColon(restRaw, true);
      if (colon > 0) {
        const map: RawMap = {};
        const key = parseKey(restRaw.slice(0, colon));
        if (key.length > 0) {
          setRecordValue(
            map,
            key,
            parseValue(restRaw.slice(colon + 1), itemContentIndent),
          );
        }
        mergeMap(map, parseMap(itemContentIndent));
        items.push(map);
        continue;
      }
      if (/^-(?:[ \t]+|$)/.test(restRaw)) {
        const nested: RawValue[] = [];
        const firstAfterDash = restRaw.slice(1);
        const nestedLeading = /^[ \t]*/.exec(firstAfterDash)?.[0].length ?? 0;
        const firstContent = firstAfterDash.slice(nestedLeading);
        nested.push(parseInlineValue(stripInlineComment(firstContent).trim()));
        nested.push(...parseSequence(itemContentIndent));
        items.push(nested);
        continue;
      }
      const cleaned = stripInlineComment(restRaw).trim();
      items.push(parseInlineValue(cleaned));
    }
    return items;
  }

  function parseBlock(blockIndent: number): RawValue {
    skipIgnorable();
    if (index >= lines.length) return null;
    const line = lines[index];
    const indent = indentOf(line);
    if (indent < blockIndent) return null;
    const content = line.slice(indent);
    if (/^-(?:[ \t]+|$)/.test(content)) return parseSequence(indent);
    return parseMap(indent);
  }

  function parseValue(rest: string, keyIndent: number): RawValue {
    const trimmed = rest.trim();
    const cleaned = stripInlineComment(trimmed).trim();
    if (cleaned.length === 0) {
      skipIgnorable();
      if (index < lines.length) {
        const next = lines[index];
        const nextIndent = indentOf(next);
        const nextContent = next.slice(nextIndent);
        if (
          nextIndent > keyIndent ||
          (nextIndent === keyIndent && /^-(?:[ \t]+|$)/.test(nextContent))
        ) {
          return parseBlock(nextIndent);
        }
      }
      return null;
    }
    const blockHeader = parseBlockHeader(cleaned);
    if (blockHeader !== null) {
      return parseBlockScalar(keyIndent, blockHeader);
    }
    return parseInlineValue(cleaned);
  }

  const root = parseMap(0);
  for (const [key, value] of Object.entries(root)) {
    values.set(key, value);
  }
  return values;
}

function frontmatterValue(
  values: Map<string, RawValue>,
  name: string,
): RawValue {
  for (const [key, value] of values) {
    if (key.toLowerCase() === name) return value;
  }
  return null;
}

function splitFrontmatter(content: string): {
  frontmatterLines: string[];
  bodyLines: string[];
} {
  const lines = content
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .split("\n");
  if (lines.length === 0 || !/^---[ \t]*$/.test(lines[0])) {
    return { frontmatterLines: [], bodyLines: lines };
  }
  let closingIndex = -1;
  for (let i = 1; i < lines.length; i += 1) {
    if (/^(?:---|\.\.\.)[ \t]*$/.test(lines[i])) {
      closingIndex = i;
      break;
    }
  }
  if (closingIndex < 0) {
    return { frontmatterLines: [], bodyLines: lines };
  }
  return {
    frontmatterLines: lines.slice(1, closingIndex),
    bodyLines: lines.slice(closingIndex + 1),
  };
}

function forEachUnfencedLineIndexed(
  lines: string[],
  visit: (line: string, index: number) => void,
): void {
  let fenceChar = "";
  let fenceLength = 0;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const match = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
    if (fenceChar !== "") {
      if (
        match &&
        match[1][0] === fenceChar &&
        match[1].length >= fenceLength &&
        /^\s{0,3}[`~]+\s*$/.test(line)
      ) {
        fenceChar = "";
        fenceLength = 0;
      }
      continue;
    }
    if (match) {
      fenceChar = match[1][0];
      fenceLength = match[1].length;
      continue;
    }
    visit(line, index);
  }
}

function forEachUnfencedLine(
  lines: string[],
  visit: (line: string) => void,
): void {
  forEachUnfencedLineIndexed(lines, (line) => visit(line));
}

function addTag(tags: string[], seen: Set<string>, raw: string): void {
  let tag = raw.trim();
  if (tag.length === 0) return;
  tag = tag.replace(/^#+/, "").trim();
  if (tag.length === 0) return;
  const key = tag.toLowerCase();
  if (seen.has(key)) return;
  seen.add(key);
  tags.push(`#${tag}`);
}

function collectRawTagStrings(
  raw: RawValue | null | undefined,
  splitWhitespace: boolean,
): string[] {
  if (raw === null || raw === undefined) return [];
  if (typeof raw === "string") {
    return splitWhitespace ? raw.split(/[,\s]+/) : raw.split(/[,\n]/);
  }
  if (typeof raw === "boolean") return [raw ? "true" : "false"];
  if (Array.isArray(raw)) {
    return raw.flatMap((item) => collectRawTagStrings(item, splitWhitespace));
  }
  const text = stringifyRawValue(raw);
  if (text.length === 0) return [];
  return splitWhitespace ? text.split(/[,\s]+/) : [text];
}

function collectTags(
  values: Map<string, RawValue>,
  tableValues: Map<string, RawValue>,
  tableLineIndexes: Set<number>,
  bodyLines: string[],
): string[] {
  const tags: string[] = [];
  const seen = new Set<string>();

  for (const tag of collectRawTagStrings(
    frontmatterValue(values, "tags"),
    false,
  )) {
    addTag(tags, seen, tag);
  }
  for (const tag of collectRawTagStrings(
    frontmatterValue(tableValues, "tags"),
    true,
  )) {
    addTag(tags, seen, tag);
  }

  const tagPattern = /(^|[^\p{L}\p{N}_#/])#([\p{L}\p{N}_/-]+)/gu;
  forEachUnfencedLineIndexed(bodyLines, (line, index) => {
    if (tableLineIndexes.has(index)) return;
    if (/^\s{0,3}#{1,6}(?:\s|$)/.test(line)) return;
    let cleaned = line.replace(/(`+)([\s\S]*?)\1/g, " ");
    cleaned = cleaned.replace(/\]\([^)]*\)/g, "] ");
    cleaned = cleaned.replace(/\b(?:https?:\/\/|ftp:\/\/|www\.)\S+/gi, " ");
    for (const match of cleaned.matchAll(tagPattern)) {
      const tag = match[2];
      if (/^\p{N}+$/u.test(tag)) continue;
      addTag(tags, seen, `#${tag}`);
    }
  });
  return tags;
}

function hasUnescapedTablePipe(line: string): boolean {
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === "\\" && line[i + 1] === "|") {
      i += 1;
      continue;
    }
    if (char === "|") return true;
  }
  return false;
}

function splitMetadataTableCells(line: string): string[] {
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
}

function isMetadataTableHeaderCells(cells: readonly string[]): boolean {
  return (
    cells.length >= 2 &&
    cells[0].toLowerCase() === "property" &&
    cells[1].toLowerCase() === "value"
  );
}

function isMetadataTableDelimiterCells(cells: readonly string[]): boolean {
  return cells.length >= 2 && cells.every((cell) => /^:?-+:?$/.test(cell));
}

interface MetadataTableScan {
  readonly values: Map<string, RawValue>;
  readonly lineIndexes: Set<number>;
}

function scanMetadataTables(bodyLines: string[]): MetadataTableScan {
  const values = new Map<string, RawValue>();
  const lineIndexes = new Set<number>();
  let fenceChar = "";
  let fenceLength = 0;
  let index = 0;

  while (index < bodyLines.length) {
    const line = bodyLines[index];
    const fenceMatch = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
    if (fenceChar !== "") {
      if (
        fenceMatch &&
        fenceMatch[1][0] === fenceChar &&
        fenceMatch[1].length >= fenceLength &&
        /^\s{0,3}[`~]+\s*$/.test(line)
      ) {
        fenceChar = "";
        fenceLength = 0;
      }
      index += 1;
      continue;
    }
    if (fenceMatch) {
      fenceChar = fenceMatch[1][0];
      fenceLength = fenceMatch[1].length;
      index += 1;
      continue;
    }

    const headerCells = splitMetadataTableCells(line);
    if (!isMetadataTableHeaderCells(headerCells)) {
      index += 1;
      continue;
    }

    const delimiterLine = bodyLines[index + 1];
    if (delimiterLine === undefined) {
      index += 1;
      continue;
    }
    const delimiterCells = splitMetadataTableCells(delimiterLine);
    if (
      delimiterCells.length !== headerCells.length ||
      !isMetadataTableDelimiterCells(delimiterCells)
    ) {
      index += 1;
      continue;
    }

    lineIndexes.add(index);
    lineIndexes.add(index + 1);
    let rowIndex = index + 2;
    while (rowIndex < bodyLines.length) {
      const rowLine = bodyLines[rowIndex];
      if (rowLine.trim().length === 0 || !hasUnescapedTablePipe(rowLine)) {
        break;
      }
      lineIndexes.add(rowIndex);
      const cells = splitMetadataTableCells(rowLine);
      if (cells.length > 0) {
        const key = cells[0];
        if (key.length > 0) {
          const value =
            cells.length > 2 ? cells.slice(1).join(" | ") : (cells[1] ?? "");
          if (
            value.length > 0 &&
            !frontmatterValue(values, key.toLowerCase())
          ) {
            values.set(key, value);
          }
        }
      }
      rowIndex += 1;
    }
    index = rowIndex;
  }

  return { values, lineIndexes };
}

function mergeMetadataValues(
  frontmatterValues: Map<string, RawValue>,
  tableValues: Map<string, RawValue>,
): Map<string, RawValue> {
  const merged = new Map(frontmatterValues);
  const present = new Set(
    [...frontmatterValues.keys()].map((key) => key.toLowerCase()),
  );
  for (const [key, value] of tableValues) {
    const lower = key.toLowerCase();
    if (present.has(lower)) continue;
    present.add(lower);
    merged.set(key, value);
  }
  return merged;
}

function stringifyRawValue(value: RawValue): string {
  if (value === null) return "";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "string") return value.trim();
  if (Array.isArray(value)) {
    return value
      .map((item) => stringifyRawValue(item))
      .filter((item) => item.length > 0)
      .join(", ");
  }
  return Object.entries(value)
    .map(([key, item]) => {
      const text = stringifyRawValue(item);
      return text.length > 0 ? `${key}: ${text}` : "";
    })
    .filter((item) => item.length > 0)
    .join(", ");
}

function flattenRawStrings(value: RawValue): string[] {
  if (value === null) return [];
  if (typeof value === "string") return [value];
  if (typeof value === "boolean") return [value ? "true" : "false"];
  if (Array.isArray(value)) return value.flatMap(flattenRawStrings);
  const text = stringifyRawValue(value);
  return text.length > 0 ? [text] : [];
}

function collectNormalizedList(
  values: Map<string, RawValue>,
  key: string,
  splitPattern: RegExp,
): string[] {
  const raw = frontmatterValue(values, key);
  if (raw === null) return [];
  const items: string[] = [];
  const seen = new Set<string>();
  const add = (rawItem: string): void => {
    const item = rawItem.trim();
    if (item.length === 0) return;
    const dedupe = item.toLowerCase();
    if (seen.has(dedupe)) return;
    seen.add(dedupe);
    items.push(item);
  };
  if (typeof raw === "string") {
    for (const part of raw.split(splitPattern)) add(part);
    return items;
  }
  for (const item of flattenRawStrings(raw)) add(item);
  return items;
}

function collectProperties(
  values: Map<string, RawValue>,
): Record<string, string> {
  const properties: Record<string, string> = {};
  for (const [key, value] of values) {
    const propertyKey = key.trim();
    if (propertyKey.length === 0) continue;
    if (CORE_KEYS.has(propertyKey.toLowerCase())) continue;
    const text = stringifyRawValue(value);
    if (text.length === 0) continue;
    setRecordValue(properties, propertyKey, text);
  }
  return properties;
}

function isImageOnlyLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes("![")) return false;
  let rest = trimmed;
  rest = rest.replace(/\[!\[[^\]]*\]\([^)]*\)\]\([^)]*\)/g, "");
  rest = rest.replace(/\[!\[[^\]]*\]\([^)]*\)\]\[[^\]]*\]/g, "");
  rest = rest.replace(/!\[[^\]]*\]\([^)]*\)/g, "");
  rest = rest.replace(/!\[[^\]]*\]\[[^\]]*\]/g, "");
  return rest.trim().length === 0;
}

function isHorizontalRule(line: string): boolean {
  const trimmed = line.trim();
  return /^(?:(?:\*\s*){3,}|(?:-\s*){3,}|(?:_\s*){3,}|={3,})$/.test(trimmed);
}

function isTableDelimiter(line: string): boolean {
  return /^\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)+\|?$/.test(line.trim());
}

function isTableLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes("|")) return false;
  if (trimmed.startsWith("|")) return true;
  if (isTableDelimiter(trimmed)) return true;
  let pipes = 0;
  for (const char of trimmed) {
    if (char === "|") pipes += 1;
  }
  return pipes >= 2;
}

function isHtmlStart(line: string): string | null {
  const trimmed = line.trim();
  if (trimmed.startsWith("<!--")) return "<!--";
  const doctype = /^<!doctype\b/i.exec(trimmed);
  if (doctype) return "doctype";
  const tag = /^<([A-Za-z][\w:-]*)(?:\s|\/?>)/.exec(trimmed);
  if (!tag) return null;
  const name = tag[1].toLowerCase();
  if (trimmed.startsWith("</")) return name;
  if (VOID_HTML_TAGS.has(name)) return "self";
  const selfClosing = /\/>\s*$/.test(trimmed);
  if (selfClosing) return "self";
  if (new RegExp(`</${name}\\s*>`, "i").test(trimmed)) return "self";
  return name;
}

function stripInlineCode(line: string): string {
  const paired = line.replace(/(`+)([\s\S]*?)\1/g, "$2");
  return paired.replace(/`+/g, "");
}

function lineToProse(raw: string): string {
  let text = raw;
  text = text.replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1");
  text = text.replace(/!\[([^\]]*)\]\[[^\]]*\]/g, "$1");
  text = text.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
  text = text.replace(/\[([^\]]*)\]\[[^\]]*\]/g, "$1");
  text = text.replace(/<!--.*?-->/g, "");
  text = text.replace(/<\/?[A-Za-z][^>]*>/g, "");
  text = text.replace(/<![^>]*>/g, "");
  text = stripInlineCode(text);
  text = text.replace(/(\*\*\*|\*\*|\*|~~)(?=\S)([\s\S]*?)(?<=\S)\1/g, "$2");
  text = text.replace(
    /(^|[^\p{L}\p{N}_])(_{1,3})(?=\S)([\s\S]*?)(?<=\S)\2(?=$|[^\p{L}\p{N}_])/gu,
    "$1$3",
  );
  text = text.replace(/\\([\\`*_{}[\]()#+\-.!~>])/g, "$1");
  text = text.replace(/\s+/g, " ").trim();
  return text;
}

function deriveDescription(bodyLines: string[]): string | null {
  const parts: string[] = [];
  let collecting = false;
  let fenceChar = "";
  let fenceLength = 0;
  let htmlBlock: string | null = null;
  let inComment = false;
  let inTable = false;

  for (let index = 0; index < bodyLines.length; index += 1) {
    const rawLine = bodyLines[index];
    const trimmed = rawLine.trim();
    const nextLine = bodyLines[index + 1];
    const fenceMatch = /^\s{0,3}(`{3,}|~{3,})/.exec(rawLine);
    if (fenceChar !== "") {
      if (
        fenceMatch &&
        fenceMatch[1][0] === fenceChar &&
        fenceMatch[1].length >= fenceLength &&
        /^\s{0,3}[`~]+\s*$/.test(rawLine)
      ) {
        fenceChar = "";
        fenceLength = 0;
      }
      if (collecting) break;
      continue;
    }
    if (fenceMatch) {
      fenceChar = fenceMatch[1][0];
      fenceLength = fenceMatch[1].length;
      if (collecting) break;
      continue;
    }
    if (inComment) {
      if (trimmed.includes("-->")) inComment = false;
      if (collecting) break;
      continue;
    }
    if (htmlBlock !== null) {
      if (
        htmlBlock !== "doctype" &&
        new RegExp(`</${htmlBlock}\\s*>`, "i").test(trimmed)
      ) {
        htmlBlock = null;
      } else if (htmlBlock === "doctype" && trimmed.endsWith(">")) {
        htmlBlock = null;
      }
      if (collecting) break;
      continue;
    }

    if (trimmed.length === 0) {
      inTable = false;
      if (collecting) break;
      continue;
    }
    if (/^\s{0,3}#{1,6}(?:\s|$)/.test(rawLine)) {
      if (collecting) break;
      continue;
    }
    if (isHorizontalRule(rawLine)) {
      if (collecting) break;
      continue;
    }
    if (inTable) {
      if (trimmed.includes("|")) {
        if (collecting) break;
        continue;
      }
      inTable = false;
    }
    if (
      isTableDelimiter(rawLine) ||
      isTableLine(rawLine) ||
      (trimmed.includes("|") &&
        nextLine !== undefined &&
        isTableDelimiter(nextLine))
    ) {
      if (isTableDelimiter(rawLine)) inTable = true;
      if (collecting) break;
      continue;
    }
    if (/^\s{0,3}>/.test(rawLine)) {
      if (collecting) break;
      continue;
    }
    if (/^\s*(?:[-*+]|\d+[.)])\s+/.test(rawLine)) {
      if (collecting) break;
      continue;
    }
    if (isImageOnlyLine(rawLine)) {
      if (collecting) break;
      continue;
    }
    const htmlKind = isHtmlStart(rawLine);
    if (htmlKind !== null) {
      if (htmlKind === "<!--") {
        inComment = !trimmed.includes("-->");
      } else if (
        htmlKind !== "self" &&
        htmlKind !== "doctype" &&
        !new RegExp(`</${htmlKind}\\s*>`, "i").test(trimmed)
      ) {
        htmlBlock = htmlKind;
      } else if (htmlKind === "doctype" && !trimmed.endsWith(">")) {
        htmlBlock = "doctype";
      }
      if (collecting) break;
      continue;
    }

    if (nextLine !== undefined && /^\s{0,3}(?:=+|-+)\s*$/.test(nextLine)) {
      if (collecting) break;
      continue;
    }

    const text = lineToProse(rawLine);
    if (text.length === 0) {
      if (collecting) break;
      continue;
    }
    collecting = true;
    parts.push(text);
  }

  if (parts.length === 0) return null;
  const collapsed = parts.join(" ").replace(/\s+/g, " ").trim();
  if (collapsed.length === 0) return null;
  if (collapsed.length > DESCRIPTION_MAX_LENGTH) {
    return collapsed.slice(0, DESCRIPTION_MAX_LENGTH).trimEnd();
  }
  return collapsed;
}

function countTasks(bodyLines: string[]): {
  tasksDone: number;
  tasksTotal: number;
} {
  let tasksDone = 0;
  let tasksTotal = 0;
  const taskPattern = /^\s*(?:[-*+]|\d+[.)])\s+\[([ xX])\]/;
  forEachUnfencedLine(bodyLines, (line) => {
    const match = taskPattern.exec(line);
    if (!match) return;
    tasksTotal += 1;
    if (match[1] === "x" || match[1] === "X") tasksDone += 1;
  });
  return { tasksDone, tasksTotal };
}

function extractDescription(
  values: Map<string, RawValue>,
  bodyLines: string[],
): string | null {
  for (const key of ["description", "summary"]) {
    const raw = frontmatterValue(values, key);
    if (typeof raw === "string") {
      const text = raw.trim();
      if (text.length > 0) return text;
    }
  }
  return deriveDescription(bodyLines);
}

function extractPinned(values: Map<string, RawValue>): boolean {
  const raw = frontmatterValue(values, "pinned");
  if (typeof raw === "boolean") return raw;
  if (typeof raw === "string") {
    const lower = raw.trim().toLowerCase();
    return lower === "true" || lower === "yes" || lower === "1";
  }
  return false;
}

function extractColor(values: Map<string, RawValue>): NoteColor | null {
  const raw = frontmatterValue(values, "color");
  if (typeof raw !== "string") return null;
  const lower = raw.trim().toLowerCase();
  return NOTE_COLORS.find((color) => color === lower) ?? null;
}

function extractIcon(values: Map<string, RawValue>): string | null {
  const raw = frontmatterValue(values, "icon");
  if (typeof raw !== "string") return null;
  const icon = raw.trim();
  return icon.length > 0 ? icon : null;
}

function extractDate(values: Map<string, RawValue>): string | null {
  for (const key of ["date", "updated", "created"]) {
    const raw = frontmatterValue(values, key);
    if (typeof raw !== "string") continue;
    const date = raw.trim();
    if (date.length > 0) return date;
  }
  return null;
}

export function parseNoteMeta(content: string): ParsedNoteMeta {
  try {
    const { frontmatterLines, bodyLines } = splitFrontmatter(content);
    const frontmatterValues = parseFrontmatter(frontmatterLines);
    const tableScan = scanMetadataTables(bodyLines);
    const values = mergeMetadataValues(frontmatterValues, tableScan.values);
    const tasks = countTasks(bodyLines);
    return {
      description: extractDescription(values, bodyLines),
      tags: collectTags(
        frontmatterValues,
        tableScan.values,
        tableScan.lineIndexes,
        bodyLines,
      ),
      aliases: collectNormalizedList(values, "aliases", /[,\n]/),
      cssclasses: collectNormalizedList(values, "cssclasses", /[,\s]+/),
      properties: collectProperties(values),
      pinned: extractPinned(values),
      color: extractColor(values),
      icon: extractIcon(values),
      date: extractDate(values),
      tasksDone: tasks.tasksDone,
      tasksTotal: tasks.tasksTotal,
    };
  } catch {
    return {
      description: null,
      tags: [],
      aliases: [],
      cssclasses: [],
      properties: {},
      pinned: false,
      color: null,
      icon: null,
      date: null,
      tasksDone: 0,
      tasksTotal: 0,
    };
  }
}

function basenameOf(path: string): string {
  const trimmed = path.replace(/[\\/]+$/, "");
  const index = Math.max(trimmed.lastIndexOf("/"), trimmed.lastIndexOf("\\"));
  return index >= 0 ? trimmed.slice(index + 1) : trimmed;
}

function stripFinalExtension(name: string): string {
  const dot = name.lastIndexOf(".");
  if (dot <= 0) return name;
  return name.slice(0, dot);
}

export function noteTitle(file: { name: string; path: string }): string {
  const base = basenameOf((file.name ?? "").trim() || file.path);
  return stripFinalExtension(base).trim() || base;
}

function hashPath(path: string): number {
  let hash = 2166136261;
  for (let i = 0; i < path.length; i += 1) {
    hash ^= path.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function noteColor(path: string, meta?: ParsedNoteMeta): NoteColor {
  if (meta?.color) return meta.color;
  const index = hashPath(path) % NOTE_COLORS.length;
  return NOTE_COLORS[index];
}

export function isMarkdownFile(pathOrName: string): boolean {
  return /\.md$/i.test(pathOrName.trim());
}

export function isImageFile(pathOrName: string): boolean {
  return /\.(?:png|jpe?g|gif|webp|bmp|svg|avif|ico)$/i.test(pathOrName.trim());
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) {
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    return leap ? 29 : 28;
  }
  if (month === 4 || month === 6 || month === 9 || month === 11) return 30;
  return 31;
}

export function formatNoteDate(value: string | null): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  const match =
    /^(\d{4})-(\d{2})-(\d{2})(?:[T\s]\d{1,2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/i.exec(
      trimmed,
    );
  if (!match) return trimmed;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return trimmed;
  if (day < 1 || day > daysInMonth(year, month)) return trimmed;
  return `${MONTH_NAMES[month - 1]} ${day}, ${year}`;
}
