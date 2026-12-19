import type { KeyScope } from "./keybindings";

/**
 * A command the shell or a plugin can run from the command palette.
 *
 * `aliases` are ex-style names (`w` for save, `qa` for quit-all). `run` is
 * deliberately zero-argument so the registry stays a plain map of callbacks;
 * commands that need state close over it in the embedding app. Commands that
 * want validated arguments can also expose `execute` and an `args` schema;
 * `executeCommand` prefers `execute` when both are present.
 */
export interface ChinuuCommand {
  id: string;
  name: string;
  aliases?: string[];
  run: () => void | Promise<void>;
  execute?: (ctx: CommandContext) => void | Promise<void>;
  args?: Record<string, CommandArgSchema>;
  source?: "builtin" | "plugin";
  description?: string;
}

export type CommandSource =
  "keybinding" | "palette" | "menu" | "plugin" | "api";

export interface CommandArgSchema {
  type: "string" | "number" | "boolean" | "enum" | "json";
  required?: boolean;
  default?: unknown;
  choices?: readonly string[];
  description?: string;
}

export interface CommandContext {
  commandId: string;
  source: CommandSource;
  scope?: KeyScope;
  args: Record<string, unknown>;
}

export interface CommandProvider {
  id: string;
  listCommands(): readonly ChinuuCommand[];
  invoke?(commandId: string, ctx: CommandContext): void | Promise<void>;
  dispose?(): void;
}

const commands = new Map<string, ChinuuCommand>();
const commandProviders = new Map<string, CommandProvider>();
const registeredListeners = new Set<(command: ChinuuCommand) => void>();

/**
 * Add or replace commands by `id`, in registration order.
 *
 * Listeners subscribed through `onCommandRegistered` are notified for each
 * command after it is stored, so a plugin system can observe later arrivals.
 */
export function registerCommands(commandsToRegister: readonly ChinuuCommand[]) {
  for (const command of commandsToRegister) {
    commands.set(command.id, command);
    for (const listener of registeredListeners) {
      listener(command);
    }
  }
}

/** Remove a command by id. Returns whether it was registered. */
export function unregisterCommand(id: string): boolean {
  return commands.delete(id);
}

/** Snapshot of the registered commands, in registration order. */
export function getCommands(): ChinuuCommand[] {
  const result = [...commands.values()];
  const seen = new Set(result.map((command) => command.id));
  for (const provider of commandProviders.values()) {
    for (const command of provider.listCommands()) {
      if (seen.has(command.id)) continue;
      seen.add(command.id);
      result.push(command);
    }
  }
  return result;
}

/** Look up a command by id across local registrations and providers. */
export function getCommand(id: string): ChinuuCommand | undefined {
  const local = commands.get(id);
  if (local !== undefined) return local;
  return findProviderCommand(id)?.command;
}

function findProviderCommand(
  id: string,
): { command: ChinuuCommand; provider: CommandProvider } | undefined {
  for (const provider of commandProviders.values()) {
    const command = provider
      .listCommands()
      .find((candidate) => candidate.id === id);
    if (command !== undefined) return { command, provider };
  }
  return undefined;
}

/**
 * Register a command provider. Provider commands are visible through
 * `getCommands` and `getCommand` unless a local command shadows their id.
 * The returned cleanup unregisters the provider and calls its `dispose`.
 */
export function registerCommandProvider(provider: CommandProvider): () => void {
  if (typeof provider.id !== "string" || provider.id.length === 0) {
    throw new TypeError("Command provider requires a non-empty id");
  }
  const existing = commandProviders.get(provider.id);
  if (existing !== undefined && existing !== provider) {
    existing.dispose?.();
  }
  commandProviders.set(provider.id, provider);
  for (const command of provider.listCommands()) {
    for (const listener of registeredListeners) {
      listener(command);
    }
  }
  let unregistered = false;
  return () => {
    if (unregistered) return;
    unregistered = true;
    if (commandProviders.get(provider.id) === provider) {
      commandProviders.delete(provider.id);
      provider.dispose?.();
    }
  };
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const prototype = Object.getPrototypeOf(value) as unknown;
  return prototype === Object.prototype || prototype === null;
}

type CommandArgValue =
  | string
  | number
  | boolean
  | null
  | CommandArgValue[]
  | { [key: string]: CommandArgValue };

