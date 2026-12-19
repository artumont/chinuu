import type { MenuSection } from "../../menu/types.ts";
import type { EditorFeature } from "../types.ts";
import {
  applyLinePrefix,
  insertHorizontalRule,
  insertLink,
  insertTable,
  toggleComment,
  toggleFence,
  toggleWrap,
} from "./commands.ts";

/**
 * Text formatting, exposed through the right-click menu.
 *
 * Three top-level rows with icons, and the actions behind a chevron the menu
 * stays that shape however many actions get registered, which is why the actions
 * live in flyouts rather than in one long list.
 *
 * The commands are exported as well, so a keymap or a toolbar can reuse them
 * without going through the menu.
 */

/** Path data for a 16x16 stroke icon; see `iconNode` in `menu/icons.ts`. */
const ICON_FORMAT = ["M9.5 2.5l4 4L6 14H2v-4z", "M2 14h12"];
const ICON_PARAGRAPH = [
  "M7 2.5h6",
  "M10 2.5v11",
  "M7 2.5a3.25 3.25 0 0 0 0 6.5h3",
];
const ICON_INSERT = ["M2 4h7", "M2 8h7", "M2 12h4", "M12 9.5v5", "M9.5 12h5"];

const ICON_BOLD = [
  "M5 3h4a2.25 2.25 0 0 1 0 4.5H5z",
  "M5 7.5h4.5a2.5 2.5 0 0 1 0 5H5z",
];
const ICON_ITALIC = ["M7 3h4", "M5 13h4", "M9.5 3 6.5 13"];
const ICON_STRIKETHROUGH = [
  "M3 8h10",
  "M10.5 5.5c-.5-1.3-4.5-1.8-5 0-.4 1.6 4.8 1.7 5 3.3.2 1.6-4.2 2-5.2.7",
];
const ICON_INLINE_CODE = ["M5.5 4.5 2.5 8l3 3.5", "M10.5 4.5 13.5 8l-3 3.5"];
const ICON_LINK = [
  "M6.5 9.5l3-3",
  "M8.5 5.5l1.4-1.4a2.5 2.5 0 0 1 3.5 3.5L12 9",
  "M7.5 10.5 6 12a2.5 2.5 0 0 1-3.5-3.5L4 7",
];
const ICON_COMMENT = ["M3 3.5h10v7H7l-3 2.5v-2.5H3z"];

const ICON_HEADING_BASE = ["M3 3v10", "M8 3v10", "M3 8h5"];
const ICON_H1 = [...ICON_HEADING_BASE, "M11.5 5.5 13 4v9"];
const ICON_H2 = [
  ...ICON_HEADING_BASE,
  "M10.5 6a1.5 1.5 0 0 1 3 0c0 1-1.5 1.8-1.5 2.6L10.5 10h3",
];
const ICON_H3 = [
  ...ICON_HEADING_BASE,
  "M10.5 5a1.6 1.6 0 0 1 2.8.9c0 .9-.8 1.3-1.4 1.4.7.1 1.7.6 1.7 1.8a1.7 1.7 0 0 1-3.1.8",
];
const ICON_BULLET = [
  "M3 4h1",
  "M6 4h7",
  "M3 8h1",
  "M6 8h7",
  "M3 12h1",
  "M6 12h7",
];
const ICON_ORDERED = [
  "M3 3.5 4 3v3",
  "M2.8 9c.3-.8 1.7-.7 1.7.2 0 .8-1.7 1.4-1.7 2.3h1.8",
  "M6.5 4.5h7",
  "M6.5 8.5h7",
  "M6.5 12.5h7",
];
const ICON_TASK = [
  "M2.5 3.5h4v4h-4z",
  "M3.5 5.5l1 1 1.5-1.5",
  "M8.5 5h4.5",
  "M2.5 11h10",
];
const ICON_QUOTE = ["M6 5H3v3h3c0 2-1 3-2 3.5", "M13 5h-3v3h3c0 2-1 3-2 3.5"];

