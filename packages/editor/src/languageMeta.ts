import javascriptSvg from "simple-icons/icons/javascript.svg?raw";
import typescriptSvg from "simple-icons/icons/typescript.svg?raw";
import pythonSvg from "simple-icons/icons/python.svg?raw";
import jsonSvg from "simple-icons/icons/json.svg?raw";
import markdownSvg from "simple-icons/icons/markdown.svg?raw";
import html5Svg from "simple-icons/icons/html5.svg?raw";
import cssSvg from "simple-icons/icons/css.svg?raw";
import cSvg from "simple-icons/icons/c.svg?raw";
import cplusplusSvg from "simple-icons/icons/cplusplus.svg?raw";
import rustSvg from "simple-icons/icons/rust.svg?raw";
import mermaidSvg from "simple-icons/icons/mermaid.svg?raw";
import chartdotjsSvg from "simple-icons/icons/chartdotjs.svg?raw";
import gnubashSvg from "simple-icons/icons/gnubash.svg?raw";
import yamlSvg from "simple-icons/icons/yaml.svg?raw";
import latexSvg from "simple-icons/icons/latex.svg?raw";
import goSvg from "simple-icons/icons/go.svg?raw";
import rubySvg from "simple-icons/icons/ruby.svg?raw";
import phpSvg from "simple-icons/icons/php.svg?raw";
import svelteSvg from "simple-icons/icons/svelte.svg?raw";

const fallbackSvg =
  '<svg role="img" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M8.5 6 2 12l6.5 6M15.5 6 22 12l-6.5 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const languages: Record<string, { label: string; svg: string }> = {
  javascript: { label: "JavaScript", svg: javascriptSvg },
  js: { label: "JavaScript", svg: javascriptSvg },
  jsx: { label: "JSX", svg: javascriptSvg },
  mjs: { label: "JavaScript", svg: javascriptSvg },
  cjs: { label: "JavaScript", svg: javascriptSvg },
  typescript: { label: "TypeScript", svg: typescriptSvg },
  ts: { label: "TypeScript", svg: typescriptSvg },
  tsx: { label: "TSX", svg: typescriptSvg },
  python: { label: "Python", svg: pythonSvg },
  py: { label: "Python", svg: pythonSvg },
  json: { label: "JSON", svg: jsonSvg },
  jsonc: { label: "JSON", svg: jsonSvg },
  markdown: { label: "Markdown", svg: markdownSvg },
  md: { label: "Markdown", svg: markdownSvg },
  html: { label: "HTML", svg: html5Svg },
  html5: { label: "HTML", svg: html5Svg },
  css: { label: "CSS", svg: cssSvg },
  c: { label: "C", svg: cSvg },
  cpp: { label: "C++", svg: cplusplusSvg },
  cxx: { label: "C++", svg: cplusplusSvg },
  cplusplus: { label: "C++", svg: cplusplusSvg },
  hpp: { label: "C++", svg: cplusplusSvg },
  rust: { label: "Rust", svg: rustSvg },
  rs: { label: "Rust", svg: rustSvg },
  mermaid: { label: "Mermaid", svg: mermaidSvg },
  chart: { label: "Chart.js", svg: chartdotjsSvg },
  bash: { label: "Bash", svg: gnubashSvg },
  sh: { label: "Bash", svg: gnubashSvg },
  shell: { label: "Bash", svg: gnubashSvg },
  zsh: { label: "Bash", svg: gnubashSvg },
  yaml: { label: "YAML", svg: yamlSvg },
  yml: { label: "YAML", svg: yamlSvg },
  latex: { label: "LaTeX", svg: latexSvg },
  tex: { label: "LaTeX", svg: latexSvg },
  go: { label: "Go", svg: goSvg },
  ruby: { label: "Ruby", svg: rubySvg },
  rb: { label: "Ruby", svg: rubySvg },
  php: { label: "PHP", svg: phpSvg },
  svelte: { label: "Svelte", svg: svelteSvg },
};

export function languageMeta(language: string): { label: string; svg: string } {
  const normalized = language.trim().split(/\s+/)[0]?.toLowerCase() || "";
  if (!normalized) return { label: "Plain text", svg: fallbackSvg };
  const found = languages[normalized];
  if (found) return found;
  return {
    label: normalized.charAt(0).toUpperCase() + normalized.slice(1),
    svg: fallbackSvg,
  };
}

export function createLanguageIcon(svg: string): Element {
  const parsed = new DOMParser().parseFromString(svg, "image/svg+xml");
  const icon = document.importNode(parsed.documentElement, true);
  icon.setAttribute("width", "14");
  icon.setAttribute("height", "14");
  icon.setAttribute("fill", "currentColor");
  return icon;
}
