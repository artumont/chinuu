/**
 * Pure metadata schema, field registry, normalization, and card presentation.
 *
 * No DOM, framework, or Tauri dependencies so plugins and future Lua/WASM
 * runtimes can share the same declarative field definitions.
 */

export const NOTE_COLORS = [
  "blue",
  "yellow",
  "purple",
  "green",
  "red",
  "cyan",
  "indigo",
  "orange",
] as const;

export type NoteColor = (typeof NOTE_COLORS)[number];

export type MetadataFieldType =
  | "string"
  | "number"
  | "boolean"
  | "date"
  | "list"
  | "tags"
  | "color"
  | "icon"
  | "enum"
  | "url"
  | "map"
  | "raw";

const METADATA_FIELD_TYPES: readonly MetadataFieldType[] = [
  "string",
  "number",
  "boolean",
  "date",
  "list",
  "tags",
  "color",
  "icon",
  "enum",
  "url",
  "map",
  "raw",
];

export type MetadataCardSlot =
  "accent" | "icon" | "description" | "tags" | "badge" | "chip" | "meta";

const METADATA_CARD_SLOTS: readonly MetadataCardSlot[] = [
  "accent",
  "icon",
  "description",
  "tags",
  "badge",
  "chip",
  "meta",
];

export type MetadataEditorControl =
  "text" | "swatch" | "icon" | "pills" | "checkbox" | "date" | "url";

const METADATA_EDITOR_CONTROLS: readonly MetadataEditorControl[] = [
  "text",
  "swatch",
  "icon",
  "pills",
  "checkbox",
  "date",
  "url",
];

export type MetadataFieldSource = "builtin" | "plugin";

export type MetadataRawValue = { raw: string };

export type MetadataValue =
  | null
  | string
  | number
  | boolean
  | MetadataValue[]
  | { [key: string]: MetadataValue }
  | MetadataRawValue;

export interface MetadataFieldCardRule {
  slot: MetadataCardSlot;
  priority?: number;
  visible?: boolean | "when-set";
  maxLength?: number;
}

export interface MetadataFieldEditorRule {
  control?: MetadataEditorControl;
}

export interface MetadataFieldDefinition {
  id: string;
  label: string;
  type: MetadataFieldType;
  aliases?: readonly string[];
  multiple?: boolean;
  default?: MetadataValue;
  options?: readonly string[];
  card?: MetadataFieldCardRule;
  editor?: MetadataFieldEditorRule;
  description?: string;
}

export interface MetadataEntry {
  key: string;
  value: MetadataValue;
}

export interface DerivedNoteMetadata {
  description: string | null;
  tags: string[];
  aliases: string[];
  cssclasses: string[];
  pinned: boolean;
  color: NoteColor | null;
  icon: string | null;
  date: string | null;
  properties: Record<string, string>;
  fields: Record<string, MetadataValue>;
  rawValues: Record<string, MetadataValue>;
}

export interface CardChip {
  key: string;
  value: string;
  label: string;
}

export interface CardBadge {
  id: string;
  label: string;
  value: string;
  slot: "badge" | "meta";
}

export interface CardPresentation {
  color: NoteColor | null;
  accent: NoteColor | null;
  icon: string | null;
  title: string;
  description: string | null;
  pinned: boolean;
  tags: string[];
  chips: CardChip[];
  badges: CardBadge[];
}

export interface ResolveCardPresentationOptions {
  path?: string;
  titleFallback?: string;
  pinnedOverride?: boolean;
  maxChips?: number;
  maxBadges?: number;
  maxTagPills?: number;
}

const MAX_ICON_ID_LENGTH = 64;
const ICON_ID_PATTERN = /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/;

const DANGEROUS_KEYS = new Set(["__proto__", "constructor", "prototype"]);

const DEFINITION_FIELDS = new Set([
  "id",
  "label",
  "type",
  "aliases",
  "multiple",
  "default",
  "options",
  "card",
  "editor",
  "description",
]);

const CARD_RULE_FIELDS = new Set(["slot", "priority", "visible", "maxLength"]);

const EDITOR_RULE_FIELDS = new Set(["control"]);

function describeValue(value: unknown): string {
  if (typeof value === "string") return value;
  if (
    typeof value === "number" ||
    typeof value === "boolean" ||
    typeof value === "bigint"
  ) {
    return String(value);
  }
  if (value === null) return "null";
  if (value === undefined) return "undefined";
  return Array.isArray(value) ? "array" : typeof value;
}

function isDangerousKey(key: string): boolean {
  return DANGEROUS_KEYS.has(key);
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const prototype = Object.getPrototypeOf(value) as unknown;
  return prototype === Object.prototype || prototype === null;
}

function setOwnValue<T>(
  record: Record<string, T>,
  key: string,
  value: T,
): void {
  Object.defineProperty(record, key, {
    value,
    enumerable: true,
    writable: true,
    configurable: true,
  });
}

function getOwnValue<T>(record: Record<string, T>, key: string): T | undefined {
  return Object.prototype.hasOwnProperty.call(record, key)
    ? record[key]
    : undefined;
}

function isRawValue(value: unknown): value is MetadataRawValue {
  if (!isPlainRecord(value)) return false;
  const keys = Object.keys(value);
  return (
    keys.length === 1 && keys[0] === "raw" && typeof value["raw"] === "string"
  );
}

