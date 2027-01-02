<script lang="ts">
  import { onMount, untrack } from "svelte";
  import { Compartment, EditorState, Prec } from "@codemirror/state";
  import { EditorView, keymap } from "@codemirror/view";
  import { basicSetup } from "codemirror";
  import { HighlightStyle, StreamLanguage, syntaxHighlighting } from "@codemirror/language";
  import { indentWithTab } from "@codemirror/commands";
  import { tags } from "@lezer/highlight";
  import { javascript } from "@codemirror/lang-javascript";
  import { python } from "@codemirror/lang-python";
  import { json } from "@codemirror/lang-json";
  import { markdown } from "@codemirror/lang-markdown";
  import { html } from "@codemirror/lang-html";
  import { css } from "@codemirror/lang-css";
  import { sql } from "@codemirror/lang-sql";
  import { cpp } from "@codemirror/lang-cpp";
  import { rust } from "@codemirror/lang-rust";
  import mermaid from "mermaid";
  import Chart from "chart.js/auto";
  import { buildChartConfig, configureMermaid, readTheme } from "../nodeviews";

  let {
    title = "Edit code",
    initialValue = "",
    initialLanguage = "",
    showLanguage = true,
    onsave,
    onclose,
  }: {
    title?: string;
    initialValue?: string;
    initialLanguage?: string;
    showLanguage?: boolean;
    onsave: (value: string, language: string) => void;
    onclose: () => void;
  } = $props();

  let value = $state(untrack(() => initialValue));
  let language = $state(untrack(() => initialLanguage.trim().split(/\s+/)[0] || ""));
  let editorEl = $state<HTMLDivElement | undefined>(undefined);
  let previewEl = $state<HTMLDivElement | undefined>(undefined);
  let modalEl = $state<HTMLDivElement | undefined>(undefined);
  let view: EditorView | undefined;
  let chart: { destroy(): void } | null = null;
  let renderTimer: ReturnType<typeof setTimeout> | undefined;
  let renderSeq = 0;
  const languageCompartment = new Compartment();

  const mermaidLanguage = StreamLanguage.define({
    token(stream) {
      if (stream.match(/^%%.*/)) return "comment";
      if (stream.match(/^"[^"]*"/)) return "string";
      if (
        stream.match(
          /^(graph|flowchart|sequenceDiagram|classDiagram|stateDiagram|stateDiagram-v2|erDiagram|gantt|pie|journey|gitGraph|mindmap|timeline|quadrantChart|requirementDiagram|subgraph|end|direction|classDef|class|style|linkStyle|click|participant|actor|note|loop|alt|else|opt|par|and|activate|deactivate|rect|critical|break)\b/,
        )
      ) {
        return "keyword";
      }
      if (stream.match(/^(<?-{1,2}>?|={1,2}>|-\\.->|\\.->|-->>|->>|--x|--o|<-->|o--o|x--x)/)) return "operator";
      if (stream.match(/^\d+(\.\d+)?/)) return "number";
      stream.next();
      return null;
    },
  });

  const aliases: Record<string, string> = {
    js: "javascript",
    jsx: "javascript",
    mjs: "javascript",
    cjs: "javascript",
    ts: "typescript",
    tsx: "typescript",
    py: "python",
    yml: "yaml",
    md: "markdown",
    html: "html",
    vue: "html",
    rb: "ruby",
    rs: "rust",
    cpp: "cpp",
    cxx: "cpp",
    h: "c",
    hpp: "cpp",
    chart: "json",
  };

  function languageExtension(lang: string) {
    const normalized = lang.trim().split(/\s+/)[0]?.toLowerCase() || "";
    const resolved = aliases[normalized] || normalized;
    switch (resolved) {
      case "javascript":
        return javascript({ jsx: normalized === "jsx" });
      case "typescript":
        return javascript({ typescript: true, jsx: normalized === "tsx" });
      case "python":
        return python();
      case "json":
        return json();
      case "markdown":
        return markdown();
      case "html":
        return html();
      case "css":
        return css();
      case "sql":
        return sql();
      case "cpp":
      case "c":
        return cpp();
      case "rust":
        return rust();
      case "mermaid":
        return mermaidLanguage;
      default:
        return [];
    }
  }

  const codeTheme = EditorView.theme(
    {
      "&": {
        height: "100%",
        backgroundColor: "var(--chinuu-code-block-bg)",
        color: "var(--chinuu-code-text)",
        fontSize: "0.85rem",
      },
      ".cm-scroller": {
        fontFamily: '"JetBrains Mono", ui-monospace, monospace',
        lineHeight: "1.6",
      },
      ".cm-content": {
        padding: "12px 0",
        caretColor: "var(--chinuu-caret)",
      },
      ".cm-gutters": {
        backgroundColor: "var(--chinuu-code-block-bg)",
        color: "var(--chinuu-text-muted)",
        borderRight: "1px solid var(--chinuu-border-subtle)",
      },
      ".cm-activeLine": { backgroundColor: "transparent" },
      ".cm-activeLineGutter": {
        backgroundColor: "transparent",
        color: "var(--chinuu-text)",
      },
      ".cm-selectionBackground": {
        backgroundColor: "var(--chinuu-selection)",
      },
      "&.cm-focused .cm-selectionBackground": {
        backgroundColor: "var(--chinuu-selection)",
      },
      ".cm-cursor, .cm-dropCursor": {
        borderLeftColor: "var(--chinuu-caret)",
      },
      ".cm-panels": {
        backgroundColor: "var(--chinuu-surface)",
        color: "var(--chinuu-text)",
      },
    },
    { dark: true },
  );

  const codeHighlightStyle = HighlightStyle.define([
    { tag: tags.keyword, color: "var(--chinuu-chart-2)" },
    { tag: [tags.string, tags.special(tags.string)], color: "var(--chinuu-chart-4)" },
    { tag: [tags.number, tags.bool, tags.null], color: "var(--chinuu-chart-5)" },
    { tag: [tags.comment, tags.lineComment, tags.blockComment], color: "var(--chinuu-text-muted)", fontStyle: "italic" },
    { tag: [tags.function(tags.variableName), tags.definition(tags.variableName)], color: "var(--chinuu-chart-1)" },
    { tag: [tags.typeName, tags.className], color: "var(--chinuu-chart-3)" },
    { tag: [tags.propertyName, tags.attributeName], color: "var(--chinuu-chart-1)" },
    { tag: tags.operator, color: "var(--chinuu-chart-3)" },
  ]);

  let previewMode = $derived.by(() => {
    const first = language.trim().split(/\s+/)[0]?.toLowerCase() || "";
    return first === "mermaid" || first === "chart" ? first : "";
  });

  function destroyChart() {
    if (chart) {
      chart.destroy();
      chart = null;
    }
  }

  function currentValue(): string {
    return view ? view.state.doc.toString() : value;
  }

  function save() {
    onsave(currentValue(), language);
  }

  async function renderPreview(mode: "mermaid" | "chart", source: string) {
    if (!previewEl) return;
    destroyChart();
    previewEl.replaceChildren();
    if (!source.trim()) return;
    const theme = readTheme(modalEl || document.documentElement);
    if (mode === "mermaid") {
      const seq = ++renderSeq;
      try {
        configureMermaid(theme);
        const result = await mermaid.render(`chinuu-modal-mermaid-${Date.now()}-${seq}`, source);
        if (seq !== renderSeq || !previewEl) return;
        const parsed = new DOMParser().parseFromString(result.svg, "image/svg+xml");
        previewEl.replaceChildren(document.importNode(parsed.documentElement, true));
      } catch (error) {
        if (seq !== renderSeq) return;
        previewEl.textContent = error instanceof Error ? error.message : String(error);
      }
      return;
    }
    try {
      const parsed = JSON.parse(source);
      const canvas = document.createElement("canvas");
      previewEl.appendChild(canvas);
      const config = buildChartConfig(parsed, theme);
      // SAFETY: Chart.js accepts the runtime config object; shape is validated in buildChartConfig.
      chart = new Chart(canvas, config as unknown as ConstructorParameters<typeof Chart>[1]);
    } catch (error) {
      previewEl.textContent = error instanceof Error ? error.message : String(error);
    }
  }

  $effect(() => {
    const mode = previewMode;
    const source = value;
    if (!mode) return;
    if (renderTimer !== undefined) clearTimeout(renderTimer);
    renderTimer = setTimeout(() => {
      renderTimer = undefined;
      void renderPreview(mode as "mermaid" | "chart", source);
    }, 200);
    return () => {
      if (renderTimer !== undefined) clearTimeout(renderTimer);
      renderSeq++;
      destroyChart();
    };
  });

  $effect(() => {
    const lang = language;
    if (!view) return;
    view.dispatch({ effects: languageCompartment.reconfigure(languageExtension(lang)) });
  });

  onMount(() => {
    view = new EditorView({
      parent: editorEl!,
      state: EditorState.create({
        doc: value,
        extensions: [
          basicSetup,
          codeTheme,
          syntaxHighlighting(codeHighlightStyle),
          languageCompartment.of(languageExtension(language)),
          Prec.highest(
            keymap.of([
              {
                key: "Mod-Enter",
                run: () => {
                  save();
                  return true;
                },
              },
              {
                key: "Escape",
                run: () => {
                  onclose();
                  return true;
                },
              },
            ]),
          ),
          keymap.of([indentWithTab]),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) value = update.state.doc.toString();
          }),
          EditorView.contentAttributes.of({
            spellcheck: "false",
            autocapitalize: "off",
            autocomplete: "off",
          }),
        ],
      }),
    });
    view.focus();
    return () => {
      view?.destroy();
      view = undefined;
    };
  });