function isCommandArgValue(value: unknown): value is CommandArgValue {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean"
  ) {
    return true;
  }
  if (typeof value === "number") return Number.isFinite(value);
  if (Array.isArray(value)) {
    const entries: readonly unknown[] = value;
    return entries.every((entry) => isCommandArgValue(entry));
  }
  if (isPlainRecord(value)) {
    for (const entry of Object.values(value)) {
      if (!isCommandArgValue(entry)) return false;
    }
    return true;
  }
  return false;
}

function coerceCommandArg(
  commandId: string,
  name: string,
  schema: CommandArgSchema,
  value: unknown,
): CommandArgValue {
  switch (schema.type) {
    case "string": {
      if (typeof value !== "string") {
        throw new Error(
          `Argument "${name}" for command "${commandId}" must be a string`,
        );
      }
      return value;
    }
    case "number": {
      if (typeof value === "number") {
        if (!Number.isFinite(value)) {
          throw new Error(
            `Argument "${name}" for command "${commandId}" must be a finite number`,
          );
        }
        return value;
      }
      if (typeof value === "string" && value.trim().length > 0) {
        const parsed = Number(value);
        if (Number.isFinite(parsed)) return parsed;
      }
      throw new Error(
        `Argument "${name}" for command "${commandId}" must be a number`,
      );
    }
    case "boolean": {
      if (typeof value === "boolean") return value;
      if (typeof value === "string") {
        const normalized = value.trim().toLowerCase();
        if (normalized === "true") return true;
        if (normalized === "false") return false;
      }
      throw new Error(
        `Argument "${name}" for command "${commandId}" must be a boolean`,
      );
    }
    case "enum": {
      const choices = schema.choices;
      if (choices === undefined || choices.length === 0) {
        throw new Error(
          `Argument "${name}" for command "${commandId}" has no enum choices`,
        );
      }
      if (typeof value !== "string" || !choices.includes(value)) {
        throw new Error(
          `Argument "${name}" for command "${commandId}" must be one of: ${choices.join(", ")}`,
        );
      }
      return value;
    }
    case "json": {
      if (typeof value === "string") {
        try {
          const parsed: unknown = JSON.parse(value);
          if (isCommandArgValue(parsed)) return parsed;
          throw new Error(
            `Argument "${name}" for command "${commandId}" must be valid JSON`,
          );
        } catch {
          throw new Error(
            `Argument "${name}" for command "${commandId}" must be valid JSON`,
          );
        }
      }
      if (
        typeof value === "function" ||
        typeof value === "symbol" ||
        typeof value === "bigint" ||
        typeof value === "undefined"
      ) {
        throw new Error(
          `Argument "${name}" for command "${commandId}" must be JSON-serializable`,
        );
      }
      try {
        const encoded = JSON.stringify(value);
        if (encoded === undefined || !isCommandArgValue(value)) {
          throw new Error(
            `Argument "${name}" for command "${commandId}" must be JSON-serializable`,
          );
        }
      } catch {
        throw new Error(
          `Argument "${name}" for command "${commandId}" must be JSON-serializable`,
        );
      }
      if (!isCommandArgValue(value)) {
        throw new Error(
          `Argument "${name}" for command "${commandId}" must be JSON-serializable`,
        );
      }
      return value;
    }
    default:
      throw new Error(
        `Argument "${name}" for command "${commandId}" has an invalid schema type`,
      );
  }
}

function validateCommandArgs(
  command: ChinuuCommand,
  rawArgs: Record<string, unknown>,
): Record<string, unknown> {
  const schema = command.args;
  if (schema === undefined) return { ...rawArgs };
  if (!isPlainRecord(schema)) {
    throw new Error(`Command "${command.id}" has an invalid args schema`);
  }
  for (const key of Object.keys(rawArgs)) {
    if (!Object.prototype.hasOwnProperty.call(schema, key)) {
      throw new Error(
        `Command "${command.id}" does not accept argument "${key}"`,
      );
    }
  }

  const result: Record<string, unknown> = {};
  for (const [name, entry] of Object.entries(schema)) {
    const hasInput =
      Object.prototype.hasOwnProperty.call(rawArgs, name) &&
      rawArgs[name] !== undefined;
    let value: unknown;
    if (hasInput) {
      value = rawArgs[name];
    } else if (entry.default !== undefined) {
      value = entry.default;
    } else if (entry.required === true) {
      throw new Error(
        `Command "${command.id}" is missing required argument "${name}"`,
      );
    } else {
      continue;
    }
    result[name] = coerceCommandArg(command.id, name, entry, value);
  }
  return result;
}