function safeUnknownText(value: unknown): string {
  try {
    if (typeof value === "object" && value !== null) {
      const json = JSON.stringify(value);
      if (typeof json === "string") return json;
    }
    return String(value);
  } catch {
    return "[unserializable]";
  }
}

function normalizeMetadataValue(
  value: unknown,
  seen: WeakSet<object> = new WeakSet(),
): MetadataValue {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : { raw: String(value) };
  }
  if (typeof value === "boolean") return value;
  if (typeof value === "bigint") return { raw: value.toString() };
  if (typeof value === "symbol") return { raw: String(value) };
  if (typeof value === "function") return { raw: "[function]" };
  if (value instanceof Date) {
    return { raw: Number.isNaN(value.getTime()) ? "" : value.toISOString() };
  }
  if (Array.isArray(value)) {
    if (seen.has(value)) return { raw: "[circular]" };
    seen.add(value);
    const list: MetadataValue[] = [];
    const items: readonly unknown[] = value;
    for (const item of items) {
      list.push(normalizeMetadataValue(item, seen));
    }
    seen.delete(value);
    return list;
  }
  if (isPlainRecord(value)) {
    if (seen.has(value)) return { raw: "[circular]" };
    seen.add(value);
    const map: { [key: string]: MetadataValue } = {};
    for (const rawKey of Object.keys(value)) {
      const key = rawKey.trim();
      if (key.length === 0 || isDangerousKey(key)) continue;
      setOwnValue(map, key, normalizeMetadataValue(value[rawKey], seen));
    }
    seen.delete(value);
    return map;
  }
  return { raw: safeUnknownText(value) };
}

function validateStrictMetadataValue(
  value: unknown,
  context: string,
  seen: WeakSet<object> = new WeakSet(),
): MetadataValue {
  if (value === null) return null;
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new Error(`${context} must be a finite number`);
    }
    return value;
  }
  if (typeof value === "boolean") return value;
  if (Array.isArray(value)) {
    if (seen.has(value)) {
      throw new Error(`${context} must not contain circular references`);
    }
    seen.add(value);
    const list: MetadataValue[] = [];
    const items: readonly unknown[] = value;
    for (const item of items) {
      list.push(validateStrictMetadataValue(item, context, seen));
    }
    seen.delete(value);
    return list;
  }
  if (isPlainRecord(value)) {
    if (seen.has(value)) {
      throw new Error(`${context} must not contain circular references`);
    }
    seen.add(value);
    const map: { [key: string]: MetadataValue } = {};
    for (const rawKey of Object.keys(value)) {
      const key = rawKey.trim();
      if (key.length === 0) {
        throw new Error(`${context} has an empty key`);
      }
      if (isDangerousKey(key)) {
        throw new Error(`${context} has a disallowed key "${key}"`);
      }
      setOwnValue(
        map,
        key,
        validateStrictMetadataValue(value[rawKey], context, seen),
      );
    }
    seen.delete(value);
    return map;
  }
  throw new Error(`${context} must be JSON-serializable metadata`);
}

/** Format a canonical metadata value for chips, labels, and card text. */
export function formatMetadataValue(value: MetadataValue): string {
  if (value === null) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "";
  }
  if (typeof value === "boolean") return value ? "true" : "false";
  if (Array.isArray(value)) {
    const parts = value
      .map((item) => formatMetadataValue(item))
      .filter((part) => part.length > 0);
    return parts.join(", ");
  }
  if (isRawValue(value)) return value.raw.trim();
  const record = value as Record<string, MetadataValue>;
  const parts: string[] = [];
  for (const key of Object.keys(record)) {
    if (isDangerousKey(key)) continue;
    const formatted = formatMetadataValue(record[key]);
    parts.push(formatted.length > 0 ? `${key}: ${formatted}` : key);
  }
  return parts.join(", ");
}

function isMetadataFieldType(value: unknown): value is MetadataFieldType {
  return (
    typeof value === "string" &&
    (METADATA_FIELD_TYPES as readonly string[]).includes(value)
  );
}

function isMetadataCardSlot(value: unknown): value is MetadataCardSlot {
  return (
    typeof value === "string" &&
    (METADATA_CARD_SLOTS as readonly string[]).includes(value)
  );
}

function isMetadataEditorControl(
  value: unknown,
): value is MetadataEditorControl {
  return (
    typeof value === "string" &&
    (METADATA_EDITOR_CONTROLS as readonly string[]).includes(value)
  );
}

function normalizeAliasList(input: unknown, id: string): string[] {
  if (!Array.isArray(input)) {
    throw new Error(`Metadata field "${id}": aliases must be an array`);
  }
  const aliases: string[] = [];
  const seen = new Set<string>();
  const entries: readonly unknown[] = input;
  for (const entry of entries) {
    if (typeof entry !== "string") {
      throw new Error(`Metadata field "${id}": aliases must be strings`);
    }
    const alias = entry.trim();
    if (alias.length === 0) {
      throw new Error(`Metadata field "${id}": alias must not be empty`);
    }
    if (isDangerousKey(alias)) {
      throw new Error(`Metadata field "${id}": alias "${alias}" is disallowed`);
    }
    if (alias === id) {
      throw new Error(`Metadata field "${id}": alias must differ from its id`);
    }
    if (seen.has(alias)) continue;
    seen.add(alias);
    aliases.push(alias);
  }
  return aliases;
}

