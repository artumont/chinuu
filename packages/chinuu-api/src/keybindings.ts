/**
 * Pure keybinding parsing, matching, resolution, and conflict helpers.
 *
 * The module has no DOM or framework dependencies so the same logic can drive
 * the desktop shell, the editor, and tests. Chords use a canonical form:
 * named keys are lowercase tokens (`space`, `tab`, `esc`, ...), ASCII letters
 * are lowercase with `shift` reflecting uppercase, and printable symbols keep
 * their character with shift folded into the character itself.
 */

const KEY_SCOPE_VALUES = [
  "global",
  "editor",
  "panel",
  "files",
  "manager",
  "settings",
] as const;

const EDITOR_MODE_VALUES = ["normal", "insert", "visual", "replace"] as const;

const KEY_MODE_VALUES = [...EDITOR_MODE_VALUES, "any"] as const;

const KEYBINDING_SOURCE_VALUES = [
  "builtin",
  "user",
  "workspace",
  "plugin",
] as const;

export type KeyScope = (typeof KEY_SCOPE_VALUES)[number];
export type EditorMode = (typeof EDITOR_MODE_VALUES)[number];
export type KeyMode = (typeof KEY_MODE_VALUES)[number];
export type KeybindingSource = (typeof KEYBINDING_SOURCE_VALUES)[number];

export interface KeyChord {
  key: string;
  ctrl?: boolean;
  meta?: boolean;
  alt?: boolean;
  shift?: boolean;
}

export type KeySequence = readonly KeyChord[];

export interface KeybindingDefinition {
  id: string;
  command: string;
  keys: string;
  scope?: KeyScope;
  modes?: readonly KeyMode[];
  args?: Record<string, unknown>;
  description?: string;
  source?: KeybindingSource;
  enabled?: boolean;
  allowInTextInput?: boolean;
  timeoutMs?: number;
}

export interface KeybindingOverride {
  keys?: string | readonly string[];
  scope?: KeyScope;
  modes?: readonly KeyMode[];
  args?: Record<string, unknown>;
  description?: string;
  enabled?: boolean;
  allowInTextInput?: boolean;
  timeoutMs?: number;
}

export interface KeybindingLayer {
  source: "user" | "workspace";
  overrides: Record<string, KeybindingOverride>;
}

/**
 * A resolved binding. `sequence` is the primary normalized key sequence;
 * `sequences` contains every normalized alternative when an override supplied
 * an array of keys.
 */
export interface ParsedKeybinding {
  id: string;
  command: string;
  keys: string | readonly string[];
  sequence: KeySequence;
  sequences: readonly KeySequence[];
  scope: KeyScope;
  modes: readonly KeyMode[];
  args: Record<string, unknown>;
  description?: string;
  source: KeybindingSource;
  enabled: boolean;
  allowInTextInput: boolean;
  timeoutMs?: number;
}

export interface KeyEventLike {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
}

export interface KeybindingResolution {
  bindings: ParsedKeybinding[];
  errors: string[];
}

export type KeybindingOverrideValidation =
  { ok: true; value: KeybindingOverride } | { ok: false; error: string };

export type KeybindingsLayerValidation =
  | { ok: true; value: Record<string, KeybindingOverride> }
  | { ok: false; error: string };

export interface KeybindingConflict {
  sequence: KeySequence;
  scope: KeyScope;
  modes: readonly KeyMode[];
  bindingIds: string[];
}

export interface NextMatchOptions {
  /** When true, bindings with `allowInTextInput !== true` are ignored. */
  inTextInput?: boolean;
}

export type NextMatchResult =
  | { kind: "none" }
  | {
      kind: "pending";
      sequence: KeySequence;
      /** Present when the pending chords also already complete a binding. */
      complete?: ParsedKeybinding;
    }
  | { kind: "execute"; binding: ParsedKeybinding };

export interface ResolveKeybindingsOptions {
  leader?: KeyChord | string;
}

const NAMED_KEYS: Record<string, string> = {
  space: "space",
  tab: "tab",
  esc: "esc",
  cr: "cr",
  bs: "bs",
  up: "up",
  down: "down",
  left: "left",
  right: "right",
  del: "del",
  home: "home",
  end: "end",
  pageup: "pageup",
  pagedown: "pagedown",
};

