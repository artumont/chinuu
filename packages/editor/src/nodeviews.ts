import type { Node as ProseMirrorNode } from "prosemirror-model";
import type { NodeView, NodeViewConstructor } from "prosemirror-view";
import { NodeSelection } from "prosemirror-state";
import { highlightCode } from "./highlight";
import { createLanguageIcon, languageMeta } from "./languageMeta";
import katex from "katex";
import mermaid from "mermaid";
import Chart from "chart.js/auto";
import "katex/dist/katex.min.css";

export function readTheme(el: Element) {
  const styles = getComputedStyle(el.isConnected ? el : document.documentElement);
  const pick = (name: string, fallback: string) => styles.getPropertyValue(`--chinuu-${name}`).trim() || fallback;
  return {
    bg: pick("bg", "#24283b"),
    surface: pick("surface", "#1f2335"),
    border: pick("border", "#3b4261"),
    borderSubtle: pick("border-subtle", "#2f3549"),
    text: pick("text", "#a9b1d6"),
    textMuted: pick("text-muted", "#565f89"),
    link: pick("link", "#7aa2f7"),
    codeText: pick("code-text", "#c0caf5"),
    codeBlockBg: pick("code-block-bg", "#1f2335"),
    chart: [
      pick("chart-1", "#7aa2f7"),
      pick("chart-2", "#bb9af7"),
      pick("chart-3", "#7dcfff"),
      pick("chart-4", "#9ece6a"),
      pick("chart-5", "#e0af68"),
      pick("chart-6", "#f7768e"),
    ],
  };
}

function makeEditButton() {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "node-edit-button";
  button.title = "Edit";
  button.setAttribute("aria-label", "Edit");
  button.addEventListener("mousedown", (event) => event.preventDefault());
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", "14");
  svg.setAttribute("height", "14");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  const path1 = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path1.setAttribute("d", "M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z");
  const path2 = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path2.setAttribute("d", "m15 5 4 4");
  svg.append(path1, path2);
  button.append(svg);
  return button;
}

function createMathNodeView(block: boolean, onEdit: (pos: number, node: ProseMirrorNode) => void): NodeViewConstructor {
  return (node, view, getPos) => {
    const dom = document.createElement(block ? "div" : "span");
    dom.className = block ? "math-block" : "math-inline";
    dom.contentEditable = "false";
    dom.style.userSelect = "none";
    dom.style.setProperty("-webkit-user-select", "none");

    const contentEl = block ? document.createElement("div") : dom;
    if (block) {
      contentEl.className = "math-block-content";
      const header = document.createElement("div");
      header.className = "math-block-header";
      const headerIcon = document.createElement("span");
      headerIcon.className = "code-block-icon";
      const headerLabel = document.createElement("span");
      headerLabel.className = "code-block-label";
      const meta = languageMeta("latex");
      headerIcon.replaceChildren(createLanguageIcon(meta.svg));
      headerLabel.textContent = meta.label;
      header.append(headerIcon, headerLabel);
      dom.append(header, contentEl);
    }

    const edit = () => {
      const pos = getPos();
      if (typeof pos === "number") onEdit(pos, node);
    };

    const render = (current: ProseMirrorNode) => {
      const tex = String(current.attrs.tex || "");
      try {
        katex.render(tex || "\\text{empty}", contentEl, { displayMode: block, throwOnError: false });
      } catch {
        contentEl.textContent = tex;
      }
    };

    const handleDoubleClick = (event: Event) => {
      event.preventDefault();
      edit();
    };

    const preventSelectStart = (event: Event) => {
      event.preventDefault();
    };

    const handleMouseDown = (event: Event) => {
      const mouseEvent = event as MouseEvent;
      if (mouseEvent.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      const pos = getPos();
      if (typeof pos !== "number") return;
      window.getSelection()?.removeAllRanges();
      view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos)));
      view.focus();
    };

    const button = makeEditButton();
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      edit();
    });

    dom.addEventListener("dblclick", handleDoubleClick as EventListener);
    dom.addEventListener("mousedown", handleMouseDown as EventListener, true);
    dom.addEventListener("selectstart", preventSelectStart);
    dom.title = block ? "Double-click or Edit to change this math block" : "Double-click to change this math expression";
    render(node);
    if (block) {
      dom.append(button);
    }

    return {
      dom,
      update(next) {
        if (next.type !== node.type) return false;
        node = next;
        if (block) {
          button.remove();
          render(next);
          dom.append(button);
        } else {
          render(next);
        }
        return true;
      },
      ignoreMutation() {
        return true;
      },
      stopEvent(event) {
        return Boolean((event.target as Element | null)?.closest?.(".node-edit-button")) || event.type === "dblclick" || event.type === "mousedown";
      },
      destroy() {
        dom.removeEventListener("dblclick", handleDoubleClick as EventListener);
        dom.removeEventListener("mousedown", handleMouseDown as EventListener, true);
        dom.removeEventListener("selectstart", preventSelectStart);
      },
    };
  };
}