function normalizeOptionList(input: unknown, id: string): string[] {
  if (!Array.isArray(input)) {
    throw new Error(`Metadata field "${id}": options must be an array`);
  }
  const options: string[] = [];
  const seen = new Set<string>();
  const entries: readonly unknown[] = input;
  for (const entry of entries) {
    if (typeof entry !== "string") {
      throw new Error(`Metadata field "${id}": options must be strings`);
    }
    const option = entry.trim();
    if (option.length === 0) {
      throw new Error(`Metadata field "${id}": options must not be empty`);
    }
    if (seen.has(option)) continue;
    seen.add(option);
    options.push(option);
  }
  return options;
}

function normalizeCardRule(
  input: unknown,
  id: string,
): MetadataFieldCardRule | undefined {
  if (input === undefined) return undefined;
  if (!isPlainRecord(input)) {
    throw new Error(`Metadata field "${id}": card must be an object`);
  }
  for (const key of Object.keys(input)) {
    if (!CARD_RULE_FIELDS.has(key)) {
      throw new Error(`Metadata field "${id}": unknown card property "${key}"`);
    }
  }
  const rawSlot = input["slot"];
  if (!isMetadataCardSlot(rawSlot)) {
    throw new Error(
      `Metadata field "${id}": invalid card slot "${describeValue(rawSlot)}"`,
    );
  }
  const rule: MetadataFieldCardRule = { slot: rawSlot };
  const rawPriority = input["priority"];
  if (rawPriority !== undefined) {
    if (typeof rawPriority !== "number" || !Number.isFinite(rawPriority)) {
      throw new Error(`Metadata field "${id}": card priority must be a number`);
    }
    rule.priority = rawPriority;
  }
  const rawVisible = input["visible"];
  if (rawVisible !== undefined) {
    if (
      rawVisible !== true &&
      rawVisible !== false &&
      rawVisible !== "when-set"
    ) {
      throw new Error(
        `Metadata field "${id}": card visible must be boolean or "when-set"`,
      );
    }
    rule.visible = rawVisible;
  }
  const rawMaxLength = input["maxLength"];
  if (rawMaxLength !== undefined) {
    if (
      typeof rawMaxLength !== "number" ||
      !Number.isFinite(rawMaxLength) ||
      rawMaxLength < 0
    ) {
      throw new Error(
        `Metadata field "${id}": card maxLength must be a non-negative number`,
      );
    }
    rule.maxLength = rawMaxLength;
  }
  return rule;
}

function normalizeEditorRule(
  input: unknown,
  id: string,
): MetadataFieldEditorRule | undefined {
  if (input === undefined) return undefined;
  if (!isPlainRecord(input)) {
    throw new Error(`Metadata field "${id}": editor must be an object`);
  }
  for (const key of Object.keys(input)) {
    if (!EDITOR_RULE_FIELDS.has(key)) {
      throw new Error(
        `Metadata field "${id}": unknown editor property "${key}"`,
      );
    }
  }
  const rule: MetadataFieldEditorRule = {};
  const rawControl = input["control"];
  if (rawControl !== undefined) {
    if (!isMetadataEditorControl(rawControl)) {
      throw new Error(
        `Metadata field "${id}": invalid editor control "${describeValue(rawControl)}"`,
      );
    }
    rule.control = rawControl;
  }
  return rule;
}

function freezeMetadataFieldDefinition(
  definition: MetadataFieldDefinition,
): MetadataFieldDefinition {
  if (definition.aliases !== undefined) Object.freeze(definition.aliases);
  if (definition.options !== undefined) Object.freeze(definition.options);
  if (definition.card !== undefined) Object.freeze(definition.card);
  if (definition.editor !== undefined) Object.freeze(definition.editor);
  Object.freeze(definition);
  return definition;
}

function normalizeMetadataFieldDefinition(
  input: unknown,
): MetadataFieldDefinition {
  if (!isPlainRecord(input)) {
    throw new Error("Metadata field definition must be an object");
  }
  for (const key of Object.keys(input)) {
    if (!DEFINITION_FIELDS.has(key)) {
      throw new Error(
        `Metadata field definition has unknown property "${key}"`,
      );
    }
  }
  const rawId = input["id"];
  if (typeof rawId !== "string") {
    throw new Error("Metadata field id must be a non-empty string");
  }
  const id = rawId.trim();
  if (id.length === 0) {
    throw new Error("Metadata field id must be a non-empty string");
  }
  if (isDangerousKey(id)) {
    throw new Error(`Metadata field id "${id}" is disallowed`);
  }
  const rawLabel = input["label"];
  if (typeof rawLabel !== "string") {
    throw new Error(`Metadata field "${id}": label must be a non-empty string`);
  }
  const label = rawLabel.trim();
  if (label.length === 0) {
    throw new Error(`Metadata field "${id}": label must be a non-empty string`);
  }
  const rawType = input["type"];
  if (!isMetadataFieldType(rawType)) {
    throw new Error(
      `Metadata field "${id}": invalid type "${describeValue(rawType)}"`,
    );
  }

  const definition: MetadataFieldDefinition = { id, label, type: rawType };

  const rawAliases = input["aliases"];
  if (rawAliases !== undefined) {
    definition.aliases = normalizeAliasList(rawAliases, id);
  }
  const rawMultiple = input["multiple"];
  if (rawMultiple !== undefined) {
    if (typeof rawMultiple !== "boolean") {
      throw new Error(`Metadata field "${id}": multiple must be a boolean`);
    }
    definition.multiple = rawMultiple;
  }
  const rawDefault = input["default"];
  if (rawDefault !== undefined) {
    definition.default = validateStrictMetadataValue(
      rawDefault,
      `Metadata field "${id}" default`,
    );
  }
  const rawOptions = input["options"];
  if (rawOptions !== undefined) {
    definition.options = normalizeOptionList(rawOptions, id);
  }
  const card = normalizeCardRule(input["card"], id);
  if (card !== undefined) definition.card = card;
  const editor = normalizeEditorRule(input["editor"], id);
  if (editor !== undefined) definition.editor = editor;
  const rawDescription = input["description"];
  if (rawDescription !== undefined) {
    if (typeof rawDescription !== "string") {
      throw new Error(`Metadata field "${id}": description must be a string`);
    }
    definition.description = rawDescription.trim();
  }
  return freezeMetadataFieldDefinition(definition);
}

