/**
 * A command the shell or a plugin can run from the command palette.
 *
 * `aliases` are ex-style names (`w` for save, `qa` for quit-all). `run` is
 * deliberately zero-argument so the registry stays a plain map of callbacks;
 * commands that need state close over it in the embedding app.
 */
export interface ChinuuCommand {
  id: string;
  name: string;
  aliases?: string[];
  run: () => void | Promise<void>;
  description?: string;
}

const commands = new Map<string, ChinuuCommand>();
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
  return [...commands.values()];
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