export function mathNodeView(block: boolean, onEdit: (pos: number, node: ProseMirrorNode) => void): NodeViewConstructor {
  return createMathNodeView(block, onEdit);
}

export function configureMermaid(theme: ReturnType<typeof readTheme>) {
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: "loose",
    theme: "base",
    themeVariables: {
      background: theme.bg,
      primaryColor: theme.surface,
      primaryTextColor: theme.text,
      primaryBorderColor: theme.border,
      secondaryColor: theme.surface,
      tertiaryColor: theme.codeBlockBg,
      lineColor: theme.link,
      textColor: theme.text,
      fontFamily: "Inter, system-ui, sans-serif",
    },
  });
}

export function buildChartConfig(raw: unknown, theme: ReturnType<typeof readTheme>) {
  const parsed = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const config = "data" in parsed ? parsed : { data: parsed };
  const type = typeof config.type === "string" ? config.type : "bar";
  const rawData = (config.data && typeof config.data === "object" ? config.data : {}) as Record<string, unknown>;
  const rawDatasets = Array.isArray(rawData.datasets) ? rawData.datasets : [];
  const isLine = type === "line" || type === "radar";
  const datasets = rawDatasets.map((entry, index) => {
    const dataset = (entry && typeof entry === "object" ? entry : {}) as Record<string, unknown>;
    const color = theme.chart[index % theme.chart.length];
    return {
      ...dataset,
      backgroundColor: dataset.backgroundColor ?? (isLine ? `${color}33` : color),
      borderColor: dataset.borderColor ?? color,
      borderWidth: dataset.borderWidth ?? (isLine ? 2 : 1),
      pointBackgroundColor: dataset.pointBackgroundColor ?? color,
    };
  });
  const noScales = type === "pie" || type === "doughnut" || type === "polarArea" || type === "radar";
  const baseOptions: Record<string, unknown> = {
    responsive: true,
    color: theme.text,
    plugins: { legend: { labels: { color: theme.text } } },
  };
  const userOptions = (config.options && typeof config.options === "object" ? config.options : {}) as Record<string, unknown>;
  const options: Record<string, unknown> = {
    ...baseOptions,
    ...userOptions,
    plugins: {
      ...((baseOptions.plugins as Record<string, unknown>) ?? {}),
      ...((userOptions.plugins as Record<string, unknown>) ?? {}),
      legend: {
        ...(((baseOptions.plugins as Record<string, unknown>).legend as Record<string, unknown>) ?? {}),
        ...((((userOptions.plugins as Record<string, unknown>) ?? {}).legend as Record<string, unknown>) ?? {}),
      },
    },
  };
  if (!noScales) {
    const userScales = (userOptions.scales && typeof userOptions.scales === "object" ? userOptions.scales : {}) as Record<string, unknown>;
    options.scales = {
      x: { ticks: { color: theme.text }, grid: { color: theme.borderSubtle }, ...((userScales.x as Record<string, unknown>) ?? {}) },
      y: { ticks: { color: theme.text }, grid: { color: theme.borderSubtle }, ...((userScales.y as Record<string, unknown>) ?? {}) },
      ...userScales,
    };
  }
  return { type, data: { ...rawData, datasets }, options };
}