/** DOM `KeyboardEvent.key` spellings mapped to canonical named keys. */
const EVENT_KEY_ALIASES: Record<string, string> = {
  " ": "space",
  Spacebar: "space",
  spacebar: "space",
  Enter: "cr",
  enter: "cr",
  Escape: "esc",
  escape: "esc",
  Backspace: "bs",
  backspace: "bs",
  Delete: "del",
  delete: "del",
  ArrowUp: "up",
  arrowup: "up",
  ArrowDown: "down",
  arrowdown: "down",
  ArrowLeft: "left",
  arrowleft: "left",
  ArrowRight: "right",
  arrowright: "right",
  PageUp: "pageup",
  pageup: "pageup",
  PageDown: "pagedown",
  pagedown: "pagedown",
};

const OVERRIDE_FIELDS = new Set([
  "keys",
  "scope",
  "modes",
  "args",
  "description",
  "enabled",
  "allowInTextInput",
  "timeoutMs",
]);

interface ModifierFlags {
  ctrl: boolean;
  meta: boolean;
  alt: boolean;
  shift: boolean;
}

interface ResolvedDraft {
  id: string;
  command: string;
  keys: string | string[];
  sequences: KeySequence[];
  scope: KeyScope;
  modes: KeyMode[];
  args: Record<string, unknown>;
  description?: string;
  source: KeybindingSource;
  enabled: boolean;
  allowInTextInput: boolean;
  timeoutMs?: number;
}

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

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : describeValue(error);
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const prototype = Object.getPrototypeOf(value) as unknown;
  return prototype === Object.prototype || prototype === null;
}

function isKeyScope(value: unknown): value is KeyScope {
  return (
    typeof value === "string" &&
    (KEY_SCOPE_VALUES as readonly string[]).includes(value)
  );
}

function isKeyMode(value: unknown): value is KeyMode {
  return (
    typeof value === "string" &&
    (KEY_MODE_VALUES as readonly string[]).includes(value)
  );
}

function isKeybindingSource(value: unknown): value is KeybindingSource {
  return (
    typeof value === "string" &&
    (KEYBINDING_SOURCE_VALUES as readonly string[]).includes(value)
  );
}

function lookupNamedKey(value: string): string | undefined {
  const lower = value.toLowerCase();
  if (Object.prototype.hasOwnProperty.call(NAMED_KEYS, lower)) {
    return NAMED_KEYS[lower];
  }
  return undefined;
}

function canonicalSpecialKey(raw: string): string | undefined {
  const named = lookupNamedKey(raw);
  if (named !== undefined) return named;
  if (Object.prototype.hasOwnProperty.call(EVENT_KEY_ALIASES, raw)) {
    return EVENT_KEY_ALIASES[raw];
  }
  return undefined;
}

function isAsciiLower(ch: string): boolean {
  return ch.length === 1 && ch >= "a" && ch <= "z";
}

function isAsciiUpper(ch: string): boolean {
  return ch.length === 1 && ch >= "A" && ch <= "Z";
}

function singlePrintableCodePoint(value: string): string | undefined {
  const chars = Array.from(value);
  if (chars.length !== 1) return undefined;
  const ch = chars[0];
  const codePoint = ch.codePointAt(0);
  if (codePoint === undefined || codePoint < 0x20 || codePoint === 0x7f) {
    return undefined;
  }
  return ch;
}

function makeChord(key: string, modifiers: ModifierFlags): KeyChord {
  const chord: KeyChord = { key };
  if (modifiers.ctrl) chord.ctrl = true;
  if (modifiers.meta) chord.meta = true;
  if (modifiers.alt) chord.alt = true;
  if (modifiers.shift) chord.shift = true;
  return chord;
}

function normalizeChord(chord: KeyChord): KeyChord {
  if (typeof chord.key !== "string" || chord.key.length === 0) {
    throw new Error("Key chord requires a non-empty key");
  }
  const modifiers: ModifierFlags = {
    ctrl: chord.ctrl === true,
    meta: chord.meta === true,
    alt: chord.alt === true,
    shift: chord.shift === true,
  };
  let key = chord.key;
  const special = canonicalSpecialKey(key);
  if (special !== undefined) {
    key = special;
  } else {
    const ch = singlePrintableCodePoint(key);
    if (ch !== undefined) {
      if (isAsciiUpper(ch)) {
        key = ch.toLowerCase();
        modifiers.shift = true;
      } else if (isAsciiLower(ch)) {
        key = ch;
      } else if (ch === " ") {
        key = "space";
      } else {
        key = ch;
        // Printable symbols already encode shift (for example `!` and `1`).
        modifiers.shift = false;
      }
    } else {
      key = key.toLowerCase();
    }
  }
  return makeChord(key, modifiers);
}

function chordsEqual(a: KeyChord, b: KeyChord): boolean {
  return (
    a.key === b.key &&
    (a.ctrl === true) === (b.ctrl === true) &&
    (a.meta === true) === (b.meta === true) &&
    (a.alt === true) === (b.alt === true) &&
    (a.shift === true) === (b.shift === true)
  );
}

