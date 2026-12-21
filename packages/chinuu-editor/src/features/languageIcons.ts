// Devicon icons (MIT License), copied from the desktop file icons.
import cSvg from "./codeBlockIcons/c.svg?raw";
import cppSvg from "./codeBlockIcons/cpp.svg?raw";
import cssSvg from "./codeBlockIcons/css.svg?raw";
import genericSvg from "./codeBlockIcons/generic.svg?raw";
import goSvg from "./codeBlockIcons/go.svg?raw";
import htmlSvg from "./codeBlockIcons/html.svg?raw";
import javaSvg from "./codeBlockIcons/java.svg?raw";
import javascriptSvg from "./codeBlockIcons/javascript.svg?raw";
import jsonSvg from "./codeBlockIcons/json.svg?raw";
import markdownSvg from "./codeBlockIcons/markdown.svg?raw";
import pythonSvg from "./codeBlockIcons/python.svg?raw";
import rustSvg from "./codeBlockIcons/rust.svg?raw";
import shellSvg from "./codeBlockIcons/shell.svg?raw";
import textSvg from "./codeBlockIcons/text.svg?raw";
import tomlSvg from "./codeBlockIcons/toml.svg?raw";
import typescriptSvg from "./codeBlockIcons/typescript.svg?raw";
import yamlSvg from "./codeBlockIcons/yaml.svg?raw";

const ICONS = {
  c: cSvg,
  cpp: cppSvg,
  css: cssSvg,
  generic: genericSvg,
  go: goSvg,
  html: htmlSvg,
  java: javaSvg,
  javascript: javascriptSvg,
  json: jsonSvg,
  markdown: markdownSvg,
  python: pythonSvg,
  rust: rustSvg,
  shell: shellSvg,
  text: textSvg,
  toml: tomlSvg,
  typescript: typescriptSvg,
  yaml: yamlSvg,
} as const;

type IconId = keyof typeof ICONS;

const ICON_BY_LANGUAGE: Record<string, IconId> = {
  "": "text",
  plaintext: "text",
  text: "text",
  txt: "text",
  md: "markdown",
  markdown: "markdown",
  js: "javascript",
  javascript: "javascript",
  jsx: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  ts: "typescript",
  typescript: "typescript",
  tsx: "typescript",
  mts: "typescript",
  cts: "typescript",
  rs: "rust",
  rust: "rust",
  json: "json",
  jsonc: "json",
  html: "html",
  htm: "html",
  xml: "html",
  css: "css",
  scss: "css",
  sass: "css",
  less: "css",
  py: "python",
  python: "python",
  sh: "shell",
  bash: "shell",
  zsh: "shell",
  fish: "shell",
  shell: "shell",
  yml: "yaml",
  yaml: "yaml",
  toml: "toml",
  c: "c",
  h: "c",
  cpp: "cpp",
  "c++": "cpp",
  cc: "cpp",
  cxx: "cpp",
  hpp: "cpp",
  go: "go",
  golang: "go",
  java: "java",
};

export function languageIconFor(language: string): string {
  const key = language.trim().toLowerCase();
  return ICONS[ICON_BY_LANGUAGE[key] ?? "generic"];
}
