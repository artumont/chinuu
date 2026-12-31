import type { EditorView } from "@codemirror/view";
import { getCM, type vimState } from "@replit/codemirror-vim";

export type VimPendingMode = "normal" | "visual";

/** One key that can follow the current Vim pending prefix. */
export interface PendingKeyOption {
  key: string;
  command: string;
  description?: string;
}

/** Pending Vim chord state reported to the host overlay. */
export interface EditorPendingKeys {
  prefix: string;
  mode: VimPendingMode;
  options: readonly PendingKeyOption[];
}

function option(
  key: string,
  command: string,
  description: string,
): PendingKeyOption {
  return { key, command, description };
}

function gOptions(mode: VimPendingMode): PendingKeyOption[] {
  const options: PendingKeyOption[] = [
    option("g", "Go to first line", "Jump to the top of the document"),
    option("t", "Next tab", "Switch to the next editor tab"),
    option("T", "Previous tab", "Switch to the previous editor tab"),
    option("j", "Display line down", "Move down one screen line"),
    option("k", "Display line up", "Move up one screen line"),
    option("<down>", "Display line down", "Move down one screen line"),
    option("<up>", "Display line up", "Move up one screen line"),
    option("e", "Previous word end", "Move to the end of the previous word"),
    option("E", "Previous WORD end", "Move to the end of the previous WORD"),
    option("$", "End of display line", "Move to the end of the screen line"),
    option(
      "^",
      "Start of display line",
      "Move to the first non-blank character on the screen line",
    ),
    option(
      "0",
      "Start of display line",
      "Move to the start of the screen line",
    ),
    option("~", "Toggle case", "Start a case-toggle operator"),
    option("u", "Lowercase", "Start a lowercase operator"),
    option("U", "Uppercase", "Start an uppercase operator"),
    option("c", "Toggle comment", "Start a comment-toggle operator"),
    option("n", "Next match", "Select the next search match"),
    option("N", "Previous match", "Select the previous search match"),
    option("q", "Format text", "Start a text-formatting operator"),
    option(
      "w",
      "Format text keeping cursor",
      "Start a text-formatting operator that keeps the cursor",
    ),
    option("?", "ROT13", "Start a ROT13 operator"),
    option("v", "Reselect selection", "Restore the last visual selection"),
    option("J", "Join lines keeping spaces", "Join lines without trimming"),
    option("*", "Search word forward", "Search for the word under the cursor"),
    option(
      "#",
      "Search word backward",
      "Search backward for the word under the cursor",
    ),
  ];
  if (mode === "normal") {
    options.push(
      option("i", "Insert at last edit", "Enter insert mode at the last edit"),
      option(
        "I",
        "Insert at line start",
        "Enter insert mode before the first non-blank character",
      ),
    );
  }
  return options;
}

const Z_OPTIONS: readonly PendingKeyOption[] = [
  option("z", "Center cursor", "Scroll so the cursor line is centered"),
  option(
    ".",
    "Center on first non-blank",
    "Center the cursor line on its first non-blank character",
  ),
  option("t", "Cursor to top", "Scroll so the cursor line is at the top"),
  option(
    "<cr>",
    "Cursor to top on first non-blank",
    "Put the cursor line at the top and jump to its first non-blank",
  ),
  option("b", "Cursor to bottom", "Scroll so the cursor line is at the bottom"),
  option(
    "-",
    "Cursor to bottom on first non-blank",
    "Put the cursor line at the bottom and jump to its first non-blank",
  ),
];

function bracketOptions(forward: boolean): PendingKeyOption[] {
  const direction = forward ? "forward" : "backward";
  return [
    option(
      "`",
      `Jump to mark ${direction}`,
      `Jump to the next mark ${direction}`,
    ),
    option(
      "'",
      `Jump to mark line ${direction}`,
      `Jump to the line of the next mark ${direction}`,
    ),
    option(
      "p",
      forward ? "Paste after with indent" : "Paste before with indent",
      "Paste matching the indentation of the current line",
    ),
    option(
      "<char>",
      `Move to symbol ${direction}`,
      `Jump to the next enclosing or nearby symbol ${direction}`,
    ),
  ];
}

const CHAR_PREFIX_OPTIONS: Record<string, PendingKeyOption[]> = {
  f: [
    option(
      "<char>",
      "Find character forward",
      "Move to the next matching character on this line",
    ),
  ],
  F: [
    option(
      "<char>",
      "Find character backward",
      "Move to the previous matching character on this line",
    ),
  ],
  t: [
    option(
      "<char>",
      "Till character forward",
      "Move just before the next matching character on this line",
    ),
  ],
  T: [
    option(
      "<char>",
      "Till character backward",
      "Move just after the previous matching character on this line",
    ),
  ],
  r: [
    option(
      "<char>",
      "Replace character",
      "Replace the character under the cursor",
    ),
  ],
  m: [option("<register>", "Set mark", "Remember the current position")],
  "'": [
    option(
      "<register>",
      "Jump to mark line",
      "Jump to the line of a saved mark",
    ),
  ],
  "`": [
    option(
      "<register>",
      "Jump to mark",
      "Jump to the exact position of a saved mark",
    ),
  ],
  '"': [
    option(
      "<register>",
      "Use register",
      "Choose a register for the next command",
    ),
  ],
  "@": [option("<register>", "Replay macro", "Run a recorded macro register")],
  q: [option("<register>", "Record macro", "Record keys into a register")],
};