function normalizeSequence(sequence: KeySequence): KeySequence {
  return sequence.map((chord) => normalizeChord(chord));
}

function chordFromParts(
  keyPart: string,
  modifiers: ModifierFlags,
  tokenLabel: string,
): KeyChord {
  const named = lookupNamedKey(keyPart);
  if (named !== undefined) {
    return makeChord(named, modifiers);
  }
  const ch = singlePrintableCodePoint(keyPart);
  if (ch === undefined || /\s/.test(ch) || ch === "<" || ch === ">") {
    throw new Error(`Unknown key "${keyPart}" in ${tokenLabel}`);
  }
  const shift = modifiers.shift;
  if (isAsciiUpper(ch)) {
    return makeChord(ch.toLowerCase(), { ...modifiers, shift: true });
  }
  if (isAsciiLower(ch)) {
    return makeChord(ch, { ...modifiers, shift });
  }
  return makeChord(ch, { ...modifiers, shift: false });
}

function chordFromPlainChar(ch: string): KeyChord {
  return chordFromParts(
    ch,
    { ctrl: false, meta: false, alt: false, shift: false },
    "key sequence",
  );
}

function parseKeyToken(
  content: string,
  leader: KeyChord | undefined,
  allowLeader: boolean,
): KeyChord {
  if (content.length === 0) {
    throw new Error("Empty key token <>");
  }
  if (content.toLowerCase() === "leader") {
    if (!allowLeader || leader === undefined) {
      throw new Error("Key token <leader> is not valid here");
    }
    return { ...leader };
  }

  const parts = content.split("-");
  if (parts.length === 1) {
    const named = lookupNamedKey(parts[0]);
    if (named === undefined) {
      throw new Error(`Unknown key token <${content}>`);
    }
    return makeChord(named, {
      ctrl: false,
      meta: false,
      alt: false,
      shift: false,
    });
  }
  const keyPart = parts[parts.length - 1];
  const modifierParts = parts.slice(0, -1);

  const modifiers: ModifierFlags = {
    ctrl: false,
    meta: false,
    alt: false,
    shift: false,
  };
  for (const part of modifierParts) {
    if (part.length !== 1) {
      throw new Error(`Invalid modifier "${part}" in <${content}>`);
    }
    switch (part.toLowerCase()) {
      case "c":
        if (modifiers.ctrl) {
          throw new Error(`Duplicate modifier "${part}" in <${content}>`);
        }
        modifiers.ctrl = true;
        break;
      case "a":
        if (modifiers.alt) {
          throw new Error(`Duplicate modifier "${part}" in <${content}>`);
        }
        modifiers.alt = true;
        break;
      case "m":
        if (modifiers.meta) {
          throw new Error(`Duplicate modifier "${part}" in <${content}>`);
        }
        modifiers.meta = true;
        break;
      case "s":
        if (modifiers.shift) {
          throw new Error(`Duplicate modifier "${part}" in <${content}>`);
        }
        modifiers.shift = true;
        break;
      default:
        throw new Error(`Unknown modifier "${part}" in <${content}>`);
    }
  }

  if (keyPart.length === 0) {
    throw new Error(`Missing key in <${content}>`);
  }
  return chordFromParts(keyPart, modifiers, `<${content}>`);
}

function parseSequenceInternal(
  input: string,
  leaderInput: KeyChord | string | undefined,
  allowLeader: boolean,
): KeyChord[] {
  if (typeof input !== "string") {
    throw new Error("Key sequence must be a string");
  }
  if (input.length === 0 || input.trim().length === 0) {
    throw new Error("Key sequence must not be empty");
  }

  const leader =
    allowLeader && leaderInput !== undefined
      ? resolveLeaderInput(leaderInput)
      : undefined;

  const chars = Array.from(input);
  const chords: KeyChord[] = [];
  for (let index = 0; index < chars.length;) {
    const ch = chars[index];
    if (ch === "<") {
      let end = index + 1;
      while (end < chars.length && chars[end] !== ">") {
        if (chars[end] === "<") {
          throw new Error(`Malformed key token in "${input}"`);
        }
        end += 1;
      }
      if (end >= chars.length) {
        throw new Error(`Unterminated key token in "${input}"`);
      }
      const content = chars.slice(index + 1, end).join("");
      chords.push(
        parseKeyToken(
          content,
          allowLeader
            ? (leader ?? resolveLeaderInput(leaderInput ?? "<space>"))
            : undefined,
          allowLeader,
        ),
      );
      index = end + 1;
    } else if (ch === ">") {
      throw new Error(`Unexpected ">" in key sequence "${input}"`);
    } else {
      if (/\s/.test(ch)) {
        throw new Error(`Whitespace is not allowed in key sequence "${input}"`);
      }
      chords.push(chordFromPlainChar(ch));
      index += 1;
    }
  }
  if (chords.length === 0) {
    throw new Error("Key sequence must not be empty");
  }
  return chords;
}

