import { NOTE_COLORS, type MetadataFieldDefinition } from "@chinuu/api";
import type { FrontmatterEntry, FrontmatterValue } from "@chinuu/editor";
import { NOTE_ICON_IDS } from "../icons/noteIcons";
import { serializeFrontmatterEntries } from "./noteMetadataYaml";

const PREFERRED_COLOR = "purple";
const PREFERRED_ICON = "note";

/** Options shown for a field in the metadata reference and starter YAML. */
export function metadataFieldOptions(
  field: MetadataFieldDefinition,
): readonly string[] {
  if (field.options && field.options.length > 0) return field.options;
  if (field.type === "color") return NOTE_COLORS;
  if (field.type === "icon") return NOTE_ICON_IDS;
  if (field.type === "boolean") return ["true", "false"];
  return [];
}

function preferredOption(
  options: readonly string[],
  preferred: string,
): string | undefined {
  if (options.includes(preferred)) return preferred;
  return options[0];
}

function dateStarter(): string {
  return new Date().toISOString().slice(0, 10);
}

function listItem(value: string): FrontmatterValue {
  return { kind: "string", value };
}

function starterValue(field: MetadataFieldDefinition): FrontmatterValue {
  const options = metadataFieldOptions(field);
  switch (field.type) {
    case "boolean":
      return { kind: "boolean", value: true };
    case "number":
      return { kind: "number", value: "0" };
    case "color": {
      return {
        kind: "string",
        value: preferredOption(options, PREFERRED_COLOR) ?? PREFERRED_COLOR,
      };
    }
    case "icon": {
      return {
        kind: "string",
        value: preferredOption(options, PREFERRED_ICON) ?? PREFERRED_ICON,
      };
    }
    case "enum": {
      return {
        kind: "string",
        value: options[0] ?? "value",
      };
    }
    case "tags":
      return { kind: "list", items: [listItem("note")] };
    case "list": {
      if (
        field.id === "aliases" ||
        field.id === "cssclasses" ||
        options.length === 0
      ) {
        return { kind: "list", items: [] };
      }
      return { kind: "list", items: [listItem(options[0])] };
    }
    case "date":
      return { kind: "string", value: dateStarter() };
    case "url":
      return { kind: "string", value: "https://example.com" };
    case "map":
      return { kind: "map", entries: [] };
    case "raw":
      return { kind: "raw", value: "text" };
    case "string": {
      if (options.length > 0) {
        return { kind: "string", value: options[0] };
      }
      if (field.id === "description") {
        return { kind: "string", value: "Short summary shown on cards" };
      }
      return { kind: "string", value: "text" };
    }
  }
}

/** One entry that demonstrates a field's type and options. */
export function starterEntryForField(
  field: MetadataFieldDefinition,
): FrontmatterEntry {
  return { key: field.id, value: starterValue(field) };
}

/** YAML snippet for a single field, without fences. */
export function starterSnippetForField(field: MetadataFieldDefinition): string {
  return serializeFrontmatterEntries([starterEntryForField(field)]);
}

/** Complete frontmatter example covering every registered field. */
export function buildStarterYaml(
  fields: readonly MetadataFieldDefinition[],
): string {
  const yaml = serializeFrontmatterEntries(fields.map(starterEntryForField));
  return yaml.length > 0 ? `---\n${yaml}\n---` : "---\n---";
}
