import {
  bindingApplies,
  formatChord,
  formatKeySequence,
  type KeybindingResolution,
  type KeyChord,
  type KeyMode,
  type KeyScope,
  type KeySequence,
  type ParsedKeybinding,
} from "@chinuu/api";

/** One command reachable by pressing the next key of a pending chord. */
export interface WhichKeyOption {
  /** Formatted next key chord. */
  key: string;
  /** Human-readable command name. */
  command: string;
  /** Short explanation of what the command does. */
  description?: string;
}

/** Everything the which-key overlay needs to render a pending chord. */
export interface WhichKeyState {
  /** Formatting of the chord already typed. */
  prefix: string;
  options: readonly WhichKeyOption[];
}

export interface CommandInfo {
  name: string;
  description?: string;
}

function chordsEqual(left: KeyChord, right: KeyChord): boolean {
  return formatChord(left) === formatChord(right);
}

function sequenceStartsWith(
  sequence: KeySequence,
  prefix: KeySequence,
): boolean {
  if (sequence.length < prefix.length) return false;
  for (let index = 0; index < prefix.length; index += 1) {
    if (!chordsEqual(sequence[index], prefix[index])) return false;
  }
  return true;
}

function fallbackCommandName(id: string): string {
  return id
    .split("-")
    .map((part) =>
      part.length > 0 ? `${part[0].toUpperCase()}${part.slice(1)}` : part,
    )
    .join(" ");
}

function commandLabel(
  binding: ParsedKeybinding,
  lookupCommand: (id: string) => CommandInfo | undefined,
): { command: string; description?: string } {
  const info = lookupCommand(binding.command);
  const description = binding.description ?? info?.description;
  return {
    command: info?.name ?? fallbackCommandName(binding.command),
    ...(description !== undefined ? { description } : {}),
  };
}

interface Candidate {
  binding: ParsedKeybinding;
  nextChord: KeyChord;
  remaining: number;
  order: number;
}

/**
 * Group bindings whose sequence continues `pendingSequence` by their next
 * chord, respecting the active shell scope, editor mode and text-entry state.
 *
 * A next key that completes a binding wins over a longer sequence sharing that
 * key; longer-only continuations prefer the shortest remaining sequence.
 */
export function buildKeybindingOptions(
  resolution: KeybindingResolution,
  pendingSequence: KeySequence,
  scope: KeyScope,
  mode: KeyMode,
  inTextInput: boolean,
  lookupCommand: (id: string) => CommandInfo | undefined,
): WhichKeyOption[] {
  const groups = new Map<string, Candidate[]>();
  let order = 0;

  for (const binding of resolution.bindings) {
    if (!bindingApplies(binding, scope, mode)) continue;
    if (inTextInput && !binding.allowInTextInput) continue;
    for (const sequence of binding.sequences) {
      if (sequence.length <= pendingSequence.length) continue;
      if (!sequenceStartsWith(sequence, pendingSequence)) continue;
      const nextChord = sequence[pendingSequence.length];
      if (nextChord === undefined) continue;
      const key = formatChord(nextChord);
      const candidate: Candidate = {
        binding,
        nextChord,
        remaining: sequence.length - pendingSequence.length,
        order,
      };
      order += 1;
      const list = groups.get(key);
      if (list) list.push(candidate);
      else groups.set(key, [candidate]);
    }
  }

  const options: WhichKeyOption[] = [];
  const keys = [...groups.keys()].sort((a, b) => a.localeCompare(b));
  for (const key of keys) {
    const candidates = groups.get(key) ?? [];
    candidates.sort((a, b) => a.remaining - b.remaining || a.order - b.order);
    const chosen = candidates[0];
    if (chosen === undefined) continue;
    const label = commandLabel(chosen.binding, lookupCommand);
    options.push({
      key: formatChord(chosen.nextChord),
      command: label.command,
      ...(label.description !== undefined
        ? { description: label.description }
        : {}),
    });
  }
  return options;
}

/** Format a pending sequence, abbreviating a leader chord when possible. */
export function formatPendingPrefix(
  sequence: KeySequence,
  leader?: string,
): string {
  if (leader !== undefined) {
    try {
      return formatKeySequence(sequence, leader);
    } catch {
      // Fall through to plain formatting when the leader cannot be parsed.
    }
  }
  return formatKeySequence(sequence);
}