function resolveLeaderInput(leader: KeyChord | string): KeyChord {
  if (typeof leader === "string") return parseLeader(leader);
  if (
    !isPlainRecord(leader) ||
    typeof leader.key !== "string" ||
    leader.key.length === 0
  ) {
    throw new Error("Leader must be a key chord or key string");
  }
  const chord: KeyChord = { key: leader.key };
  if (leader.ctrl === true) chord.ctrl = true;
  if (leader.meta === true) chord.meta = true;
  if (leader.alt === true) chord.alt = true;
  if (leader.shift === true) chord.shift = true;
  return normalizeChord(chord);
}

/**
 * Parse a leader key, defaulting to `<space>`. The leader must be exactly one
 * chord and cannot itself reference `<leader>`.
 */
export function parseLeader(input = "<space>"): KeyChord {
  const chords = parseSequenceInternal(input, undefined, false);
  if (chords.length !== 1) {
    throw new Error(`Leader must be a single key chord: "${input}"`);
  }
  return chords[0];
}

/** Parse exactly one normalized chord from a keybinding string. */
export function parseChord(
  input: string,
  leader?: KeyChord | string,
): KeyChord {
  const chords = parseSequenceInternal(input, leader, true);
  if (chords.length !== 1) {
    throw new Error(
      `Expected one key chord, got ${chords.length} in "${input}"`,
    );
  }
  return chords[0];
}

/** Parse an adjacent sequence such as `gg`, `<leader>w`, or `<C-w>h`. */
export function parseKeySequence(
  input: string,
  leader?: KeyChord | string,
): KeySequence {
  return parseSequenceInternal(input, leader, true);
}

function formatSingleChord(
  chord: KeyChord,
  leader?: KeyChord | string,
): string {
  const normalized = normalizeChord(chord);
  if (leader !== undefined) {
    const normalizedLeader = resolveLeaderInput(leader);
    if (chordsEqual(normalized, normalizedLeader)) return "<leader>";
  }

  const modifiers: string[] = [];
  if (normalized.ctrl === true) modifiers.push("C");
  if (normalized.alt === true) modifiers.push("A");
  if (normalized.meta === true) modifiers.push("M");
  if (normalized.shift === true) modifiers.push("S");

  const special = lookupNamedKey(normalized.key);
  if (special !== undefined) {
    if (modifiers.length === 0) return `<${special}>`;
    return `<${modifiers.join("-")}-${special}>`;
  }

  const ch = singlePrintableCodePoint(normalized.key);
  if (ch !== undefined) {
    if (isAsciiLower(ch) && normalized.shift === true) {
      const hasOtherModifier =
        normalized.ctrl === true ||
        normalized.alt === true ||
        normalized.meta === true;
      if (!hasOtherModifier) return ch.toUpperCase();
      return `<${modifiers.join("-")}-${ch}>`;
    }
    if (modifiers.length === 0) return ch;
    return `<${modifiers.join("-")}-${ch}>`;
  }

  if (modifiers.length === 0) return normalized.key;
  return `<${modifiers.join("-")}-${normalized.key}>`;
}

/**
 * Format one chord. When `leader` is supplied and the chord equals it, the
 * chord is emitted as `<leader>`.
 */
export function formatChord(
  chord: KeyChord,
  leader?: KeyChord | string,
): string {
  return formatSingleChord(chord, leader);
}

/** Format a sequence as adjacent tokens, optionally abbreviating the leader. */
export function formatKeySequence(
  sequence: KeySequence,
  leader?: KeyChord | string,
): string {
  return sequence.map((chord) => formatSingleChord(chord, leader)).join("");
}

/** Convert a DOM-like keyboard event to a canonical chord. */
export function eventToChord(event: KeyEventLike): KeyChord {
  const modifiers: ModifierFlags = {
    ctrl: event.ctrlKey === true,
    meta: event.metaKey === true,
    alt: event.altKey === true,
    shift: event.shiftKey === true,
  };
  const rawKey = event.key;
  const special = canonicalSpecialKey(rawKey);
  if (special !== undefined) {
    return makeChord(special, modifiers);
  }
  const ch = singlePrintableCodePoint(rawKey);
  if (ch !== undefined) {
    if (isAsciiUpper(ch)) {
      return makeChord(ch.toLowerCase(), { ...modifiers, shift: true });
    }
    if (isAsciiLower(ch)) {
      return makeChord(ch, modifiers);
    }
    if (ch === " ") {
      return makeChord("space", modifiers);
    }
    return makeChord(ch, { ...modifiers, shift: false });
  }
  return makeChord(rawKey.toLowerCase(), modifiers);
}