const TEXT_OBJECTS: readonly {
  key: string;
  label: string;
  description: string;
}[] = [
  { key: "w", label: "word", description: "a word" },
  { key: "W", label: "WORD", description: "a WORD" },
  { key: "s", label: "sentence", description: "a sentence" },
  { key: "p", label: "paragraph", description: "a paragraph" },
  { key: "t", label: "tag", description: "a markup tag" },
  { key: '"', label: "double quotes", description: "double-quoted text" },
  { key: "'", label: "single quotes", description: "single-quoted text" },
  { key: "`", label: "backticks", description: "backtick-quoted text" },
  { key: "(", label: "parentheses", description: "parenthesized text" },
  { key: ")", label: "parentheses", description: "parenthesized text" },
  { key: "b", label: "parentheses", description: "parenthesized text" },
  { key: "{", label: "braces", description: "curly-braced text" },
  { key: "}", label: "braces", description: "curly-braced text" },
  { key: "B", label: "braces", description: "curly-braced text" },
  { key: "[", label: "brackets", description: "square-bracketed text" },
  { key: "]", label: "brackets", description: "square-bracketed text" },
  { key: "<", label: "angle brackets", description: "angle-bracketed text" },
  { key: ">", label: "angle brackets", description: "angle-bracketed text" },
];

interface OperatorSpec {
  key: string;
  name: string;
}

const OPERATORS: readonly OperatorSpec[] = [
  { key: "d", name: "Delete" },
  { key: "c", name: "Change" },
  { key: "y", name: "Yank" },
  { key: "=", name: "Auto-indent" },
  { key: ">", name: "Indent" },
  { key: "<", name: "Outdent" },
  { key: "g~", name: "Toggle case" },
  { key: "gu", name: "Lowercase" },
  { key: "gU", name: "Uppercase" },
  { key: "gc", name: "Toggle comment" },
  { key: "gq", name: "Format" },
  { key: "gw", name: "Format" },
  { key: "g?", name: "ROT13" },
];

const OPERATOR_MOTIONS: readonly {
  key: string;
  target: string;
  description: string;
}[] = [
  { key: "h", target: "previous character", description: "move left" },
  { key: "j", target: "next line", description: "move down" },
  { key: "k", target: "previous line", description: "move up" },
  { key: "l", target: "next character", description: "move right" },
  { key: "w", target: "next word", description: "move to the next word" },
  { key: "W", target: "next WORD", description: "move to the next WORD" },
  {
    key: "b",
    target: "previous word",
    description: "move to the previous word",
  },
  {
    key: "B",
    target: "previous WORD",
    description: "move to the previous WORD",
  },
  { key: "e", target: "end of word", description: "move to the word end" },
  { key: "E", target: "end of WORD", description: "move to the WORD end" },
  {
    key: "0",
    target: "line start",
    description: "move to the start of the line",
  },
  {
    key: "^",
    target: "first non-blank",
    description: "move to the first non-blank character",
  },
  {
    key: "$",
    target: "line end",
    description: "move to the end of the line",
  },
  {
    key: "G",
    target: "end of file",
    description: "move to the end of the document",
  },
  { key: "H", target: "top line", description: "move to the top visible line" },
  {
    key: "M",
    target: "middle line",
    description: "move to the middle visible line",
  },
  {
    key: "L",
    target: "bottom line",
    description: "move to the bottom visible line",
  },
  {
    key: "{",
    target: "paragraph back",
    description: "move back one paragraph",
  },
  {
    key: "}",
    target: "paragraph forward",
    description: "move forward one paragraph",
  },
  { key: "(", target: "sentence back", description: "move back one sentence" },
  {
    key: ")",
    target: "sentence forward",
    description: "move forward one sentence",
  },
  {
    key: "%",
    target: "matching symbol",
    description: "jump to the matching bracket",
  },
  { key: ";", target: "next find", description: "repeat the last find" },
  {
    key: ",",
    target: "previous find",
    description: "repeat the last find backward",
  },
  {
    key: "f",
    target: "find character",
    description: "find a character forward",
  },
  {
    key: "F",
    target: "find character backward",
    description: "find a character backward",
  },
  { key: "t", target: "till character", description: "move till a character" },
  {
    key: "T",
    target: "till character backward",
    description: "move till a character backward",
  },
  {
    key: "i",
    target: "inside text object",
    description: "wait for an inner text object",
  },
  {
    key: "a",
    target: "around text object",
    description: "wait for an outer text object",
  },
  {
    key: "'",
    target: "mark line",
    description: "jump to the line of a mark",
  },
  {
    key: "`",
    target: "mark",
    description: "jump to the position of a mark",
  },
  { key: "g", target: "g motion", description: "wait for a g-prefixed motion" },
  { key: "[", target: "bracket motion", description: "move to a symbol back" },
  {
    key: "]",
    target: "bracket motion",
    description: "move to a symbol forward",
  },
];

