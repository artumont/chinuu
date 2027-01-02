import hljs from "highlight.js/lib/common";

if (!hljs.getLanguage("mermaid")) {
  hljs.registerLanguage("mermaid", () => ({
    name: "mermaid",
    aliases: ["mmd"],
    contains: [
      { scope: "comment", begin: /%%/, end: /$/ },
      { scope: "string", begin: /"/, end: /"/ },
      {
        scope: "keyword",
        begin: /\b(graph|flowchart|sequenceDiagram|classDiagram|stateDiagram|stateDiagram-v2|erDiagram|gantt|pie|journey|gitGraph|mindmap|timeline|quadrantChart|requirementDiagram|subgraph|end|direction|classDef|class|style|linkStyle|click|participant|actor|note|loop|alt|else|opt|par|and|activate|deactivate|rect|critical|break)\b/,
      },
      { scope: "symbol", begin: /(<?-{1,2}>?|={1,2}>|-\.->|\.->|-->>|->>|--x|--o|<-->|o--o|x--x)/ },
      { scope: "title", begin: /\[[^\]]*\]|\{[^}]*\}|\([^)]*\)/ },
      { scope: "number", begin: /\b\d+(\.\d+)?\b/ },
    ],
  }));
}

const aliases: Record<string, string> = {
  js: "javascript",
  jsx: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  ts: "typescript",
  tsx: "typescript",
  py: "python",
  sh: "bash",
  shell: "bash",
  zsh: "bash",
  yml: "yaml",
  md: "markdown",
  html: "xml",
  vue: "xml",
  rb: "ruby",
  rs: "rust",
  cs: "csharp",
  cpp: "cpp",
  cxx: "cpp",
  h: "c",
  hpp: "cpp",
  jsonc: "json",
  toml: "ini",
  dockerfile: "dockerfile",
  chart: "json",
};

export function escapeHtml(input: string): string {
  return input.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function highlightCode(code: string, language: string): string {
  const normalized = language.trim().split(/\s+/)[0]?.toLowerCase() || "";
  const resolved = aliases[normalized] || normalized;
  if (resolved && hljs.getLanguage(resolved)) {
    try {
      return hljs.highlight(code, { language: resolved, ignoreIllegals: true }).value;
    } catch {
      return escapeHtml(code);
    }
  }
  return escapeHtml(code);
}