/** Whether a chord matches one keyboard event. */
export function chordMatchesEvent(
  chord: KeyChord,
  event: KeyEventLike,
): boolean {
  return chordsEqual(normalizeChord(chord), eventToChord(event));
}

/** Whether a one-chord sequence matches one keyboard event. */
export function sequenceMatchesEvent(
  sequence: KeySequence,
  event: KeyEventLike,
): boolean {
  return sequence.length === 1 && chordMatchesEvent(sequence[0], event);
}

function parseKeyModes(value: unknown): KeyMode[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error("modes must be a non-empty array");
  }
  const entries: readonly unknown[] = value;
  const modes: KeyMode[] = [];
  for (const entry of entries) {
    if (!isKeyMode(entry)) {
      throw new Error(`Invalid key mode "${describeValue(entry)}"`);
    }
    modes.push(entry);
  }
  return modes;
}

function parseTimeoutMs(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    throw new Error("timeoutMs must be a finite non-negative number");
  }
  return value;
}

function normalizeDefinition(
  input: KeybindingDefinition,
  leader: KeyChord,
): ResolvedDraft {
  if (!isPlainRecord(input)) {
    throw new Error("binding must be an object");
  }
  if (typeof input.id !== "string" || input.id.length === 0) {
    throw new Error("id must be a non-empty string");
  }
  if (typeof input.command !== "string" || input.command.length === 0) {
    throw new Error("command must be a non-empty string");
  }
  if (typeof input.keys !== "string" || input.keys.length === 0) {
    throw new Error("keys must be a non-empty string");
  }

  const sequence = parseKeySequence(input.keys, leader);
  let scope: KeyScope = "global";
  if (input.scope !== undefined) {
    if (!isKeyScope(input.scope)) {
      throw new Error(`Invalid scope "${describeValue(input.scope)}"`);
    }
    scope = input.scope;
  }
  const modes: KeyMode[] =
    input.modes === undefined ? ["any"] : parseKeyModes(input.modes);
  let args: Record<string, unknown> = {};
  if (input.args !== undefined) {
    if (!isPlainRecord(input.args)) {
      throw new Error("args must be an object");
    }
    args = { ...input.args };
  }
  let description: string | undefined;
  if (input.description !== undefined) {
    if (typeof input.description !== "string") {
      throw new Error("description must be a string");
    }
    description = input.description;
  }
  let source: KeybindingSource = "builtin";
  if (input.source !== undefined) {
    if (!isKeybindingSource(input.source)) {
      throw new Error(`Invalid source "${describeValue(input.source)}"`);
    }
    source = input.source;
  }
  let enabled = true;
  if (input.enabled !== undefined) {
    if (typeof input.enabled !== "boolean") {
      throw new Error("enabled must be a boolean");
    }
    enabled = input.enabled;
  }
  let allowInTextInput = false;
  if (input.allowInTextInput !== undefined) {
    if (typeof input.allowInTextInput !== "boolean") {
      throw new Error("allowInTextInput must be a boolean");
    }
    allowInTextInput = input.allowInTextInput;
  }
  let timeoutMs: number | undefined;
  if (input.timeoutMs !== undefined) {
    timeoutMs = parseTimeoutMs(input.timeoutMs);
  }

  return {
    id: input.id,
    command: input.command,
    keys: input.keys,
    sequences: [sequence],
    scope,
    modes,
    args,
    ...(description !== undefined ? { description } : {}),
    source,
    enabled,
    allowInTextInput,
    ...(timeoutMs !== undefined ? { timeoutMs } : {}),
  };
}

/**
 * Validate an untrusted keybinding override object. Keys, scopes, modes and
 * timeout values are checked structurally and key sequences are parsed with
 * the default leader.
 */
