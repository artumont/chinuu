import {
  findFrontmatter,
  parseFrontmatter,
  type FrontmatterEntry,
  type FrontmatterValue,
} from "@chinuu/editor";

export interface NoteFrontmatterParts {
  readonly entries: readonly FrontmatterEntry[];
  readonly body: string;
  readonly hasFrontmatter: boolean;
}

const YAML_NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
const YAML_RESERVED = /^(?:null|~|true|false|yes|no|on|off)$/i;
const PLAIN_STRING = /^[A-Za-z0-9_][A-Za-z0-9 _./-]*$/;
const PLAIN_KEY = /^[A-Za-z0-9_-]+$/;

/** Split a note into parsed frontmatter entries and the untouched body. */
export function readNoteFrontmatter(content: string): NoteFrontmatterParts {
  const block = findFrontmatter(content);
  if (!block) {
    return { entries: [], body: content, hasFrontmatter: false };
  }
  return {
    entries: parseFrontmatter(block.body),
    body: content.slice(block.to).replace(/^\r?\n/, ""),
    hasFrontmatter: true,
  };
}

/** Text form of a scalar frontmatter value, or null for lists and maps. */
export function scalarFrontmatterText(value: FrontmatterValue): string | null {
  switch (value.kind) {
    case "empty":
      return "";
    case "string":
    case "number":
    case "raw":
      return value.value;
    case "boolean":
      return value.value ? "true" : "false";
    case "null":
      return "";
    case "list":
    case "map":
      return null;
  }
}

/** Split a list or comma-separated scalar into editable string items. */
export function listFrontmatterText(value: FrontmatterValue): string[] | null {
  if (value.kind === "map") return null;
  if (value.kind === "list") {
    const items: string[] = [];
    for (const item of value.items) {
      const text = scalarFrontmatterText(item);
      if (text === null) return null;
      const trimmed = text.trim();
      if (trimmed.length > 0) items.push(trimmed);
    }
    return items;
  }
  const text = scalarFrontmatterText(value);
  if (text === null) return null;
  return text
    .split(/[,\r\n]+/)
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

/** Human-readable text for a custom property row. */
export function customFrontmatterText(value: FrontmatterValue): string {
  switch (value.kind) {
    case "empty":
    case "null":
      return "";
    case "string":
    case "number":
    case "raw":
      return value.value;
    case "boolean":
      return value.value ? "true" : "false";
    case "list":
      return value.items.map(customFrontmatterText).join(", ");
    case "map":
      return `{ ${value.entries
        .map((entry) => `${entry.key}: ${customFrontmatterText(entry.value)}`)
        .join(", ")} }`;
  }
}

function serializeString(value: string): string {
  if (
    value.length > 0 &&
    !value.endsWith(" ") &&
    PLAIN_STRING.test(value) &&
    !YAML_RESERVED.test(value) &&
    !YAML_NUMBER.test(value)
  ) {
    return value;
  }
  return JSON.stringify(value);
}

function serializeKey(key: string): string {
  if (PLAIN_KEY.test(key) && !YAML_RESERVED.test(key)) return key;
  return JSON.stringify(key);
}

function isBlockListItem(
  value: FrontmatterValue,
): value is Exclude<FrontmatterValue, { kind: "list" | "map" }> {
  return value.kind !== "list" && value.kind !== "map";
}

function flowValue(value: FrontmatterValue): string {
  switch (value.kind) {
    case "empty":
      return "null";
    case "string":
      return serializeString(value.value);
    case "number":
      return value.value;
    case "boolean":
      return value.value ? "true" : "false";
    case "null":
      return "null";
    case "raw":
      return serializeString(value.value);
    case "list":
      return `[${value.items.map(flowValue).join(", ")}]`;
    case "map": {
      if (value.entries.length === 0) return "{}";
      return `{ ${value.entries
        .map((entry) => `${serializeKey(entry.key)}: ${flowValue(entry.value)}`)
        .join(", ")} }`;
    }
  }
}

function blockListItem(item: FrontmatterValue): string {
  switch (item.kind) {
    case "empty":
    case "null":
      return "null";
    case "string":
      return serializeString(item.value);
    case "number":
      return item.value;
    case "boolean":
      return item.value ? "true" : "false";
    case "raw":
      return serializeString(item.value);
    case "list":
    case "map":
      return flowValue(item);
  }
}

function renderEntry(entry: FrontmatterEntry): string[] {
  const key = serializeKey(entry.key);
  const value = entry.value;
  switch (value.kind) {
    case "empty":
      return [`${key}:`];
    case "string":
      return [`${key}: ${serializeString(value.value)}`];
    case "number":
      return [`${key}: ${value.value}`];
    case "boolean":
      return [`${key}: ${value.value ? "true" : "false"}`];
    case "null":
      return [`${key}: null`];
    case "raw": {
      if (value.value.includes("\n")) {
        return [
          `${key}: |-`,
          ...value.value.split("\n").map((line) => `  ${line}`),
        ];
      }
      return [`${key}: ${serializeString(value.value)}`];
    }
    case "list": {
      if (value.items.length === 0) return [`${key}: []`];
      if (value.items.every(isBlockListItem)) {
        return [
          `${key}:`,
          ...value.items.map((item) => `  - ${blockListItem(item)}`),
        ];
      }
      return [`${key}: ${flowValue(value)}`];
    }
    case "map": {
      if (value.entries.length === 0) return [`${key}: {}`];
      return [`${key}: ${flowValue(value)}`];
    }
  }
}

/** Serialize entries as canonical YAML lines without the `---` fences. */
export function serializeFrontmatterEntries(
  entries: readonly FrontmatterEntry[],
): string {
  return entries.flatMap(renderEntry).join("\n");
}

/**
 * Rewrite a note's frontmatter while preserving the body exactly.
 * Empty entries remove an existing block; a missing block is created at top.
 */
export function writeNoteFrontmatter(
  originalContent: string,
  entries: readonly FrontmatterEntry[],
): string {
  const parts = readNoteFrontmatter(originalContent);
  if (entries.length === 0) {
    return parts.hasFrontmatter ? parts.body : originalContent;
  }
  const yaml = serializeFrontmatterEntries(entries);
  const block = `---\n${yaml}\n---`;
  if (parts.hasFrontmatter) {
    return parts.body.length > 0 ? `${block}\n${parts.body}` : `${block}\n`;
  }
  return parts.body.length > 0 ? `${block}\n\n${parts.body}` : `${block}\n`;
}