function operatorOptions(operator: OperatorSpec): PendingKeyOption[] {
  return [
    option(
      operator.key,
      `${operator.name} line`,
      `Repeat ${operator.key} to act on the current line`,
    ),
    ...OPERATOR_MOTIONS.map((motion) =>
      option(
        motion.key,
        `${operator.name} ${motion.target}`,
        `${operator.name}: ${motion.description}`,
      ),
    ),
  ];
}

function textObjectOptions(
  inner: boolean,
  operator?: OperatorSpec,
): PendingKeyOption[] {
  return TEXT_OBJECTS.map((object) => {
    const command = operator
      ? `${operator.name} ${inner ? "inside" : "around"} ${object.label}`
      : `Select ${inner ? "inside" : "around"} ${object.label}`;
    const description = `${inner ? "Inner" : "Around"} text object: ${object.description}`;
    return option(object.key, command, description);
  });
}

function basePrefixOptions(
  prefix: string,
  mode: VimPendingMode,
  operator?: OperatorSpec,
): PendingKeyOption[] {
  if (operator && (prefix === "i" || prefix === "a")) {
    return textObjectOptions(prefix === "i", operator);
  }
  if (prefix === "g") return gOptions(mode);
  if (prefix === "z") return [...Z_OPTIONS];
  if (prefix === "[") return bracketOptions(false);
  if (prefix === "]") return bracketOptions(true);
  const charOptions = CHAR_PREFIX_OPTIONS[prefix];
  if (charOptions) return charOptions;
  if (!operator && mode === "visual" && (prefix === "i" || prefix === "a")) {
    return textObjectOptions(prefix === "i");
  }
  return [];
}

function operatorForState(
  inputState: vimState["inputState"],
): OperatorSpec | null {
  const name = inputState.operator;
  if (!name) return null;
  const shortcut = inputState.operatorShortcut;
  if (shortcut) {
    const known = OPERATORS.find((operator) => operator.key === shortcut);
    if (known) return known;
    return { key: shortcut, name: shortcut };
  }
  switch (name) {
    case "delete":
      return { key: "d", name: "Delete" };
    case "change":
      return { key: "c", name: "Change" };
    case "yank":
      return { key: "y", name: "Yank" };
    case "indentAuto":
      return { key: "=", name: "Auto-indent" };
    case "indent":
      return inputState.operatorArgs?.indentRight === false
        ? { key: "<", name: "Outdent" }
        : { key: ">", name: "Indent" };
    case "changeCase":
      return { key: "g~", name: "Toggle case" };
    case "toggleComment":
      return { key: "gc", name: "Toggle comment" };
    case "hardWrap":
      return { key: "gq", name: "Format" };
    case "rot13":
      return { key: "g?", name: "ROT13" };
    default:
      return null;
  }
}

/** Available next keys for a Vim pending prefix, filtered by editor mode. */
export function vimPendingOptions(
  prefix: string,
  mode: VimPendingMode,
): PendingKeyOption[] {
  const cleaned = prefix.replace(/\d+/g, "");
  if (cleaned.length === 0) return [];

  const sortedOperators = [...OPERATORS].sort(
    (a, b) => b.key.length - a.key.length,
  );
  for (const operator of sortedOperators) {
    if (!cleaned.startsWith(operator.key)) continue;
    const rest = cleaned.slice(operator.key.length);
    if (rest.length === 0) return operatorOptions(operator);
    const options = basePrefixOptions(rest, mode, operator);
    if (options.length > 0) return options;
  }
  return basePrefixOptions(cleaned, mode);
}

/** Read Vim's current pending input state from a live editor view. */
export function readVimPendingState(
  view: EditorView,
): EditorPendingKeys | null {
  const cm = getCM(view) as { state?: { vim?: vimState } } | null;
  const vim = cm?.state?.vim;
  if (!vim || vim.insertMode) return null;
  if (vim.mode === "insert" || vim.mode === "replace") return null;

  const inputState = vim.inputState;
  if (!inputState) return null;
  const operator = operatorForState(inputState);
  const buffer = Array.isArray(inputState.keyBuffer)
    ? inputState.keyBuffer.join("")
    : "";
  const prefix = `${operator?.key ?? ""}${buffer}`.replace(/\d+/g, "");
  if (prefix.length === 0) return null;

  const mode: VimPendingMode = vim.visualMode ? "visual" : "normal";
  const options = vimPendingOptions(prefix, mode);
  if (options.length === 0) return null;
  return { prefix, mode, options };
}