export function validateKeybindingOverride(
  input: unknown,
): KeybindingOverrideValidation {
  if (!isPlainRecord(input)) {
    return { ok: false, error: "Keybinding override must be an object" };
  }

  const value: KeybindingOverride = {};
  for (const field of Object.keys(input)) {
    const raw = input[field];
    if (raw === undefined) continue;
    if (!OVERRIDE_FIELDS.has(field)) {
      return {
        ok: false,
        error: `Unknown keybinding override property "${field}"`,
      };
    }
    try {
      switch (field) {
        case "keys": {
          if (typeof raw === "string") {
            if (raw.trim().length === 0) {
              throw new Error("keys must not be empty");
            }
            parseKeySequence(raw);
            value.keys = raw;
          } else if (Array.isArray(raw)) {
            if (raw.length === 0) {
              throw new Error("keys array must not be empty");
            }
            const entries: readonly unknown[] = raw;
            const keys: string[] = [];
            for (const entry of entries) {
              if (typeof entry !== "string") {
                throw new Error("keys array entries must be strings");
              }
              if (entry.trim().length === 0) {
                throw new Error("keys array entries must not be empty");
              }
              parseKeySequence(entry);
              keys.push(entry);
            }
            value.keys = keys;
          } else {
            throw new Error("keys must be a string or an array of strings");
          }
          break;
        }
        case "scope": {
          if (!isKeyScope(raw)) {
            throw new Error(`Invalid scope "${describeValue(raw)}"`);
          }
          value.scope = raw;
          break;
        }
        case "modes": {
          value.modes = parseKeyModes(raw);
          break;
        }
        case "args": {
          if (!isPlainRecord(raw)) {
            throw new Error("args must be an object");
          }
          value.args = { ...raw };
          break;
        }
        case "description": {
          if (typeof raw !== "string") {
            throw new Error("description must be a string");
          }
          value.description = raw;
          break;
        }
        case "enabled": {
          if (typeof raw !== "boolean") {
            throw new Error("enabled must be a boolean");
          }
          value.enabled = raw;
          break;
        }
        case "allowInTextInput": {
          if (typeof raw !== "boolean") {
            throw new Error("allowInTextInput must be a boolean");
          }
          value.allowInTextInput = raw;
          break;
        }
        case "timeoutMs": {
          value.timeoutMs = parseTimeoutMs(raw);
          break;
        }
      }
    } catch (error) {
      return { ok: false, error: errorMessage(error) };
    }
  }
  return { ok: true, value };
}

/**
 * Validate an untrusted layer override map keyed by binding id.
 */
export function validateKeybindingsLayer(
  input: unknown,
): KeybindingsLayerValidation {
  if (!isPlainRecord(input)) {
    return {
      ok: false,
      error: "Keybindings layer overrides must be an object",
    };
  }
  const entries: [string, KeybindingOverride][] = [];
  for (const [id, raw] of Object.entries(input)) {
    if (id.length === 0) {
      return { ok: false, error: "Binding id must not be empty" };
    }
    const result = validateKeybindingOverride(raw);
    if (!result.ok) {
      return { ok: false, error: `Override "${id}": ${result.error}` };
    }
    entries.push([id, result.value]);
  }
  return { ok: true, value: Object.fromEntries(entries) };
}

/**
 * Resolve default bindings through ordered user/workspace override layers.
 *
 * Overrides patch fields by binding id; omitted properties keep the previous
 * value. Invalid overrides and unknown ids are reported in `errors` and
 * skipped without throwing. Setting `enabled: false` keeps the resolved entry
 * visible but disables it for matching helpers. An applied override records
 * the layer's `source` on the resolved binding.
 */
