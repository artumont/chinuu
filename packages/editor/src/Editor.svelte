<script lang="ts">
  import { onMount } from "svelte";
  import type { Command } from "prosemirror-state";
  import { EditorState as State, NodeSelection, Selection, TextSelection } from "prosemirror-state";
  import { EditorView } from "prosemirror-view";
  import { baseKeymap, toggleMark } from "prosemirror-commands";
  import { history, redo, undo } from "prosemirror-history";
  import { keymap } from "prosemirror-keymap";
  import { goToNextCell, tableEditing } from "prosemirror-tables";
  import { gapCursor } from "prosemirror-gapcursor";
  import type { Node as ProseMirrorNode } from "prosemirror-model";
  import "prosemirror-view/style/prosemirror.css";
  import "prosemirror-gapcursor/style/gapcursor.css";
  import { parseMarkdown, schema, serializeMarkdown } from "./markdown";
  import { computeActive, enterAfterNode, toggleHeading, toggleLink, toggleList } from "./commands";
  import { themeToStyle, type Theme } from "./themes";
  import { codeBlockNodeView, mathNodeView } from "./nodeviews";
  import Topbar from "./components/Topbar.svelte";
  import ContextMenu from "./components/ContextMenu.svelte";
  import InsertMenu from "./components/InsertMenu.svelte";
  import Gutter from "./components/Gutter.svelte";
  import CodeModal from "./components/CodeModal.svelte";
  import MathModal from "./components/MathModal.svelte";

  let {
    value = "",
    onchange,
    theme,
    settings = {},
  }: {
    value?: string;
    onchange?: (markdown: string) => void;
    theme?: Partial<Theme>;
    settings?: { blockLabels?: boolean };
  } = $props();
  let showBlockLabels = $derived(settings.blockLabels ?? true);

  let mount: HTMLDivElement;
  let view: EditorView | undefined;

  let themeStyle = $derived(theme ? themeToStyle(theme) : "");
  let active = $state<Record<string, boolean>>({});
  let menu = $state({ visible: false, left: 0, top: 0 });
  let gutter = $state({
    visible: false,
    empty: false,
    hovered: false,
    left: 0,
    top: 0,
    label: "",
    pos: 0,
    blockStart: 0,
    headings: [] as { key: number; left: number; top: number; label: string }[],
  });
  let insertMenu = $state({ visible: false, left: 0, top: 0 });
  let dropIndicator = $state({ visible: false, left: 0, top: 0, width: 0 });
  let hoverPos: number | null = null;
  let hoverBlock: { start: number; node: ProseMirrorNode } | null = null;
  let hoverBounds: { top: number; bottom: number } | null = null;
  let codeEdit = $state<{ pos: number; value: string; language: string; title: string } | null>(null);
  let mathEdit = $state<{ pos: number; value: string; block: boolean } | null>(null);
  let dragging: { start: number; end: number; node: ProseMirrorNode } | null = null;
  let dropTarget: { pos: number; inList: boolean } | null = null;

  function blockLabel(node: ProseMirrorNode): string {
    return node.type === schema.nodes.heading ? `H${node.attrs.level}` : "";
  }

  function hideDropIndicator() {
    dropTarget = null;
    dropIndicator = { visible: false, left: 0, top: 0, width: 0 };
  }

  function dragUnitAt(pos: number) {
    if (!view) return null;
    const doc = view.state.doc;
    const clamped = Math.max(0, Math.min(pos, doc.content.size));
    const at = doc.resolve(clamped);
    for (let depth = at.depth; depth > 0; depth--) {
      if (at.node(depth).type === schema.nodes.list_item) {
        return { node: at.node(depth), start: at.before(depth), end: at.after(depth) };
      }
    }
    if (at.depth > 0) {
      return { node: at.node(1), start: at.before(1), end: at.after(1) };
    }
    if (at.nodeAfter) {
      return { node: at.nodeAfter, start: clamped, end: clamped + at.nodeAfter.nodeSize };
    }
    const count = doc.childCount;
    if (count === 0) return null;
    const last = doc.child(count - 1);
    return { node: last, start: doc.content.size - last.nodeSize, end: doc.content.size };
  }

  function seamAt(rects: DOMRect[], y: number): { seam: number; lineY: number } | null {
    if (rects.length === 0) return null;
    let seam: number;
    if (y <= rects[0].top) {
      seam = 0;
    } else if (y >= rects[rects.length - 1].bottom) {
      seam = rects.length;
    } else {
      seam = rects.length;
      for (let i = 0; i < rects.length; i++) {
        const rect = rects[i];
        if (y < rect.top) {
          seam = i;
          break;
        }
        if (y <= rect.bottom) {
          seam = y > rect.top + rect.height / 2 ? i + 1 : i;
          break;
        }
      }
    }
    let lineY: number;
    if (seam === 0) {
      lineY = rects[0].top - 3;
    } else if (seam === rects.length) {
      lineY = rects[rects.length - 1].bottom + 1;
    } else {
      lineY = (rects[seam - 1].bottom + rects[seam].top) / 2;
    }
    return { seam, lineY };
  }

  function updateActive() {
    if (!view) return;
    active = computeActive(view.state);
    const selection = view.state.selection;
    view.dom.classList.toggle("inline-node-selected", selection instanceof NodeSelection && !selection.node.isBlock);
  }

  function updateGutter() {
    if (!view) {
      gutter = { visible: false, empty: false, hovered: false, left: 0, top: 0, label: "", pos: 0, blockStart: 0, headings: [] };
      return;
    }
    const doc = view.state.doc;
    const rect = mount.getBoundingClientRect();
    const headings: { key: number; left: number; top: number; label: string }[] = [];
    if (!menu.visible) {
      doc.descendants((node, pos) => {
        if (node.type === schema.nodes.heading) {
          const coords = view!.coordsAtPos(Math.min(pos + 1, doc.content.size));
          headings.push({
            key: pos,
            left: Math.max(8, rect.left - 46),
            top: Math.max(8, Math.round(coords.top + (coords.bottom - coords.top) / 2 - 13)),
            label: `H${node.attrs.level}`,
          });
        }
        return true;
      });
    }
    let node: ProseMirrorNode;
    let start: number;
    if (hoverBlock) {
      node = hoverBlock.node;
      start = hoverBlock.start;
    } else {
      let at = doc.resolve(hoverPos === null ? view.state.selection.from : Math.min(hoverPos, doc.content.size));
      node = at.parent;
      let depth = at.depth;
      if (!node.isTextblock) {
        at = view.state.selection.$from;
        node = at.parent;
        depth = at.depth;
        if (!node.isTextblock) {
          gutter = { visible: false, empty: false, hovered: false, left: 0, top: 0, label: "", pos: 0, blockStart: 0, headings };
          return;
        }
      }
      start = depth > 0 ? at.before(depth) : 0;
    }
    let top: number;
    if (hoverBlock) {
      const dom = view.nodeDOM(start) as HTMLElement | null;
      const blockRect = dom?.getBoundingClientRect();
      if (blockRect) {
        top = blockRect.top + Math.min(blockRect.height / 2, 28) - 13;
      } else {
        top = mount.getBoundingClientRect().top;
      }
    } else {
      const coords = view.coordsAtPos(Math.min(start + 1, doc.content.size));
      top = coords.top + (coords.bottom - coords.top) / 2 - 13;
    }
    gutter = {
      visible: !menu.visible,
      empty: node.isTextblock && node.content.size === 0 && node.type !== schema.nodes.table_cell && node.type !== schema.nodes.table_header,
      hovered: hoverPos !== null || hoverBlock !== null,
      left: Math.max(8, rect.left - 46),
      top: Math.max(8, Math.round(top)),
      label: blockLabel(node),
      pos: hoverPos ?? hoverBlock?.start ?? view.state.selection.from,
      blockStart: start,
      headings,
    };
  }

  function closeMenu() {
    if (!menu.visible) return;
    menu = { visible: false, left: 0, top: 0 };
  }

  function closeInsertMenu() {
    insertMenu = { visible: false, left: 0, top: 0 };
  }

  function toggleInsertMenu() {
    if (insertMenu.visible) {
      closeInsertMenu();
      return;
    }
    insertMenu = {
      visible: true,
      left: Math.max(8, Math.min(gutter.left + 34, window.innerWidth - 332)),
      top: Math.max(8, Math.min(gutter.top - 4, window.innerHeight - 560)),
    };
  }

  function run(command: Command) {
    closeMenu();
    closeInsertMenu();
    if (!view) return;
    command(view.state, view.dispatch, view);
    view.focus();
  }

  function startDrag(event: PointerEvent) {
    event.preventDefault();
    event.stopPropagation();
    if (!view) return;
    const source = dragUnitAt(hoverPos ?? gutter.pos ?? view.state.selection.from);
    if (!source) return;
    dragging = source;
    document.documentElement.classList.add("block-dragging");
    const handleMove = (moveEvent: PointerEvent) => {
      if (!view || !dragging) return;
      let targetPos: number | null = null;
      let inList = false;
      let lineY = 0;

      const element = document.elementFromPoint(moveEvent.clientX, moveEvent.clientY);
      const listEl = element instanceof Element ? element.closest("ul, ol") : null;
      if (listEl instanceof HTMLElement && view.dom.contains(listEl)) {
        const items = Array.from(listEl.children).filter((el): el is HTMLElement => el instanceof HTMLElement);
        let containerStart = -1;
        try {
          containerStart = view.posAtDOM(listEl, 0);
        } catch {
          containerStart = -1;
        }
        const at = containerStart >= 0 ? view.state.doc.resolve(containerStart) : null;
        const isList = at && (at.parent.type === schema.nodes.bullet_list || at.parent.type === schema.nodes.ordered_list);
        if (at && isList && items.length === at.parent.childCount) {
          const seamInfo = seamAt(items.map((item) => item.getBoundingClientRect()), moveEvent.clientY);
          if (seamInfo) {
            let pos = containerStart;
            for (let i = 0; i < seamInfo.seam; i++) pos += at.parent.child(i).nodeSize;
            if (pos <= dragging.start || pos >= dragging.end) {
              targetPos = pos;
              inList = true;
              lineY = seamInfo.lineY;
            }
          }
        }
      }

      if (targetPos === null) {
        if (dragging.node.type === schema.nodes.list_item) {
          hideDropIndicator();
          return;
        }
        const blocks = Array.from(view.dom.children).filter((el): el is HTMLElement => el instanceof HTMLElement);
        const seamInfo = seamAt(blocks.map((block) => block.getBoundingClientRect()), moveEvent.clientY);
        if (!seamInfo) {
          hideDropIndicator();
          return;
        }
        let pos = 0;
        for (let i = 0; i < seamInfo.seam; i++) pos += view.state.doc.child(i).nodeSize;
        if (pos <= dragging.start || pos >= dragging.end) {
          hideDropIndicator();
          return;
        }
        targetPos = pos;
        lineY = seamInfo.lineY;
      }

      const editorRect = view.dom.getBoundingClientRect();
      dropTarget = { pos: targetPos, inList };
      dropIndicator = {
        visible: true,
        left: Math.round(editorRect.left),
        width: Math.round(editorRect.width),
        top: Math.round(lineY),
      };
    };
    const handleUp = () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      document.documentElement.classList.remove("block-dragging");
      const sourceDrag = dragging;
      const targetDrop = dropTarget;
      dragging = null;
      hideDropIndicator();
      if (!view || !sourceDrag || !targetDrop) return;
      const node = sourceDrag.node;
      if (targetDrop.inList && node.type !== schema.nodes.list_item) {
        const content = node.type === schema.nodes.paragraph ? [node] : [schema.nodes.paragraph.create(), node];
        const item = schema.nodes.list_item.create(null, content);
        const tr = view.state.tr.delete(sourceDrag.start, sourceDrag.end);
        const mapped = tr.mapping.map(targetDrop.pos);
        tr.insert(mapped, item);
        tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(mapped + 1, tr.doc.content.size))));
        view.dispatch(tr.scrollIntoView());
        return;
      }
      const tr = view.state.tr.delete(sourceDrag.start, sourceDrag.end);
      const mapped = tr.mapping.map(targetDrop.pos);
      tr.insert(mapped, node);
      tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(mapped + 1, tr.doc.content.size))));
      view.dispatch(tr.scrollIntoView());
    };
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
  }

  function openCodeEdit(pos: number, node: ProseMirrorNode) {
    const language = String(node.attrs.params || "");
    const first = language.trim().split(/\s+/)[0] || "";
    codeEdit = {
      pos,
      value: node.textContent,
      language: first,
      title: first ? `Edit ${first}` : "Edit code block",
    };
  }

  function saveCodeEdit(value: string, language: string) {
    if (!view || !codeEdit) return;
    const { pos } = codeEdit;
    const node = view.state.doc.nodeAt(pos);
    if (!node) {
      codeEdit = null;
      return;
    }
    const newNode = schema.nodes.code_block.create(
      { ...node.attrs, params: language.trim() },
      value ? schema.text(value) : undefined,
    );
    const tr = view.state.tr.replaceWith(pos, pos + node.nodeSize, newNode);
    tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(pos + 1, tr.doc.content.size))));
    view.dispatch(tr.scrollIntoView());
    codeEdit = null;
    view.focus();
  }

  function openMathEdit(pos: number, node: ProseMirrorNode) {
    mathEdit = { pos, value: String(node.attrs.tex || ""), block: node.type === schema.nodes.math_block };
  }

  function saveMathEdit(value: string) {
    if (!view || !mathEdit) return;
    const { pos } = mathEdit;
    const node = view.state.doc.nodeAt(pos);
    if (node) {
      view.dispatch(view.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, tex: value }));
    }
    mathEdit = null;
    view.focus();
  }

  function handleOutsideMouseDown(event: MouseEvent) {
    if (!view || event.button !== 0) return;
    const target = event.target as Element | null;
    if (!target) return;
    if (view.dom.contains(target)) return;
    if (target.closest("[data-editor-ui], .backdrop, .modal")) return;
    const rect = view.dom.getBoundingClientRect();
    const y = event.clientY;
    let selection: Selection;
    if (y < rect.top) {
      selection = Selection.atStart(view.state.doc);
    } else if (y > rect.bottom) {
      selection = Selection.atEnd(view.state.doc);
    } else {
      const leftSide = event.clientX < rect.left;
      const blocks = Array.from(view.dom.children).filter((el): el is HTMLElement => el instanceof HTMLElement);
      const blockIndex = blocks.findIndex((block) => {
        const blockRect = block.getBoundingClientRect();
        return y >= blockRect.top && y <= blockRect.bottom;
      });
      const blockEl = blockIndex >= 0 ? blocks[blockIndex] : null;
      if (blockEl && blockEl.matches(".math-block, .code-block.rendered")) {
        let start = 0;
        for (let i = 0; i < blockIndex; i++) start += view.state.doc.child(i).nodeSize;
        selection = NodeSelection.create(view.state.doc, start);
      } else {
        const coords = view.posAtCoords({ left: leftSide ? rect.left + 2 : rect.right - 2, top: y });
        if (!coords) return;
        selection = TextSelection.near(view.state.doc.resolve(coords.pos));
      }
    }
    event.preventDefault();
    view.dispatch(view.state.tr.setSelection(selection));
    view.focus();
  }

  function handleContextMenu(event: MouseEvent) {
    event.preventDefault();
    if (!view) return;
    const coords = view.posAtCoords({ left: event.clientX, top: event.clientY });
    const { selection } = view.state;
    if (coords && !(coords.pos >= selection.from && coords.pos <= selection.to)) {
      view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(coords.pos))));
    }
    view.focus();
    updateActive();
    closeInsertMenu();
    const width = 220;
    const height = 300;
    menu = {
      visible: true,
      left: Math.max(8, Math.min(event.clientX, window.innerWidth - width - 8)),
      top: Math.max(8, Math.min(event.clientY, window.innerHeight - height - 8)),
    };
  }

  onMount(() => {
    view = new EditorView(mount, {
      state: State.create({
        doc: parseMarkdown(value),
        plugins: [
          history(),
          gapCursor(),
          tableEditing(),
          keymap({
            Enter: enterAfterNode(),
            "Mod-b": toggleMark(schema.marks.strong),
            "Mod-i": toggleMark(schema.marks.em),
            "Mod-`": toggleMark(schema.marks.code),
            "Mod-k": toggleLink(),
            "Mod-z": undo,
            "Mod-y": redo,
            "Mod-Shift-z": redo,
            "Mod-Shift-1": toggleHeading(1),
            "Mod-!": toggleHeading(1),
            "Mod-Shift-2": toggleHeading(2),
            "Mod-@": toggleHeading(2),
            "Mod-Shift-3": toggleHeading(3),
            "Mod-#": toggleHeading(3),
            "Mod-Shift-4": toggleHeading(4),
            "Mod-$": toggleHeading(4),
            "Mod-Shift-8": toggleList(schema.nodes.bullet_list),
            "Mod-*": toggleList(schema.nodes.bullet_list),
            "Mod-Shift-9": toggleList(schema.nodes.ordered_list),
            "Mod-(": toggleList(schema.nodes.ordered_list),
          }),
          keymap({ Tab: goToNextCell(1), "Shift-Tab": goToNextCell(-1) }),
          keymap(baseKeymap),
        ],
      }),
      nodeViews: {
        math_inline: mathNodeView(false, openMathEdit),
        math_block: mathNodeView(true, openMathEdit),
        code_block: codeBlockNodeView(openCodeEdit),
      },
      dispatchTransaction(tr) {
        if (!view) return;
        const openCodeEditor = Boolean(tr.getMeta("chinuuOpenCodeEditor"));
        hoverPos = null;
        hoverBlock = null;
        hoverBounds = null;
        view.updateState(view.state.apply(tr));
        updateActive();
        updateGutter();
        if (openCodeEditor) {
          const from = view.state.selection.$from;
          if (from.parent.type === schema.nodes.code_block) {
            const pos = from.depth > 0 ? from.before(from.depth) : 0;
            openCodeEdit(pos, from.parent);
          }
        }
        onchange?.(serializeMarkdown(view.state.doc));
      },
    });
    updateActive();
    updateGutter();

    const handleSelection = () => {
      updateActive();
      updateGutter();
    };
    const handleViewport = () => {
      closeMenu();
      closeInsertMenu();
      updateGutter();
    };
    const handleWindowMouseMove = (event: MouseEvent) => {
      if (!view || dragging) return;
      const target = event.target as Element | null;
      if (target?.closest?.("[data-editor-ui]")) return;
      const insideContent = Boolean(target && view.dom.contains(target) && target !== view.dom);
      if (!insideContent) {
        if (hoverPos !== null || hoverBlock !== null) {
          const editorRect = view.dom.getBoundingClientRect();
          const bounds = hoverBounds;
          const insideExtendedLine = Boolean(
            bounds &&
              event.clientX >= editorRect.left - 56 &&
              event.clientX <= editorRect.right &&
              event.clientY >= bounds.top &&
              event.clientY <= bounds.bottom,
          );
          if (insideExtendedLine) return;
          hoverPos = null;
          hoverBlock = null;
          hoverBounds = null;
          updateGutter();
        }
        return;
      }

      const blocks = Array.from(view.dom.children).filter((el): el is HTMLElement => el instanceof HTMLElement);
      const blockIndex = blocks.findIndex((block) => {
        const rect = block.getBoundingClientRect();
        return event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom;
      });
      if (blockIndex !== -1) {
        const rect = blocks[blockIndex].getBoundingClientRect();
        hoverBounds = { top: rect.top, bottom: rect.bottom };
      }

      if (blockIndex !== -1) {
        const blockEl = blocks[blockIndex];
        if (blockEl.matches(".math-block, .code-block.rendered, .tableWrapper") || blockEl.querySelector("table")) {
          let start = 0;
          for (let i = 0; i < blockIndex; i++) start += view.state.doc.child(i).nodeSize;
          hoverPos = start;
          hoverBlock = { start, node: view.state.doc.child(blockIndex) };
          updateGutter();
          return;
        }
      }

      const coords = view.posAtCoords({ left: event.clientX, top: event.clientY });
      if (!coords) return;
      const at = view.state.doc.resolve(coords.pos);
      if (at.parent.isTextblock) {
        hoverBlock = null;
        hoverPos = coords.pos;
      } else if (blockIndex !== -1) {
        let start = 0;
        for (let i = 0; i < blockIndex; i++) start += view.state.doc.child(i).nodeSize;
        hoverPos = start;
        hoverBlock = { start, node: view.state.doc.child(blockIndex) };
      } else {
        hoverBlock = null;
        hoverPos = coords.pos;
      }
      updateGutter();
    };
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (menu.visible && !target?.closest?.('[data-editor-menu="context"]')) closeMenu();
      if (insertMenu.visible && !target?.closest?.('[data-editor-menu="insert"], [data-editor-menu="gutter"]')) closeInsertMenu();
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeMenu();
        closeInsertMenu();
      }
    };
    const handleBlur = () => {
      closeMenu();
      closeInsertMenu();
    };

    window.addEventListener("mousemove", handleWindowMouseMove);
    document.addEventListener("mousedown", handleOutsideMouseDown);
    document.addEventListener("selectionchange", handleSelection);
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("contextmenu", handleContextMenu);
    window.addEventListener("scroll", handleViewport, true);
    window.addEventListener("resize", handleViewport);
    window.addEventListener("blur", handleBlur);
    return () => {
      window.removeEventListener("mousemove", handleWindowMouseMove);
      document.removeEventListener("mousedown", handleOutsideMouseDown);
      document.removeEventListener("selectionchange", handleSelection);
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("contextmenu", handleContextMenu);
      window.removeEventListener("scroll", handleViewport, true);
      window.removeEventListener("resize", handleViewport);
      window.removeEventListener("blur", handleBlur);
      view?.destroy();
    };
  });