export function codeBlockNodeView(onEdit: (pos: number, node: ProseMirrorNode) => void): NodeViewConstructor {
  return (node, view, getPos): NodeView => {
    const wrapper = document.createElement("div");
    wrapper.className = "code-block";
    const header = document.createElement("div");
    header.className = "code-block-header";
    const headerIcon = document.createElement("span");
    headerIcon.className = "code-block-icon";
    const headerLabel = document.createElement("span");
    headerLabel.className = "code-block-label";
    header.append(headerIcon, headerLabel);
    const pre = document.createElement("pre");
    const code = document.createElement("code");
    pre.appendChild(code);
    const preview = document.createElement("div");
    preview.className = "code-block-preview";
    preview.hidden = true;
    preview.contentEditable = "false";
    const button = makeEditButton();
    button.contentEditable = "false";
    wrapper.append(header, pre, preview, button);

    const openEdit = () => {
      const pos = getPos();
      if (typeof pos === "number") onEdit(pos, node);
    };
    const handleButtonClick = (event: Event) => {
      event.stopPropagation();
      openEdit();
    };
    button.addEventListener("click", handleButtonClick);
    const handlePreviewDoubleClick = (event: Event) => {
      event.preventDefault();
      openEdit();
    };
    preview.addEventListener("dblclick", handlePreviewDoubleClick as EventListener);
    const handlePreviewMouseDown = (event: Event) => {
      const mouseEvent = event as MouseEvent;
      if (mouseEvent.button !== 0) return;
      event.preventDefault();
      const pos = getPos();
      if (typeof pos !== "number") return;
      view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos)));
      view.focus();
    };
    preview.addEventListener("mousedown", handlePreviewMouseDown as EventListener);

    let timer: ReturnType<typeof setTimeout> | undefined;
    let renderSeq = 0;
    let chart: { destroy(): void } | null = null;

    const cleanupChart = () => {
      if (chart) {
        chart.destroy();
        chart = null;
      }
    };

    const render = async (current: ProseMirrorNode) => {
      const rawLanguage = String(current.attrs.params || "").trim().split(/\s+/)[0]?.toLowerCase() || "";
      const meta = languageMeta(rawLanguage);
      headerIcon.replaceChildren(createLanguageIcon(meta.svg));
      headerLabel.textContent = meta.label;
      const language = rawLanguage;
      const diagram = language === "mermaid" || language === "chart";
      wrapper.classList.add("rendered");
      wrapper.classList.toggle("code-text", !diagram);
      cleanupChart();
      preview.replaceChildren();
      preview.hidden = false;
      const raw = current.textContent;
      const source = raw.trim();

      if (!diagram) {
        if (!raw.trim()) {
          const empty = document.createElement("div");
          empty.className = "code-empty";
          empty.textContent = "Empty code block";
          preview.appendChild(empty);
          return;
        }
        const pre = document.createElement("pre");
        pre.className = "code-highlight";
        const codeEl = document.createElement("code");
        const html = highlightCode(raw, language);
        const parsed = new DOMParser().parseFromString(html, "text/html");
        codeEl.append(...Array.from(parsed.body.childNodes).map((node) => document.importNode(node, true)));
        pre.appendChild(codeEl);
        preview.appendChild(pre);
        return;
      }

      if (!source) {
        preview.textContent = `Empty ${language} block`;
        return;
      }
      const theme = readTheme(wrapper);
      if (language === "mermaid") {
        const seq = ++renderSeq;
        try {
          configureMermaid(theme);
          const id = `chinuu-mermaid-${Date.now()}-${seq}`;
          const result = await mermaid.render(id, source);
          if (seq !== renderSeq) return;
          const parsed = new DOMParser().parseFromString(result.svg, "image/svg+xml");
          preview.replaceChildren(document.importNode(parsed.documentElement, true));
        } catch (error) {
          if (seq !== renderSeq) return;
          preview.textContent = error instanceof Error ? error.message : String(error);
        }
        return;
      }
      try {
        const parsed = JSON.parse(source);
        const canvas = document.createElement("canvas");
        preview.appendChild(canvas);
        const config = buildChartConfig(parsed, theme);
        // SAFETY: Chart.js accepts the runtime config object; shape is validated above.
        chart = new Chart(canvas, config as unknown as ConstructorParameters<typeof Chart>[1]);
      } catch (error) {
        preview.textContent = error instanceof Error ? error.message : String(error);
      }
    };

    const schedule = (current: ProseMirrorNode) => {
      if (timer !== undefined) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = undefined;
        void render(current);
      }, 250);
    };

    schedule(node);

    return {
      dom: wrapper,
      contentDOM: code,
      update(next) {
        if (next.type !== node.type) return false;
        node = next;
        schedule(next);
        return true;
      },
      ignoreMutation(mutation) {
        return !code.contains(mutation.target);
      },
      stopEvent(event) {
        const target = event.target as Element | null;
        return Boolean(target?.closest?.(".node-edit-button, .code-block-preview"));
      },
      destroy() {
        renderSeq++;
        if (timer !== undefined) clearTimeout(timer);
        cleanupChart();
        button.removeEventListener("click", handleButtonClick);
        preview.removeEventListener("dblclick", handlePreviewDoubleClick as EventListener);
        preview.removeEventListener("mousedown", handlePreviewMouseDown as EventListener);
      },
    };
  };
}