const CORE_METADATA_FIELD_INPUTS: readonly MetadataFieldDefinition[] = [
  {
    id: "description",
    label: "Description",
    type: "string",
    aliases: ["summary"],
    card: {
      slot: "description",
      priority: 10,
      visible: "when-set",
      maxLength: 160,
    },
    editor: { control: "text" },
    description: "Short summary shown on note cards.",
  },
  {
    id: "tags",
    label: "Tags",
    type: "tags",
    multiple: true,
    card: { slot: "tags", priority: 10, visible: "when-set", maxLength: 32 },
    editor: { control: "pills" },
    description: "Comma-separated tags or a list of tags.",
  },
  {
    id: "aliases",
    label: "Aliases",
    type: "list",
    multiple: true,
    editor: { control: "pills" },
  },
  {
    id: "cssclasses",
    label: "CSS classes",
    type: "list",
    multiple: true,
    editor: { control: "pills" },
  },
  {
    id: "pinned",
    label: "Pinned",
    type: "boolean",
    card: { slot: "badge", priority: 0, visible: "when-set" },
    editor: { control: "checkbox" },
  },
  {
    id: "color",
    label: "Color",
    type: "color",
    card: { slot: "accent", priority: 0, visible: "when-set" },
    editor: { control: "swatch" },
  },
  {
    id: "icon",
    label: "Icon",
    type: "icon",
    card: { slot: "icon", priority: 0, visible: "when-set" },
    editor: { control: "icon" },
    description: "Icon id resolved to an SVG by the UI.",
  },
  {
    id: "date",
    label: "Date",
    type: "date",
    aliases: ["created", "updated"],
    card: { slot: "meta", priority: 20, visible: "when-set", maxLength: 32 },
    editor: { control: "date" },
    description: "ISO date, falling back to created or updated.",
  },
];

export const CORE_METADATA_FIELDS: readonly MetadataFieldDefinition[] =
  Object.freeze(
    CORE_METADATA_FIELD_INPUTS.map((definition) =>
      normalizeMetadataFieldDefinition(definition),
    ),
  );

interface RegisteredMetadataField {
  definition: MetadataFieldDefinition;
  source: MetadataFieldSource;
}

const metadataFields = new Map<string, RegisteredMetadataField>();
const metadataFieldAliases = new Map<string, string>();
const metadataFieldListeners = new Set<
  (fields: readonly MetadataFieldDefinition[]) => void
>();

function addMetadataFieldToMaps(
  definition: MetadataFieldDefinition,
  source: MetadataFieldSource,
): RegisteredMetadataField {
  const entry: RegisteredMetadataField = { definition, source };
  metadataFields.set(definition.id, entry);
  for (const alias of definition.aliases ?? []) {
    metadataFieldAliases.set(alias, definition.id);
  }
  return entry;
}

for (const definition of CORE_METADATA_FIELDS) {
  addMetadataFieldToMaps(definition, "builtin");
}

function notifyMetadataFieldListeners(): void {
  if (metadataFieldListeners.size === 0) return;
  const snapshot = getMetadataFields();
  for (const listener of [...metadataFieldListeners]) {
    listener(snapshot);
  }
}

function removeMetadataFieldEntry(id: string, entry: RegisteredMetadataField) {
  metadataFields.delete(id);
  for (const alias of entry.definition.aliases ?? []) {
    if (metadataFieldAliases.get(alias) === id) {
      metadataFieldAliases.delete(alias);
    }
  }
  notifyMetadataFieldListeners();
}

/**
 * Register a declarative metadata field. Throws on invalid definitions and on
 * id or alias conflicts. Built-in fields cannot be unregistered. The returned
 * cleanup is idempotent and only removes the field it registered.
 */
export function registerMetadataField(
  definition: MetadataFieldDefinition,
  source: MetadataFieldSource = "plugin",
): () => void {
  if (source !== "builtin" && source !== "plugin") {
    throw new Error(`Invalid metadata field source "${describeValue(source)}"`);
  }
  const normalized = normalizeMetadataFieldDefinition(definition);
  const existing = metadataFields.get(normalized.id);
  if (existing !== undefined) {
    throw new Error(`Metadata field "${normalized.id}" is already registered`);
  }
  const idAliasOwner = metadataFieldAliases.get(normalized.id);
  if (idAliasOwner !== undefined) {
    throw new Error(
      `Metadata field "${normalized.id}" conflicts with alias for "${idAliasOwner}"`,
    );
  }
  for (const alias of normalized.aliases ?? []) {
    const fieldOwner = metadataFields.get(alias);
    if (fieldOwner !== undefined) {
      throw new Error(
        `Metadata field "${normalized.id}": alias "${alias}" conflicts with field "${fieldOwner.definition.id}"`,
      );
    }
    const aliasOwner = metadataFieldAliases.get(alias);
    if (aliasOwner !== undefined) {
      throw new Error(
        `Metadata field "${normalized.id}": alias "${alias}" conflicts with alias for "${aliasOwner}"`,
      );
    }
  }

  const entry = addMetadataFieldToMaps(normalized, source);
  notifyMetadataFieldListeners();
  let unregistered = false;
  return () => {
    if (unregistered) return;
    unregistered = true;
    if (metadataFields.get(normalized.id) !== entry) return;
    removeMetadataFieldEntry(normalized.id, entry);
  };
}