</script>

<div class="backdrop" role="presentation" onmousedown={(event) => { if (event.target === event.currentTarget) onclose(); }}>
  <div class="modal" bind:this={modalEl} role="dialog" aria-modal="true" aria-label={title}>
    <header>
      <h2>{title}</h2>
      {#if showLanguage}
        <input class="language" bind:value={language} placeholder="language" aria-label="Language" spellcheck="false" />
      {/if}
      <button type="button" class="close" aria-label="Close" onclick={onclose}>×</button>
    </header>

    <div class="editor-area">
      <div class="cm-host" bind:this={editorEl}></div>
    </div>

    {#if previewMode}
      <div class="preview" bind:this={previewEl}></div>
    {/if}

    <footer>
      <button type="button" class="cancel" onclick={onclose}>Cancel</button>
      <button type="button" class="save" onclick={save}>Save</button>
    </footer>
  </div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 100;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 2rem;
    background: rgba(0, 0, 0, 0.55);
    backdrop-filter: blur(4px);
  }

  .modal {
    display: flex;
    flex-direction: column;
    width: min(760px, 100%);
    height: min(78vh, 720px);
    background: var(--chinuu-surface);
    border: 1px solid var(--chinuu-border);
    border-radius: 10px;
    box-shadow: 0 24px 64px var(--chinuu-shadow);
    color: var(--chinuu-text);
    overflow: hidden;
  }

  header {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px 16px;
    border-bottom: 1px solid var(--chinuu-border-subtle);
  }

  h2 {
    margin: 0;
    flex: 1;
    font-size: 0.95rem;
    font-weight: 600;
    color: var(--chinuu-text-strong);
  }

  .language {
    width: 140px;
    padding: 4px 8px;
    background: var(--chinuu-bg);
    border: 1px solid var(--chinuu-border);
    border-radius: 5px;
    color: var(--chinuu-text);
    font-size: 0.8rem;
    font-family: ui-monospace, monospace;
    outline: none;
  }

  .close {
    width: 28px;
    height: 28px;
    padding: 0;
    background: transparent;
    border: none;
    border-radius: 5px;
    color: var(--chinuu-icon);
    font-size: 1.2rem;
    cursor: pointer;
  }

  .close:hover {
    background: var(--chinuu-hover);
    color: var(--chinuu-icon-strong);
  }

  .editor-area {
    flex: 1;
    min-height: 0;
    background: var(--chinuu-code-block-bg);
    overflow: hidden;
  }

  .cm-host {
    height: 100%;
  }

  .editor-area :global(.cm-editor) {
    height: 100%;
    outline: none;
  }

  .editor-area :global(.cm-scroller) {
    overflow: auto;
  }

  .preview {
    flex: 1;
    min-height: 160px;
    margin: 12px 16px;
    padding: 12px;
    background: var(--chinuu-code-block-bg);
    border: 1px solid var(--chinuu-border-subtle);
    border-radius: 8px;
    overflow: auto;
    color: var(--chinuu-text);
    text-align: center;
  }

  .preview :global(svg) {
    max-width: 100%;
    height: auto;
  }

  footer {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    padding: 10px 16px;
    border-top: 1px solid var(--chinuu-border-subtle);
  }

  footer button {
    padding: 6px 12px;
    border: 1px solid transparent;
    border-radius: 6px;
    cursor: pointer;
    font-size: 0.82rem;
  }

  .cancel {
    background: transparent;
    border-color: var(--chinuu-border);
    color: var(--chinuu-text);
  }

  .cancel:hover {
    background: var(--chinuu-hover);
  }

  .save {
    background: var(--chinuu-accent);
    color: var(--chinuu-accent-text);
  }
</style>