export function resolveKeybindings(
  defaults: readonly KeybindingDefinition[],
  layers: readonly KeybindingLayer[] = [],
  options: ResolveKeybindingsOptions = {},
): KeybindingResolution {
  const errors: string[] = [];
  let leader: KeyChord;
  try {
    leader =
      options.leader === undefined
        ? parseLeader()
        : resolveLeaderInput(options.leader);
  } catch (error) {
    return { bindings: [], errors: [`invalid leader: ${errorMessage(error)}`] };
  }

  const drafts = new Map<string, ResolvedDraft>();
  for (let index = 0; index < defaults.length; index += 1) {
    const input = defaults[index];
    const label =
      isPlainRecord(input) &&
      typeof input.id === "string" &&
      input.id.length > 0
        ? input.id
        : `#${index}`;
    try {
      const draft = normalizeDefinition(input, leader);
      if (drafts.has(draft.id)) {
        errors.push(`default binding "${draft.id}" (#${index}): duplicate id`);
        drafts.delete(draft.id);
      }
      drafts.set(draft.id, draft);
    } catch (error) {
      errors.push(
        `default binding "${label}" (#${index}): ${errorMessage(error)}`,
      );
    }
  }

  for (let layerIndex = 0; layerIndex < layers.length; layerIndex += 1) {
    const layer = layers[layerIndex];
    if (!isPlainRecord(layer)) {
      errors.push(`layer ${layerIndex}: layer must be an object`);
      continue;
    }
    const source = layer.source;
    if (source !== "user" && source !== "workspace") {
      errors.push(
        `layer ${layerIndex}: invalid source "${describeValue(source)}"`,
      );
      continue;
    }
    const overrides: unknown = layer.overrides;
    if (!isPlainRecord(overrides)) {
      errors.push(
        `layer ${layerIndex} (${source}): overrides must be an object`,
      );
      continue;
    }

    for (const [id, rawOverride] of Object.entries(overrides)) {
      const existing = drafts.get(id);
      if (existing === undefined) {
        errors.push(
          `layer ${layerIndex} (${source}) override "${id}": unknown binding id`,
        );
        continue;
      }
      const validation = validateKeybindingOverride(rawOverride);
      if (!validation.ok) {
        errors.push(
          `layer ${layerIndex} (${source}) override "${id}": ${validation.error}`,
        );
        continue;
      }
      const override = validation.value;
      if (Object.keys(override).length === 0) continue;

      let parsedSequences: KeySequence[] | undefined;
      if (override.keys !== undefined) {
        try {
          const keyStrings =
            typeof override.keys === "string" ? [override.keys] : override.keys;
          parsedSequences = [];
          const seen = new Set<string>();
          for (const keyString of keyStrings) {
            const sequence = parseKeySequence(keyString, leader);
            const canonical = formatKeySequence(sequence);
            if (!seen.has(canonical)) {
              seen.add(canonical);
              parsedSequences.push(sequence);
            }
          }
        } catch (error) {
          errors.push(
            `layer ${layerIndex} (${source}) override "${id}": ${errorMessage(error)}`,
          );
          continue;
        }
      }

      if (override.keys !== undefined && parsedSequences !== undefined) {
        existing.keys =
          typeof override.keys === "string"
            ? override.keys
            : [...override.keys];
        existing.sequences = parsedSequences;
      }
      if (override.scope !== undefined) existing.scope = override.scope;
      if (override.modes !== undefined) existing.modes = [...override.modes];
      if (override.args !== undefined) existing.args = { ...override.args };
      if (override.description !== undefined) {
        existing.description = override.description;
      }
      if (override.enabled !== undefined) existing.enabled = override.enabled;
      if (override.allowInTextInput !== undefined) {
        existing.allowInTextInput = override.allowInTextInput;
      }
      if (override.timeoutMs !== undefined) {
        existing.timeoutMs = override.timeoutMs;
      }
      existing.source = source;
    }
  }

  const bindings: ParsedKeybinding[] = [];
  for (const draft of drafts.values()) {
    const sequences = draft.sequences.map((sequence) =>
      sequence.map((chord) => ({ ...chord })),
    );
    const primary = sequences[0];
    if (primary === undefined) continue;
    const keys = typeof draft.keys === "string" ? draft.keys : [...draft.keys];
    bindings.push({
      id: draft.id,
      command: draft.command,
      keys,
      sequence: primary,
      sequences,
      scope: draft.scope,
      modes: [...draft.modes],
      args: { ...draft.args },
      ...(draft.description !== undefined
        ? { description: draft.description }
        : {}),
      source: draft.source,
      enabled: draft.enabled,
      allowInTextInput: draft.allowInTextInput,
      ...(draft.timeoutMs !== undefined ? { timeoutMs: draft.timeoutMs } : {}),
    });
  }
  return { bindings, errors };
}

/**
 * Whether a binding applies to the active scope and editor mode. Global
 * bindings apply in every scope; non-global bindings require the exact scope.
 * A binding with `modes` containing `any` applies to every mode.
 */
export function bindingApplies(
  binding: ParsedKeybinding,
  scope: KeyScope,
  mode: KeyMode = "any",
): boolean {
  if (!binding.enabled) return false;
  if (binding.scope !== "global" && binding.scope !== scope) return false;
  if (binding.modes.includes("any")) return true;
  return binding.modes.includes(mode);
}

function overlappingScope(a: KeyScope, b: KeyScope): KeyScope | undefined {
  if (a === b) return a;
  if (a === "global") return b;
  if (b === "global") return a;
  return undefined;
}

function uniqueModes(modes: readonly KeyMode[]): KeyMode[] {
  const result: KeyMode[] = [];
  for (const mode of modes) {
    if (!result.includes(mode)) result.push(mode);
  }
  return result;
}

function overlappingModes(
  a: readonly KeyMode[],
  b: readonly KeyMode[],
): KeyMode[] {
  const aAny = a.includes("any");
  const bAny = b.includes("any");
  if (aAny && bAny) return ["any"];
  if (aAny) return uniqueModes(b.filter((mode) => mode !== "any"));
  if (bAny) return uniqueModes(a.filter((mode) => mode !== "any"));
  return uniqueModes(a.filter((mode) => b.includes(mode)));
}