/** Unregister a plugin metadata field by id. Built-ins return false. */
export function unregisterMetadataField(id: string): boolean {
  const key = id.trim();
  if (key.length === 0) return false;
  const entry = metadataFields.get(key);
  if (entry === undefined) return false;
  if (entry.source === "builtin") return false;
  removeMetadataFieldEntry(key, entry);
  return true;
}

/** Look up a field by canonical id or alias. */
export function getMetadataField(
  idOrAlias: string,
): MetadataFieldDefinition | undefined {
  const key = idOrAlias.trim();
  if (key.length === 0) return undefined;
  const direct = metadataFields.get(key);
  if (direct !== undefined) return direct.definition;
  const owner = metadataFieldAliases.get(key);
  if (owner === undefined) return undefined;
  return metadataFields.get(owner)?.definition;
}

/** Snapshot of registered fields in registration order. */
export function getMetadataFields(): readonly MetadataFieldDefinition[] {
  return [...metadataFields.values()].map((entry) => entry.definition);
}

/** Subscribe to registry changes. Returns the unsubscribe callback. */
export function onMetadataFieldsChanged(
  listener: (fields: readonly MetadataFieldDefinition[]) => void,
): () => void {
  metadataFieldListeners.add(listener);
  return () => {
    metadataFieldListeners.delete(listener);
  };
}

function createFieldLookup(
  registry?: readonly MetadataFieldDefinition[],
): Map<string, MetadataFieldDefinition> {
  const lookup = new Map<string, MetadataFieldDefinition>();
  const add = (definition: MetadataFieldDefinition): void => {
    lookup.set(definition.id, definition);
    for (const alias of definition.aliases ?? []) {
      lookup.set(alias, definition);
    }
  };
  for (const definition of CORE_METADATA_FIELDS) add(definition);
  for (const definition of registry ?? getMetadataFields()) add(definition);
  return lookup;
}

/** Legacy `title` input is ignored and never becomes a custom property. */
const LEGACY_IGNORED_KEYS = new Set(["title"]);

const CORE_KEY_SET = new Set<string>(LEGACY_IGNORED_KEYS);
for (const definition of CORE_METADATA_FIELDS) {
  CORE_KEY_SET.add(definition.id);
  for (const alias of definition.aliases ?? []) CORE_KEY_SET.add(alias);
}

function coreKeys(id: string): readonly string[] {
  const definition = CORE_METADATA_FIELDS.find((field) => field.id === id);
  return [id, ...(definition?.aliases ?? [])];
}

const DESCRIPTION_KEYS = coreKeys("description");
const DATE_KEYS = coreKeys("date");

function metadataText(value: unknown): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : null;
  }
  if (typeof value === "boolean") return value ? "true" : "false";
  if (isRawValue(value)) return metadataText(value.raw);
  if (Array.isArray(value)) {
    const items: readonly unknown[] = value;
    for (const item of items) {
      const text = metadataText(item);
      if (text !== null) return text;
    }
    return null;
  }
  return null;
}

function splitStringList(value: unknown, stripLeadingHash: boolean): string[] {
  const results: string[] = [];
  const appendText = (text: string): void => {
    for (const part of text.split(/[,\r\n]+/)) {
      let item = part.trim();
      if (stripLeadingHash) {
        while (item.startsWith("#")) {
          item = item.slice(1).trim();
        }
      }
      if (item.length > 0) results.push(item);
    }
  };
  const visit = (input: unknown): void => {
    if (input === null || input === undefined) return;
    if (typeof input === "string") {
      appendText(input);
      return;
    }
    if (typeof input === "number") {
      if (Number.isFinite(input)) appendText(String(input));
      return;
    }
    if (typeof input === "boolean") {
      appendText(input ? "true" : "false");
      return;
    }
    if (isRawValue(input)) {
      appendText(input.raw);
      return;
    }
    if (Array.isArray(input)) {
      const items: readonly unknown[] = input;
      for (const item of items) visit(item);
    }
  };
  visit(value);
  return results;
}

function dedupeStrings(
  values: readonly string[],
  caseInsensitive: boolean,
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const key = caseInsensitive ? value.toLowerCase() : value;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(value);
  }
  return result;
}

/** Split comma/newline tag text or lists, strip leading `#`, dedupe by case. */
export function parseMetadataTags(value: unknown): string[] {
  return dedupeStrings(splitStringList(value, true), true);
}

/** Split comma/newline list text or lists, trim, and dedupe exact strings. */
export function parseMetadataList(value: unknown): string[] {
  return dedupeStrings(splitStringList(value, false), false);
}

