// Devicon icons (MIT License) — https://github.com/devicons/devicon
// Vendored local SVGs from devicon master (`icons/<name>/<name>-original.svg`); no runtime fetches.
// devicon has no plain-text or generic-file icon, so both use the closest neutral document icon
// (`readthedocs-original.svg`, saved as text.svg / generic.svg). shell uses bash-original.svg.
// Every SVG has been reduced to a mono `fill="currentColor"` glyph; CSS paints the category colour.
import type { IconColorName } from "../lib/iconColors";
import markdownSvg from "./files/markdown.svg?raw";
import textSvg from "./files/text.svg?raw";
import javascriptSvg from "./files/javascript.svg?raw";
import typescriptSvg from "./files/typescript.svg?raw";
import rustSvg from "./files/rust.svg?raw";
import jsonSvg from "./files/json.svg?raw";
import htmlSvg from "./files/html.svg?raw";
import cssSvg from "./files/css.svg?raw";
import pythonSvg from "./files/python.svg?raw";
import shellSvg from "./files/shell.svg?raw";
import yamlSvg from "./files/yaml.svg?raw";
import tomlSvg from "./files/toml.svg?raw";
import cSvg from "./files/c.svg?raw";
import cppSvg from "./files/cpp.svg?raw";
import goSvg from "./files/go.svg?raw";
import javaSvg from "./files/java.svg?raw";
import genericSvg from "./files/generic.svg?raw";

export interface FileIconAsset {
  readonly svg: string;
  readonly color: IconColorName;
}

const ICONS = {
  markdown: { svg: markdownSvg, color: "default" },
  text: { svg: textSvg, color: "default" },
  javascript: { svg: javascriptSvg, color: "blue" },
  typescript: { svg: typescriptSvg, color: "blue" },
  rust: { svg: rustSvg, color: "orange" },
  json: { svg: jsonSvg, color: "yellow" },
  html: { svg: htmlSvg, color: "orange" },
  css: { svg: cssSvg, color: "orange" },
  python: { svg: pythonSvg, color: "green" },
  shell: { svg: shellSvg, color: "green" },
  yaml: { svg: yamlSvg, color: "yellow" },
  toml: { svg: tomlSvg, color: "yellow" },
  c: { svg: cSvg, color: "blue" },
  cpp: { svg: cppSvg, color: "blue" },
  go: { svg: goSvg, color: "cyan" },
  java: { svg: javaSvg, color: "red" },
  image: { svg: genericSvg, color: "purple" },
  generic: { svg: genericSvg, color: "grey" },
} as const satisfies Record<string, FileIconAsset>;

type FileIconId = keyof typeof ICONS;

const ICON_BY_EXTENSION: Record<string, FileIconId> = {
  md: "markdown",
  markdown: "markdown",
  txt: "text",
  text: "text",
  js: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  jsx: "javascript",
  ts: "typescript",
  mts: "typescript",
  cts: "typescript",
  tsx: "typescript",
  rs: "rust",
  json: "json",
  jsonc: "json",
  html: "html",
  htm: "html",
  css: "css",
  scss: "css",
  sass: "css",
  less: "css",
  py: "python",
  pyw: "python",
  sh: "shell",
  bash: "shell",
  zsh: "shell",
  fish: "shell",
  yml: "yaml",
  yaml: "yaml",
  toml: "toml",
  c: "c",
  h: "c",
  cpp: "cpp",
  cc: "cpp",
  cxx: "cpp",
  hpp: "cpp",
  hh: "cpp",
  hxx: "cpp",
  go: "go",
  java: "java",
  png: "image",
  jpg: "image",
  jpeg: "image",
  jfif: "image",
  gif: "image",
  webp: "image",
  bmp: "image",
  ico: "image",
  svg: "image",
  avif: "image",
  tif: "image",
  tiff: "image",
};

function fileExtension(filePath: string): string {
  const baseName = filePath.slice(
    Math.max(filePath.lastIndexOf("/"), filePath.lastIndexOf("\\")) + 1,
  );
  const dot = baseName.lastIndexOf(".");
  if (dot <= 0) return "";
  return baseName.slice(dot + 1).toLowerCase();
}

export function fileIconFor(filePath: string): FileIconAsset {
  const iconId = ICON_BY_EXTENSION[fileExtension(filePath)] ?? "generic";
  return ICONS[iconId];
}