/**
 * Find enabled bindings that share a sequence, overlapping scope, and
 * overlapping modes. Disabled bindings are ignored.
 */
export function findKeybindingConflicts(
  bindings: readonly ParsedKeybinding[],
): KeybindingConflict[] {
  interface Entry {
    binding: ParsedKeybinding;
    sequence: KeySequence;
    canonical: string;
  }
  const entries: Entry[] = [];
  for (const binding of bindings) {
    if (!binding.enabled) continue;
    for (const rawSequence of binding.sequences) {
      const sequence = normalizeSequence(rawSequence);
      entries.push({
        binding,
        sequence,
        canonical: formatKeySequence(sequence),
      });
    }
  }

  const conflicts: KeybindingConflict[] = [];
  for (let left = 0; left < entries.length; left += 1) {
    const a = entries[left];
    for (let right = left + 1; right < entries.length; right += 1) {
      const b = entries[right];
      if (a.binding.id === b.binding.id) continue;
      if (a.canonical !== b.canonical) continue;
      const scope = overlappingScope(a.binding.scope, b.binding.scope);
      if (scope === undefined) continue;
      const modes = overlappingModes(a.binding.modes, b.binding.modes);
      if (modes.length === 0) continue;
      conflicts.push({
        sequence: a.sequence.map((chord) => ({ ...chord })),
        scope,
        modes,
        bindingIds: [a.binding.id, b.binding.id],
      });
    }
  }
  return conflicts;
}

function sourceRank(source: KeybindingSource): number {
  switch (source) {
    case "builtin":
      return 0;
    case "plugin":
      return 1;
    case "user":
      return 2;
    case "workspace":
      return 3;
  }
}

function scopeSpecificity(scope: KeyScope): number {
  return scope === "global" ? 0 : 1;
}

function isPreferredBinding(
  candidate: ParsedKeybinding,
  candidateIndex: number,
  current: ParsedKeybinding,
  currentIndex: number,
): boolean {
  const scopeDifference =
    scopeSpecificity(candidate.scope) - scopeSpecificity(current.scope);
  if (scopeDifference !== 0) return scopeDifference > 0;
  const sourceDifference =
    sourceRank(candidate.source) - sourceRank(current.source);
  if (sourceDifference !== 0) return sourceDifference > 0;
  return candidateIndex > currentIndex;
}

/**
 * Advance a pending chord sequence by one keyboard event.
 *
 * `pendingSequence` holds chords already received but not yet executed. The
 * returned `pending` sequence is the full candidate after this event. If a
 * complete binding matches while a longer binding also has this candidate as
 * a prefix, `pending` is returned with `complete` set so the caller can decide
 * whether to wait for `timeoutMs` or execute immediately. Duplicate complete
 * matches resolve by more specific scope, then higher source priority
 * (`builtin < plugin < user < workspace`), then later definition order.
 */
export function nextMatch(
  bindings: readonly ParsedKeybinding[],
  pendingSequence: KeySequence,
  event: KeyEventLike,
  scope: KeyScope,
  mode: KeyMode = "any",
  options: NextMatchOptions = {},
): NextMatchResult {
  const candidate: KeyChord[] = [
    ...pendingSequence.map((chord) => normalizeChord(chord)),
    eventToChord(event),
  ];

  let bestComplete: ParsedKeybinding | undefined;
  let bestCompleteIndex = -1;
  let hasLonger = false;

  for (let index = 0; index < bindings.length; index += 1) {
    const binding = bindings[index];
    if (!bindingApplies(binding, scope, mode)) continue;
    if (options.inTextInput === true && binding.allowInTextInput !== true) {
      continue;
    }
    for (const rawSequence of binding.sequences) {
      const sequence = normalizeSequence(rawSequence);
      if (sequence.length < candidate.length) continue;
      let isPrefix = true;
      for (let position = 0; position < candidate.length; position += 1) {
        if (!chordsEqual(sequence[position], candidate[position])) {
          isPrefix = false;
          break;
        }
      }
      if (!isPrefix) continue;
      if (sequence.length === candidate.length) {
        if (
          bestComplete === undefined ||
          isPreferredBinding(binding, index, bestComplete, bestCompleteIndex)
        ) {
          bestComplete = binding;
          bestCompleteIndex = index;
        }
      } else {
        hasLonger = true;
      }
    }
  }

  if (hasLonger) {
    return bestComplete === undefined
      ? { kind: "pending", sequence: candidate }
      : { kind: "pending", sequence: candidate, complete: bestComplete };
  }
  if (bestComplete !== undefined) {
    return { kind: "execute", binding: bestComplete };
  }
  return { kind: "none" };
}