function normalizeMetadataColor(value: unknown): NoteColor | null {
  let text: string | null = null;
  if (typeof value === "string") text = value.trim().toLowerCase();
  else if (isRawValue(value)) text = value.raw.trim().toLowerCase();
  if (text === null || text.length === 0) return null;
  for (const color of NOTE_COLORS) {
    if (color === text) return color;
  }
  return null;
}

function normalizeMetadataIcon(value: unknown): string | null {
  let text: string | null = null;
  if (typeof value === "string") text = value.trim().toLowerCase();
  else if (isRawValue(value)) text = value.raw.trim().toLowerCase();
  if (text === null || text.length === 0 || text.length > MAX_ICON_ID_LENGTH) {
    return null;
  }
  return ICON_ID_PATTERN.test(text) ? text : null;
}

function normalizeMetadataUrl(value: unknown): string | null {
  const text = metadataText(value);
  if (text === null || /\s/.test(text)) return null;
  try {
    const parsed = new URL(text);
    if (
      parsed.protocol !== "http:" &&
      parsed.protocol !== "https:" &&
      parsed.protocol !== "mailto:"
    ) {
      return null;
    }
    if (parsed.protocol === "mailto:" && parsed.pathname.trim().length === 0) {
      return null;
    }
    return text;
  } catch {
    return null;
  }
}

function parseBooleanValue(value: unknown): boolean | null {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (
      normalized === "true" ||
      normalized === "yes" ||
      normalized === "1" ||
      normalized === "on"
    ) {
      return true;
    }
    if (
      normalized === "false" ||
      normalized === "no" ||
      normalized === "0" ||
      normalized === "off"
    ) {
      return false;
    }
  }
  if (isRawValue(value)) return parseBooleanValue(value.raw);
  return null;
}

function parsePinnedValue(value: unknown): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    return normalized === "true" || normalized === "yes" || normalized === "1";
  }
  if (isRawValue(value)) return parsePinnedValue(value.raw);
  return false;
}

function normalizeMetadataFieldValue(
  definition: MetadataFieldDefinition | undefined,
  value: MetadataValue,
): MetadataValue {
  if (definition === undefined) return value;
  switch (definition.type) {
    case "string": {
      if (value === null) return null;
      if (typeof value === "string") return value;
      if (typeof value === "number") {
        return Number.isFinite(value) ? String(value) : null;
      }
      if (typeof value === "boolean") return value ? "true" : "false";
      if (isRawValue(value)) return value.raw.trim();
      return value;
    }
    case "number": {
      if (typeof value === "number") {
        return Number.isFinite(value) ? value : null;
      }
      if (typeof value === "string" && value.length > 0) {
        const parsed = Number(value);
        return Number.isFinite(parsed) ? parsed : null;
      }
      return null;
    }
    case "boolean":
      return parseBooleanValue(value);
    case "date":
      return metadataText(value);
    case "list":
      return value === null ? null : parseMetadataList(value);
    case "tags":
      return value === null ? null : parseMetadataTags(value);
    case "color":
      return value;
    case "icon":
      return normalizeMetadataIcon(value);
    case "enum": {
      const text = metadataText(value);
      if (text === null) return null;
      const options = definition.options;
      if (options === undefined || options.length === 0) return text;
      const exact = options.find((option) => option === text);
      if (exact !== undefined) return exact;
      const lower = text.toLowerCase();
      const folded = options.find((option) => option.toLowerCase() === lower);
      return folded ?? null;
    }
    case "url":
      return normalizeMetadataUrl(value);
    case "map": {
      if (
        typeof value !== "object" ||
        value === null ||
        Array.isArray(value) ||
        isRawValue(value)
      ) {
        return null;
      }
      return value;
    }
    case "raw":
      return value;
  }
}

function collectMetadataEntries(
  input: readonly MetadataEntry[] | Record<string, unknown>,
): Array<[string, unknown]> {
  const result: Array<[string, unknown]> = [];
  if (Array.isArray(input)) {
    const entries: readonly unknown[] = input;
    for (const rawEntry of entries) {
      if (!isPlainRecord(rawEntry)) continue;
      const rawKey = rawEntry["key"];
      if (typeof rawKey !== "string") continue;
      const key = rawKey.trim();
      if (key.length === 0 || isDangerousKey(key)) continue;
      result.push([key, rawEntry["value"]]);
    }
    return result;
  }
  if (!isPlainRecord(input)) return result;
  for (const rawKey of Object.keys(input)) {
    const key = rawKey.trim();
    if (key.length === 0 || isDangerousKey(key)) continue;
    result.push([key, input[rawKey]]);
  }
  return result;
}

/**
 * Normalize frontmatter entries into derived note metadata.
 *
 * `rawValues` keeps generically normalized values, while `fields` applies
 * registered field types (tags become lists, booleans become booleans, and so
 * on). Invalid color values stay in `fields` under their raw spelling so no
 * data is lost while `color` itself falls back to null.
 */