</script>

<div class="root" style={themeStyle}>
  <Topbar {active} oncommand={run} />

{#if menu.visible}
  <ContextMenu left={menu.left} top={menu.top} {active} oncommand={run} />
{/if}

<Gutter state={gutter} open={insertMenu.visible} {showBlockLabels} oninsert={toggleInsertMenu} ondragstart={startDrag} />

{#if insertMenu.visible}
  <InsertMenu left={insertMenu.left} top={insertMenu.top} {active} oncommand={run} />
{/if}

{#if dropIndicator.visible}
  <div class="drop-indicator" style="left: {dropIndicator.left}px; top: {dropIndicator.top}px; width: {dropIndicator.width}px"></div>
{/if}

<div class="editor" bind:this={mount}></div>

  {#if codeEdit}
    <CodeModal
      title={codeEdit.title}
      initialValue={codeEdit.value}
      initialLanguage={codeEdit.language}
      showLanguage={!["mermaid", "chart"].includes(codeEdit.language)}
      onsave={saveCodeEdit}
      onclose={() => (codeEdit = null)}
    />
  {/if}

  {#if mathEdit}
    <MathModal
      initialValue={mathEdit.value}
      block={mathEdit.block}
      onsave={saveMathEdit}
      onclose={() => (mathEdit = null)}
    />
  {/if}
</div>

<style>

  :global(:root) {
    --chinuu-bg: #24283b;
    --chinuu-surface: #1f2335;
    --chinuu-border: #3b4261;
    --chinuu-border-subtle: #2f3549;
    --chinuu-shadow: rgba(0, 0, 0, 0.45);
    --chinuu-text: #a9b1d6;
    --chinuu-text-strong: #c0caf5;
    --chinuu-text-muted: #565f89;
    --chinuu-text-dim: #9aa5ce;
    --chinuu-icon: #a9b1d6;
    --chinuu-icon-strong: #c0caf5;
    --chinuu-hover: #2f3549;
    --chinuu-active-bg: #3d59a1;
    --chinuu-active-text: #c0caf5;
    --chinuu-accent: #7aa2f7;
    --chinuu-accent-text: #1a1b26;
    --chinuu-accent-text-soft: #1a1b26;
    --chinuu-badge: #9aa5ce;
    --chinuu-selection: rgba(122, 162, 247, 0.3);
    --chinuu-link: #7aa2f7;
    --chinuu-caret: #7aa2f7;
    --chinuu-code-bg: #1f2335;
    --chinuu-code-text: #c0caf5;
    --chinuu-code-block-bg: #1f2335;
    --chinuu-blockquote: #9aa5ce;
    --chinuu-drop: #7aa2f7;
    --chinuu-drop-glow: rgba(122, 162, 247, 0.6);
    --chinuu-topbar-bg: rgba(36, 40, 59, 0.92);
    --chinuu-gutter: #565f89;
    --chinuu-gutter-hover-bg: #2f3549;
    --chinuu-shortcut: #565f89;
    --chinuu-chart-1: #7aa2f7;
    --chinuu-chart-2: #bb9af7;
    --chinuu-chart-3: #7dcfff;
    --chinuu-chart-4: #9ece6a;
    --chinuu-chart-5: #e0af68;
    --chinuu-chart-6: #f7768e;
  }

  .root {
    color-scheme: light dark;
  }
  .editor {
    position: relative;
    padding-top: 48px;
  }

  :global(html.block-dragging),
  :global(html.block-dragging *) {
    cursor: grabbing !important;
    user-select: none !important;
  }

  .drop-indicator {
    position: fixed;
    z-index: 54;
    height: 2px;
    background: var(--chinuu-drop);
    border-radius: 2px;
    box-shadow: 0 0 6px var(--chinuu-drop-glow);
    pointer-events: none;
  }

  :global(.ProseMirror) {
    outline: none;
    color: var(--chinuu-text);
    font-size: 16px;
    line-height: 1.65;
    caret-color: var(--chinuu-caret);
  }

  :global(.ProseMirror ::selection) {
    background: var(--chinuu-selection);
  }

  :global(.ProseMirror h1) {
    margin: 1.6em 0 0.5em;
    color: var(--chinuu-text-strong);
    font-size: 2em;
    font-weight: 700;
    line-height: 1.25;
  }

  :global(.ProseMirror h2) {
    margin: 1.4em 0 0.45em;
    color: var(--chinuu-text-strong);
    font-size: 1.5em;
    font-weight: 650;
    line-height: 1.3;
  }

  :global(.ProseMirror h3) {
    margin: 1.2em 0 0.4em;
    color: var(--chinuu-text-strong);
    font-size: 1.2em;
    font-weight: 600;
  }

  :global(.ProseMirror p) {
    margin: 0.75em 0;
  }

  :global(.ProseMirror a) {
    color: var(--chinuu-link);
    text-decoration: underline;
    text-underline-offset: 2px;
  }

  :global(.ProseMirror blockquote) {
    margin: 1em 0;
    padding-left: 1em;
    border-left: 3px solid var(--chinuu-border);
    color: var(--chinuu-blockquote);
  }

  :global(.ProseMirror ul),
  :global(.ProseMirror ol) {
    margin: 0.75em 0;
    padding-left: 1.5em;
  }

  :global(.ProseMirror li) {
    margin: 0.25em 0;
  }

  :global(.ProseMirror code) {
    padding: 0.12em 0.35em;
    background: var(--chinuu-code-bg);
    border-radius: 4px;
    color: var(--chinuu-code-text);
    font-family: "JetBrains Mono", ui-monospace, monospace;
    font-size: 0.88em;
  }

  :global(.ProseMirror pre) {
    margin: 1em 0;
    padding: 1rem;
    background: var(--chinuu-code-block-bg);
    border: 1px solid var(--chinuu-border-subtle);
    border-radius: 8px;
    overflow-x: auto;
  }

  :global(.ProseMirror pre code) {
    padding: 0;
    background: transparent;
  }

  :global(.ProseMirror hr) {
    margin: 1.5em 0;
    border: none;
    border-top: 1px solid var(--chinuu-border);
  }

  :global(.ProseMirror img) {
    max-width: 100%;
    border-radius: 8px;
  }

  :global(.ProseMirror table) {
    border-collapse: collapse;
    table-layout: fixed;
    width: 100%;
    margin: 1em 0;
    overflow: hidden;
  }

  :global(.ProseMirror th),
  :global(.ProseMirror td) {
    border: 1px solid var(--chinuu-border);
    padding: 6px 10px;
    vertical-align: top;
    position: relative;
    min-width: 1em;
  }

  :global(.ProseMirror th) {
    background: var(--chinuu-surface);
    color: var(--chinuu-text-strong);
    font-weight: 600;
    text-align: left;
  }

  :global(.ProseMirror .selectedCell::after) {
    position: absolute;
    inset: 0;
    background: var(--chinuu-selection);
    content: "";
    pointer-events: none;
  }

  :global(.math-inline) {
    display: inline-block;
    padding: 0 2px;
    color: var(--chinuu-text-strong);
  }

  :global(.math-inline.ProseMirror-selectednode),
  :global(.math-block.ProseMirror-selectednode) {
    outline: 2px solid var(--chinuu-accent);
    border-radius: 3px;
  }

  :global(.math-block) {
    margin: 1em 0;
    background: var(--chinuu-code-block-bg);
    border: 1px solid var(--chinuu-border-subtle);
    border-radius: 8px;
    text-align: center;
    overflow-x: auto;
  }


  :global(.code-block) {
    position: relative;
    margin: 1em 0;
  }

  :global(.code-block-header) {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 28px;
    padding: 5px 40px 5px 12px;
    background: var(--chinuu-surface);
    border: 1px solid var(--chinuu-border-subtle);
    border-bottom: none;
    border-radius: 8px 8px 0 0;
    color: var(--chinuu-text-dim);
    font-family: Inter, system-ui, sans-serif;
    font-size: 0.72rem;
    font-weight: 600;
    letter-spacing: 0.02em;
  }

  :global(.math-block-header) {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 28px;
    padding: 5px 40px 5px 12px;
    background: var(--chinuu-surface);
    border-radius: 7px 7px 0 0;
    color: var(--chinuu-text-dim);
    font-family: Inter, system-ui, sans-serif;
    font-size: 0.72rem;
    font-weight: 600;
    letter-spacing: 0.02em;
  }

  :global(.math-block-content) {
    padding: 16px 12px;
  }

  :global(.code-block-icon) {
    display: flex;
    align-items: center;
    color: var(--chinuu-text-dim);
  }

  :global(.code-block-header + pre) {
    border-radius: 0 0 8px 8px;
  }

  :global(.code-block-header ~ .code-block-preview) {
    border-top: none;
    border-radius: 0 0 8px 8px;
  }

  :global(.code-block > pre) {
    margin: 0;
  }

  :global(.code-block.rendered > pre) {
    display: none;
  }

  :global(.code-block.rendered .code-block-preview) {
    margin-top: 0;
  }

  :global(.math-block) {
    position: relative;
  }

  :global(.node-edit-button) {
    position: absolute;
    top: 5px;
    right: 6px;
    z-index: 5;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    padding: 0;
    background: var(--chinuu-surface);
    color: var(--chinuu-text);
    border: 1px solid var(--chinuu-border);
    border-radius: 5px;
    cursor: pointer;
    opacity: 0;
    transition: opacity 0.15s;
  }

  :global(.code-block:hover .node-edit-button),
  :global(.math-block:hover .node-edit-button) {
    opacity: 1;
  }

  :global(.node-edit-button:hover) {
    background: var(--chinuu-hover);
    color: var(--chinuu-icon-strong);
  }

  :global(.code-block-preview) {
    margin-top: 8px;
    padding: 12px;
    background: var(--chinuu-code-block-bg);
    border: 1px solid var(--chinuu-border-subtle);
    border-radius: 8px;
    overflow-x: auto;
    color: var(--chinuu-text);
  }

  :global(.code-block-preview[hidden]) {
    display: none;
  }

  :global(.code-block-preview svg) {
    max-width: 100%;
    height: auto;
  }

  :global(.code-block-preview canvas) {
    max-width: 100%;
  }

  :global(.ProseMirror-gapcursor) {
    position: absolute;
    pointer-events: none;
    margin: 0;
  }

  :global(.ProseMirror-gapcursor::after) {
    content: "";
    display: block;
    position: absolute;
    top: -2px;
    width: 20px;
    border-top: 1px solid var(--chinuu-caret);
    animation: ProseMirror-cursor-blink 1.1s steps(2, start) infinite;
  }

  :global(.math-block.ProseMirror-selectednode),
  :global(.code-block.rendered.ProseMirror-selectednode) {
    outline: 2px solid var(--chinuu-accent);
    outline-offset: 4px;
    border-radius: 8px;
  }

  :global(.math-block),
  :global(.math-inline),
  :global(.code-block.rendered) {
    user-select: none;
    -webkit-user-select: none;
  }

  :global(.math-block ::selection),
  :global(.math-inline ::selection),
  :global(.code-block.rendered ::selection) {
    background: transparent;
  }

  :global(.code-block.rendered .code-block-preview),
  :global(.code-block.rendered .code-block-preview *) {
    user-select: none;
    -webkit-user-select: none;
  }

  :global(.code-block.rendered .code-block-preview ::selection) {
    background: transparent;
  }

  :global(.code-block.code-text .code-block-preview) {
    padding: 0;
  }

  :global(.code-empty) {
    padding: 12px 14px;
    color: var(--chinuu-text-muted);
    font-family: "JetBrains Mono", ui-monospace, monospace;
    font-size: 0.85rem;
    font-style: italic;
  }

  :global(.code-block.code-text .code-block-preview pre) {
    margin: 0;
    padding: 14px;
    background: transparent;
    border: none;
    border-radius: 0;
  }

  :global(.hljs-keyword),
  :global(.hljs-selector-tag),
  :global(.hljs-built_in) {
    color: var(--chinuu-chart-2);
  }

  :global(.hljs-string),
  :global(.hljs-attr),
  :global(.hljs-template-tag) {
    color: var(--chinuu-chart-4);
  }

  :global(.hljs-number),
  :global(.hljs-literal),
  :global(.hljs-variable) {
    color: var(--chinuu-chart-5);
  }

  :global(.hljs-comment) {
    color: var(--chinuu-text-muted);
    font-style: italic;
  }

  :global(.hljs-title),
  :global(.hljs-function) {
    color: var(--chinuu-chart-1);
  }

  :global(.hljs-type),
  :global(.hljs-attribute),
  :global(.hljs-symbol) {
    color: var(--chinuu-chart-3);
  }

  :global(.ProseMirror.inline-node-selected ::selection) {
    background: transparent;
  }
</style>
