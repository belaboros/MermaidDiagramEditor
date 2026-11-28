import { stripHeaders } from './headers';
import { parseModel as realParseModel, renderView as realRenderView, type RenderedView } from './mermaidAdapter';
import { openFile as realOpenFile, type PickedFile } from './fileOpen';
import type { OpenedDiagram, Positions } from './positions';
import { extensionRefusal, parseRefusal, renderRefusal, validate } from './validate';
import { readLayout, withLayout } from './layout';
import { download as realDownload, saveToHandle as realSaveToHandle } from './fileSave';
import { DiagramView } from './view';
import { fit, minScaleFor, pan, zoomAt, type View } from './viewport';

export interface AppDeps {
  openFile: typeof realOpenFile;
  parseModel: typeof realParseModel;
  renderView: typeof realRenderView;
  saveToHandle: typeof realSaveToHandle;
  download: typeof realDownload;
}

export interface App {
  /** Runs the open pipeline on an already-read file. Resolves when it has committed or given up. */
  open(file: PickedFile): Promise<void>;
  /** Asks the user for a file (Open button), then runs the pipeline. */
  openFromPicker(): Promise<void>;
  fit(): void;
  /** Writes the arrangement into the opened file (handle) or downloads it. Never rejects. */
  save(): Promise<void>;
  current(): OpenedDiagram | null;
  view(): RenderedView | null;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const WHEEL_ZOOM_RATE = 0.0015;

interface Shown {
  opened: OpenedDiagram;
  rendered: RenderedView;
  /** Pan/zoom transform lives here: between the svg and everything Mermaid drew (root included). */
  viewport: SVGGElement;
  view: View;
  minScale: number;
}

/**
 * Builds the page inside `root`: Open/Fit toolbar, #message and #canvas. Pipeline:
 * extension → stripHeaders → parseModel → validate → renderView (off-screen) → DiagramView → commit.
 * Only commit touches the screen, and only for the latest open.
 */
export function createApp(root: HTMLElement, deps: Partial<AppDeps> = {}): App {
  const { openFile, parseModel, renderView, saveToHandle, download }: AppDeps = {
    openFile: realOpenFile,
    parseModel: realParseModel,
    renderView: realRenderView,
    saveToHandle: realSaveToHandle,
    download: realDownload,
    ...deps,
  };

  const toolbar = document.createElement('div');
  toolbar.id = 'toolbar';
  const openBtn = document.createElement('button');
  openBtn.type = 'button';
  openBtn.textContent = 'Open';
  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.textContent = 'Save';
  saveBtn.disabled = true;
  const fitBtn = document.createElement('button');
  fitBtn.type = 'button';
  fitBtn.textContent = 'Fit';
  const message = document.createElement('div');
  message.id = 'message';
  message.setAttribute('aria-live', 'polite');
  toolbar.append(openBtn, saveBtn, fitBtn, message);
  const canvas = document.createElement('div');
  canvas.id = 'canvas';
  root.replaceChildren(toolbar, canvas);

  let shown: Shown | null = null;
  let latest = 0;
  let saving = false;
  /** Arrangement a changed-on-disk Save refused; reapplied if the same file entry is opened next. */
  let pending: { handle: FileSystemFileHandle; positions: Positions } | null = null;
  const updateSaveBtn = () => {
    saveBtn.disabled = !shown || saving;
  };

  const say = (text: string) => {
    message.textContent = text; // never innerHTML: messages can carry file text (AR-3)
  };

  const apply = (s: Shown) => {
    const { scale, tx, ty } = s.view;
    s.viewport.setAttribute('transform', `matrix(${scale} 0 0 ${scale} ${tx} ${ty})`);
  };

  const fitView = () => {
    if (!shown) return;
    const b = shown.viewport.getBBox();
    const v = fit({ x: b.x, y: b.y, width: b.width, height: b.height }, { width: canvas.clientWidth, height: canvas.clientHeight });
    shown.view = v;
    shown.minScale = minScaleFor(v.scale);
    apply(shown);
  };

  const commit = (rendered: RenderedView, dv: DiagramView, opened: OpenedDiagram) => {
    const { svg } = rendered;
    for (const a of ['width', 'height', 'style', 'viewBox', 'preserveAspectRatio']) svg.removeAttribute(a);
    svg.style.cssText = 'display:block;width:100%;height:100%;';
    const viewport = document.createElementNS(SVG_NS, 'g');
    viewport.setAttribute('class', 'mde-viewport');
    viewport.append(...svg.childNodes);
    svg.appendChild(viewport);

    const prev = shown;
    canvas.replaceChildren(svg);
    rendered.dispose(); // drops the off-screen host; the svg now lives in #canvas
    prev?.rendered.dispose();

    shown = { opened, rendered, viewport, view: { scale: 1, tx: 0, ty: 0 }, minScale: 0.1 };
    dv.attachDrag((e) => {
      const m = rendered.root.getScreenCTM();
      if (!m) throw new Error('Diagram is not laid out');
      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
      return { x: p.x, y: p.y };
    });
    fitView();
    updateSaveBtn();
    say('');
  };

  const sameEntry = async (a: FileSystemFileHandle, b: FileSystemFileHandle): Promise<boolean> => {
    try {
      return await a.isSameEntry(b);
    } catch {
      return false;
    }
  };

  const open = async (file: PickedFile): Promise<void> => {
    const token = ++latest;
    const isLatest = () => token === latest;
    const fail = (msg: string) => {
      if (isLatest()) say(msg);
    };

    const ext = extensionRefusal(file.name);
    if (ext) return fail(ext.message);

    let rendered: RenderedView | null = null;
    try {
      const stripped = stripHeaders(file.text);
      const parsed = await parseModel(stripped);
      if (!isLatest()) return;
      if (!parsed.ok) return fail(parseRefusal(parsed.error).message);
      const refusal = validate(parsed.model);
      if (refusal) return fail(refusal.message);

      rendered = await renderView(stripped, parsed.model);
      if (!isLatest()) {
        rendered.dispose();
        return;
      }
      const opened: OpenedDiagram = {
        name: file.name,
        text: file.text,
        onDisk: file.text,
        bom: file.bom ?? false,
        utf8: file.utf8 ?? true,
        positions: {},
      };
      if (file.handle) opened.handle = file.handle;
      const dv = new DiagramView(rendered, parsed.model, opened);
      const ids = new Set(parsed.model.nodes.map((n) => n.id));
      for (const [id, p] of readLayout(file.text)) if (ids.has(id)) dv.placeNode(id, p);
      const reapply = pending && file.handle && (await sameEntry(pending.handle, file.handle)) ? pending : null;
      if (!isLatest()) {
        rendered.dispose();
        return;
      }
      if (reapply) for (const [id, p] of Object.entries(reapply.positions)) if (ids.has(id)) dv.placeNode(id, p);
      commit(rendered, dv, opened);
      pending = null;
      if (reapply) say(`Reapplied your unsaved arrangement to "${file.name}".`);
    } catch {
      rendered?.dispose();
      fail(renderRefusal().message);
    }
  };

  const openFromPicker = async (): Promise<void> => {
    let file: PickedFile | null;
    try {
      file = await openFile();
    } catch {
      say('The file could not be opened.');
      return;
    }
    if (file) await open(file);
  };

  /**
   * Saves the diagram shown when Save was pressed (`target`). A later open never sees this save's
   * effects: only `target.onDisk` is updated, and the outcome is shown only while `target` is still
   * the shown diagram.
   */
  const save = async (): Promise<void> => {
    if (saving || !shown) return;
    const target = shown.opened;
    const positions = { ...target.positions };
    const name = target.name;
    const report = (text: string) => {
      if (shown?.opened === target) say(text);
    };
    const notWritten = `"${name}" was not saved: the file could not be read or written.`;
    if (!target.utf8) return report(`"${name}" was not saved: the file is not UTF-8 text.`);

    const text = withLayout(target.text, positions);
    if (!target.handle) {
      try {
        download(name, text, target.bom);
      } catch {
        return report(notWritten);
      }
      return report(`Downloaded "${name}"; the original file was not overwritten.`);
    }

    saving = true;
    updateSaveBtn();
    try {
      const result = await saveToHandle(target.handle, { text: target.onDisk, bom: target.bom }, text, target.bom);
      switch (result) {
        case 'saved':
          target.onDisk = text;
          report(`Saved "${name}".`);
          break;
        case 'declined':
          report(`"${name}" was not saved: write permission was declined.`);
          break;
        case 'changed':
          pending = { handle: target.handle, positions };
          report(`"${name}" changed on disk since it was opened; reopen it to apply your arrangement.`);
          break;
        default:
          report(notWritten);
      }
    } catch {
      report(notWritten);
    } finally {
      saving = false;
      updateSaveBtn();
    }
  };

  openBtn.addEventListener('click', () => void openFromPicker());
  saveBtn.addEventListener('click', () => void save());
  fitBtn.addEventListener('click', fitView);

  // Background drag pans (node pointerdown stops propagation, so it never gets here).
  let panning: { pointerId: number; x: number; y: number } | null = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !shown || panning) return;
    panning = { pointerId: e.pointerId, x: e.clientX, y: e.clientY };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!panning || e.pointerId !== panning.pointerId || !shown) return;
    shown.view = pan(shown.view, e.clientX - panning.x, e.clientY - panning.y);
    panning.x = e.clientX;
    panning.y = e.clientY;
    apply(shown);
  });
  const endPan = (e: PointerEvent) => {
    if (!panning || e.pointerId !== panning.pointerId) return;
    panning = null;
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
  };
  canvas.addEventListener('pointerup', endPan);
  canvas.addEventListener('pointercancel', endPan);
  canvas.addEventListener('lostpointercapture', endPan);

  canvas.addEventListener(
    'wheel',
    (e) => {
      if (!shown) return;
      e.preventDefault();
      const r = canvas.getBoundingClientRect();
      const factor = Math.exp(-e.deltaY * WHEEL_ZOOM_RATE);
      shown.view = zoomAt(shown.view, factor, { x: e.clientX - r.left, y: e.clientY - r.top }, shown.minScale);
      apply(shown);
    },
    { passive: false },
  );

  return {
    open,
    openFromPicker,
    fit: fitView,
    save,
    current: () => shown?.opened ?? null,
    view: () => shown?.rendered ?? null,
  };
}