const ICON_TABLE = [
  "M2.5 3.5h11v9h-11z",
  "M2.5 6.5h11",
  "M2.5 9.5h11",
  "M6.5 3.5v9",
  "M10.5 3.5v9",
];
const ICON_RULE = ["M2.5 8h11"];
const ICON_CODE_BLOCK = [
  "M5.5 4.5 2.5 8l3 3.5",
  "M10.5 4.5 13.5 8l-3 3.5",
  "M8.5 3.5l-1 9",
];
const format: MenuSection = {
  id: "format",
  label: "Format",
  icon: ICON_FORMAT,
  items: [
    {
      id: "bold",
      label: "Bold",
      icon: ICON_BOLD,
      hint: "**",
      run: ({ view }) => toggleWrap(view, "**"),
    },
    {
      id: "italic",
      label: "Italic",
      icon: ICON_ITALIC,
      hint: "_",
      run: ({ view }) => toggleWrap(view, "_"),
    },
    {
      id: "strikethrough",
      label: "Strikethrough",
      icon: ICON_STRIKETHROUGH,
      hint: "~~",
      run: ({ view }) => toggleWrap(view, "~~"),
    },
    {
      id: "inline-code",
      label: "Inline code",
      icon: ICON_INLINE_CODE,
      hint: "`",
      run: ({ view }) => toggleWrap(view, "`"),
    },
    {
      id: "link",
      label: "Link",
      icon: ICON_LINK,
      hint: "[]()",
      run: ({ view }) => insertLink(view),
    },
    {
      id: "comment",
      label: "Comment",
      icon: ICON_COMMENT,
      hint: "<!-- -->",
      run: ({ view }) => toggleComment(view),
    },
  ],
};

const paragraph: MenuSection = {
  id: "paragraph",
  label: "Paragraph",
  icon: ICON_PARAGRAPH,
  items: [
    {
      id: "h1",
      label: "Heading 1",
      icon: ICON_H1,
      hint: "#",
      run: ({ view }) => applyLinePrefix(view, "# "),
    },
    {
      id: "h2",
      label: "Heading 2",
      icon: ICON_H2,
      hint: "##",
      run: ({ view }) => applyLinePrefix(view, "## "),
    },
    {
      id: "h3",
      label: "Heading 3",
      icon: ICON_H3,
      hint: "###",
      run: ({ view }) => applyLinePrefix(view, "### "),
    },
    {
      id: "bullet",
      label: "Bullet list",
      icon: ICON_BULLET,
      hint: "-",
      run: ({ view }) => applyLinePrefix(view, "- "),
    },
    {
      id: "ordered",
      label: "Numbered list",
      icon: ICON_ORDERED,
      hint: "1.",
      run: ({ view }) => applyLinePrefix(view, "1. "),
    },
    {
      id: "task",
      label: "Task",
      icon: ICON_TASK,
      hint: "- [ ]",
      run: ({ view }) => applyLinePrefix(view, "- [ ] "),
    },
    {
      id: "quote",
      label: "Quote",
      icon: ICON_QUOTE,
      hint: ">",
      run: ({ view }) => applyLinePrefix(view, "> "),
    },
  ],
};

const insert: MenuSection = {
  id: "insert",
  label: "Insert",
  icon: ICON_INSERT,
  items: [
    {
      id: "table",
      label: "Table",
      icon: ICON_TABLE,
      hint: "2 x 2",
      run: ({ view }) => insertTable(view),
    },
    {
      id: "rule",
      label: "Horizontal rule",
      icon: ICON_RULE,
      hint: "---",
      run: ({ view }) => insertHorizontalRule(view),
    },
    {
      id: "code-block",
      label: "Code block",
      icon: ICON_CODE_BLOCK,
      hint: "```",
      run: ({ view }) => toggleFence(view),
    },
  ],
};

export const formatFeature: EditorFeature = {
  id: "format",
  menu: [format, paragraph, insert],
};