export function deriveNoteMetadata(
  entries: readonly MetadataEntry[] | Record<string, unknown>,
  registry?: readonly MetadataFieldDefinition[],
): DerivedNoteMetadata {
  const lookup = createFieldLookup(registry);
  const rawValues: Record<string, MetadataValue> = {};
  const fields: Record<string, MetadataValue> = {};
  const typedEntries: Array<{
    key: string;
    definition: MetadataFieldDefinition | undefined;
    value: MetadataValue;
  }> = [];

  for (const [key, rawInput] of collectMetadataEntries(entries)) {
    if (LEGACY_IGNORED_KEYS.has(key.toLowerCase())) continue;
    const rawValue = normalizeMetadataValue(rawInput);
    const definition = lookup.get(key);
    const value = normalizeMetadataFieldValue(definition, rawValue);
    setOwnValue(rawValues, key, rawValue);
    setOwnValue(fields, key, value);
    typedEntries.push({ key, definition, value });
  }

  const properties: Record<string, string> = {};
  for (const entry of typedEntries) {
    const canonicalKey = entry.definition?.id ?? entry.key;
    if (CORE_KEY_SET.has(entry.key) || CORE_KEY_SET.has(canonicalKey)) {
      continue;
    }
    setOwnValue(properties, canonicalKey, formatMetadataValue(entry.value));
  }

  const rawValue = (key: string): MetadataValue =>
    getOwnValue(rawValues, key) ?? null;

  let description: string | null = null;
  for (const key of DESCRIPTION_KEYS) {
    const text = metadataText(rawValue(key));
    if (text !== null) {
      description = text;
      break;
    }
  }
  let date: string | null = null;
  for (const key of DATE_KEYS) {
    const text = metadataText(rawValue(key));
    if (text !== null) {
      date = text;
      break;
    }
  }

  return {
    description,
    tags: parseMetadataTags(rawValue("tags")),
    aliases: parseMetadataList(rawValue("aliases")),
    cssclasses: parseMetadataList(rawValue("cssclasses")),
    pinned: parsePinnedValue(rawValue("pinned")),
    color: normalizeMetadataColor(rawValue("color")),
    icon: normalizeMetadataIcon(rawValue("icon")),
    date,
    properties,
    fields,
    rawValues,
  };
}

/**
 * Resolve an explicit note color from metadata, or null when absent or not in
 * NOTE_COLORS. Colors are never assigned by hash.
 */
export function normalizeNoteColor(
  _path: string,
  meta?: { readonly color?: string | null } | null,
): NoteColor | null {
  return normalizeMetadataColor(meta?.color);
}

/**
 * Resolve a safe icon id from metadata, or null when absent or not a safe
 * slug. The UI chooses the SVG for an icon id and supplies its own fallback.
 */
export function normalizeNoteIcon(
  _path: string,
  meta?: {
    readonly color?: string | null;
    readonly icon?: string | null;
  } | null,
  _color?: NoteColor | null,
): string | null {
  void _path;
  void _color;
  return normalizeMetadataIcon(meta?.icon);
}

const DEFAULT_MAX_CARD_VALUE_LENGTH = 80;
const DEFAULT_MAX_CHIPS = 4;
const DEFAULT_MAX_BADGES = 4;
const DEFAULT_MAX_TAG_PILLS = 4;
const DEFAULT_CARD_PRIORITY = 100;

function sanitizeCardText(value: string): string {
  let result = "";
  for (const ch of value) {
    const codePoint = ch.codePointAt(0);
    const isControl =
      codePoint !== undefined &&
      (codePoint <= 0x1f || (codePoint >= 0x7f && codePoint <= 0x9f));
    result += isControl ? " " : ch;
  }
  return result.trim();
}

function truncateCardText(value: string, maxLength: number): string {
  const limit = Math.max(0, Math.floor(maxLength));
  const chars = Array.from(value);
  if (chars.length <= limit) return value;
  if (limit === 0) return "";
  if (limit === 1) return "…";
  return `${chars.slice(0, limit - 1).join("")}…`;
}

function resolveCardLimit(value: number | undefined, fallback: number): number {
  if (value === undefined) return fallback;
  if (value === Number.POSITIVE_INFINITY) return Number.MAX_SAFE_INTEGER;
  if (!Number.isFinite(value)) return fallback;
  return Math.max(0, Math.floor(value));
}

interface OrderedChip {
  priority: number;
  order: number;
  chip: CardChip;
}

interface OrderedBadge {
  priority: number;
  order: number;
  badge: CardBadge;
}

interface OrderedColor {
  priority: number;
  order: number;
  color: NoteColor;
}

interface OrderedIcon {
  priority: number;
  order: number;
  icon: string;
}

/**
 * Build the card view for derived metadata. Core rules control description,
 * tags, color, icon, pinned, and date; registered custom field rules contribute
 * chips, badges, and accent or icon overrides in ascending priority order.
 * Unknown custom fields become property chips up to maxChips. Color and accent
 * stay null unless metadata or a card rule supplies one. The card title comes
 * only from the caller's filename-derived fallback, never from metadata.
 */