/**
 * Execute a registered or provider command with validated/coerced args.
 *
 * Throws an `Error` for unknown commands, invalid/missing arguments, and
 * failed validations. Provider commands invoke `provider.invoke` when present,
 * otherwise `command.execute`, otherwise `command.run`. Local commands prefer
 * `command.execute` over `command.run`.
 */
export async function executeCommand(
  id: string,
  context: Partial<CommandContext> = {},
): Promise<void> {
  const local = commands.get(id);
  const providerLookup =
    local === undefined ? findProviderCommand(id) : undefined;
  const command = local ?? providerLookup?.command;
  if (command === undefined) {
    throw new Error(`Unknown command "${id}"`);
  }

  const contextRecord: Partial<CommandContext> =
    typeof context === "object" && context !== null ? context : {};
  const rawArgs = contextRecord.args === undefined ? {} : contextRecord.args;
  if (!isPlainRecord(rawArgs)) {
    throw new Error(`Arguments for command "${id}" must be an object`);
  }
  const args = validateCommandArgs(command, rawArgs);
  const resultContext: CommandContext = {
    commandId: id,
    source: contextRecord.source ?? "api",
    ...(contextRecord.scope !== undefined
      ? { scope: contextRecord.scope }
      : {}),
    args,
  };

  if (providerLookup !== undefined) {
    if (providerLookup.provider.invoke !== undefined) {
      await providerLookup.provider.invoke(id, resultContext);
      return;
    }
    if (command.execute !== undefined) {
      await command.execute(resultContext);
      return;
    }
    if (typeof command.run !== "function") {
      throw new Error(`Command "${id}" has no executor`);
    }
    await command.run();
    return;
  }

  if (command.execute !== undefined) {
    await command.execute(resultContext);
    return;
  }
  if (typeof command.run !== "function") {
    throw new Error(`Command "${id}" has no executor`);
  }
  await command.run();
}

/**
 * Observe registrations as they happen. Returns the unsubscribe callback.
 */
export function onCommandRegistered(
  listener: (command: ChinuuCommand) => void,
): () => void {
  registeredListeners.add(listener);
  return () => {
    registeredListeners.delete(listener);
  };
}

const MATCH_SEPARATORS = /[\s\-_]+/g;

function normalizeForMatch(value: string): string {
  return value.toLowerCase().replace(MATCH_SEPARATORS, "");
}

function normalizeForCaseExactMatch(value: string): string {
  return value.replace(MATCH_SEPARATORS, "");
}

/**
 * Score `query` as a subsequence of `target`, preferring runs and word starts.
 *
 * Returns 0 when the query does not match, and a positive score otherwise.
 * Empty queries match everything with the neutral score 1. Spaces, hyphens and
 * underscores are ignored so `focus-files` can match `Focus files`, while
 * punctuation such as `!` remains significant for `q!`/`qa!` aliases. A
 * case-exact match outranks a case-folded one so case-distinct aliases such as
 * `gt`/`gT` stay distinguishable.
 */
export function fuzzyScore(query: string, target: string): number {
  const trimmedQuery = query.trim();
  const trimmedTarget = target.trim();
  const q = normalizeForMatch(trimmedQuery);
  const t = normalizeForMatch(trimmedTarget);
  if (q.length === 0) return 1;
  if (q.length > t.length) return 0;

  let queryIndex = 0;
  let score = 0;
  let streak = 0;
  let lastMatchIndex = -2;

  for (
    let targetIndex = 0;
    targetIndex < t.length && queryIndex < q.length;
    targetIndex += 1
  ) {
    if (t[targetIndex] !== q[queryIndex]) continue;
    streak = lastMatchIndex === targetIndex - 1 ? streak + 1 : 0;
    score += 10 + streak * 5;
    if (targetIndex === 0) score += 10;
    lastMatchIndex = targetIndex;
    queryIndex += 1;
  }

  if (queryIndex < q.length) return 0;
  if (t === q) score += 100;
  else if (t.startsWith(q)) score += 50;
  if (
    normalizeForCaseExactMatch(trimmedTarget) ===
    normalizeForCaseExactMatch(trimmedQuery)
  ) {
    score += 200;
  }
  return score;
}

/** Whether `query` fuzzy-matches `target` (simple subsequence match). */
export function fuzzyMatch(query: string, target: string): boolean {
  return fuzzyScore(query, target) > 0;
}