export function resolveCardPresentation(
  meta: DerivedNoteMetadata,
  options: ResolveCardPresentationOptions = {},
): CardPresentation {
  const path = options.path ?? "";
  const lookup = createFieldLookup();
  const maxChips = resolveCardLimit(options.maxChips, DEFAULT_MAX_CHIPS);
  const maxBadges = resolveCardLimit(options.maxBadges, DEFAULT_MAX_BADGES);
  const maxTagPills = resolveCardLimit(
    options.maxTagPills,
    DEFAULT_MAX_TAG_PILLS,
  );

  const title = metadataText(options.titleFallback) ?? "";
  const color = normalizeNoteColor(path, meta);
  let accent: NoteColor | null = color;
  let icon = normalizeNoteIcon(path, meta, color);
  const pinned = options.pinnedOverride ?? meta.pinned;

  const descriptionRule = lookup.get("description")?.card;
  let description: string | null = null;
  if (descriptionRule?.visible !== false) {
    const rawDescription = metadataText(meta.description);
    if (rawDescription !== null) {
      const sanitized = sanitizeCardText(rawDescription);
      if (sanitized.length > 0) {
        description = truncateCardText(
          sanitized,
          descriptionRule?.maxLength ?? 160,
        );
      }
    }
  }

  const tagsRule = lookup.get("tags")?.card;
  let tags: string[] = [];
  if (tagsRule?.visible !== false) {
    const maxTagLength = tagsRule?.maxLength ?? 32;
    tags = meta.tags
      .map((tag) => truncateCardText(sanitizeCardText(tag), maxTagLength))
      .filter((tag) => tag.length > 0)
      .slice(0, maxTagPills);
  }

  const badgeCandidates: OrderedBadge[] = [];
  const chipCandidates: OrderedChip[] = [];
  const accentCandidates: OrderedColor[] = [];
  const iconCandidates: OrderedIcon[] = [];
  let order = 0;
  const nextOrder = (): number => {
    const current = order;
    order += 1;
    return current;
  };

  const pinnedDefinition = lookup.get("pinned");
  if (pinned && pinnedDefinition?.card?.visible !== false) {
    badgeCandidates.push({
      priority: pinnedDefinition?.card?.priority ?? 0,
      order: nextOrder(),
      badge: {
        id: "pinned",
        label: sanitizeCardText(pinnedDefinition?.label ?? "Pinned"),
        value: "true",
        slot: "badge",
      },
    });
  }

  const dateDefinition = lookup.get("date");
  const dateRule = dateDefinition?.card;
  if (meta.date !== null && dateRule?.visible !== false) {
    const rawDate = metadataText(meta.date);
    if (rawDate !== null) {
      const value = truncateCardText(
        sanitizeCardText(rawDate),
        dateRule?.maxLength ?? DEFAULT_MAX_CARD_VALUE_LENGTH,
      );
      if (value.length > 0) {
        badgeCandidates.push({
          priority: dateRule?.priority ?? 20,
          order: nextOrder(),
          badge: {
            id: "date",
            label: sanitizeCardText(dateDefinition?.label ?? "Date"),
            value,
            slot: dateRule?.slot === "badge" ? "badge" : "meta",
          },
        });
      }
    }
  }

  for (const key of Object.keys(meta.properties)) {
    if (isDangerousKey(key) || CORE_KEY_SET.has(key)) continue;
    const rawValue = meta.properties[key];
    const definition = lookup.get(key);
    const rule = definition?.card;
    if (rule?.visible === false) continue;
    const valueText = sanitizeCardText(rawValue);
    if (valueText.length === 0) continue;
    const rawLabel = sanitizeCardText(definition?.label ?? key);
    const label = rawLabel.length > 0 ? rawLabel : sanitizeCardText(key);
    const maxLength = rule?.maxLength ?? DEFAULT_MAX_CARD_VALUE_LENGTH;
    const value = truncateCardText(valueText, maxLength);
    if (value.length === 0) continue;

    if (rule !== undefined) {
      switch (rule.slot) {
        case "accent": {
          const colorValue = normalizeMetadataColor(valueText);
          if (colorValue !== null) {
            accentCandidates.push({
              priority: rule.priority ?? DEFAULT_CARD_PRIORITY,
              order: nextOrder(),
              color: colorValue,
            });
          }
          continue;
        }
        case "icon": {
          const iconValue = normalizeMetadataIcon(valueText);
          if (iconValue !== null) {
            iconCandidates.push({
              priority: rule.priority ?? DEFAULT_CARD_PRIORITY,
              order: nextOrder(),
              icon: iconValue,
            });
          }
          continue;
        }
        case "badge":
        case "meta":
          badgeCandidates.push({
            priority: rule.priority ?? DEFAULT_CARD_PRIORITY,
            order: nextOrder(),
            badge: {
              id: definition?.id ?? key,
              label,
              value,
              slot: rule.slot,
            },
          });
          continue;
        case "chip":
          chipCandidates.push({
            priority: rule.priority ?? DEFAULT_CARD_PRIORITY,
            order: nextOrder(),
            chip: {
              key: definition?.id ?? key,
              value,
              label,
            },
          });
          continue;
        case "description":
        case "tags":
          continue;
      }
    }

    chipCandidates.push({
      priority: DEFAULT_CARD_PRIORITY,
      order: nextOrder(),
      chip: { key: definition?.id ?? key, value, label },
    });
  }

  const byPriority = <T extends { priority: number; order: number }>(
    left: T,
    right: T,
  ): number => left.priority - right.priority || left.order - right.order;

  accentCandidates.sort(byPriority);
  iconCandidates.sort(byPriority);
  badgeCandidates.sort(byPriority);
  chipCandidates.sort(byPriority);

  const accentCandidate = accentCandidates[0];
  if (accentCandidate !== undefined) accent = accentCandidate.color;
  const iconCandidate = iconCandidates[0];
  if (iconCandidate !== undefined) icon = iconCandidate.icon;

  return {
    color,
    accent,
    icon,
    title,
    description,
    pinned,
    tags,
    chips: chipCandidates.slice(0, maxChips).map((candidate) => candidate.chip),
    badges: badgeCandidates
      .slice(0, maxBadges)
      .map((candidate) => candidate.badge),
  };
}
