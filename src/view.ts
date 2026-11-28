import type { DiagramModel, ModelEdge } from './model';
import type { RenderedView } from './mermaidAdapter';
import { edgeCurve, fanOffsets, translatePath, type Shape } from './geometry';
import { seedPositions, type OpenedDiagram, type Point } from './positions';

/** How to put an element's bbox centre at a root-space point by rewriting its own transform. */
interface Placement {
  el: SVGGraphicsElement;
  rootToParent: DOMMatrix; // root user space -> the element's parent user space
  localCentre: DOMPoint; // bbox centre in the element's own user space
}

function placement(root: SVGGElement, el: SVGGraphicsElement): Placement {
  const parent = el.parentNode as SVGGraphicsElement;
  const rootCtm = root.getCTM();
  const parentCtm = parent.getCTM();
  if (!rootCtm || !parentCtm) throw new Error('Diagram is not laid out');
  const b = el.getBBox();
  return {
    el,
    rootToParent: parentCtm.inverse().multiply(rootCtm),
    localCentre: new DOMPoint(b.x + b.width / 2, b.y + b.height / 2),
  };
}

/** Root-space centre of the element as currently drawn (via getCTM, not its transform text). */
function drawnCentre(root: SVGGElement, el: SVGGraphicsElement): Point {
  const rootCtm = root.getCTM();
  const ctm = el.getCTM();
  if (!rootCtm || !ctm) throw new Error('Diagram is not laid out');
  const b = el.getBBox();
  const c = new DOMPoint(b.x + b.width / 2, b.y + b.height / 2).matrixTransform(rootCtm.inverse().multiply(ctm));
  return { x: c.x, y: c.y };
}

function moveTo(pl: Placement, p: Point): void {
  const q = new DOMPoint(p.x, p.y).matrixTransform(pl.rootToParent);
  pl.el.setAttribute('transform', `translate(${q.x - pl.localCentre.x}, ${q.y - pl.localCentre.y})`);
}

interface SelfLoop {
  originalD: string;
  originalCentre: Point; // the node's Mermaid centre
  originalLabelCentre: Point | null;
}

export class DiagramView {
  private readonly view: RenderedView;
  private readonly model: DiagramModel;
  private readonly opened: OpenedDiagram;
  private readonly nodePlacement = new Map<string, Placement>();
  private readonly size = new Map<string, { w: number; h: number }>();
  private readonly edgesOf = new Map<string, ModelEdge[]>();
  private readonly fan = new Map<number, number>();
  private readonly labelPlacement = new Map<number, Placement>();
  private readonly selfLoops = new Map<number, SelfLoop>();
  private dragAttached = false;

  constructor(view: RenderedView, model: DiagramModel, opened: OpenedDiagram) {
    this.view = view;
    this.model = model;
    this.opened = opened;
    const { root } = view;

    for (const n of model.nodes) {
      const el = view.nodeEl(n.id);
      this.nodePlacement.set(n.id, placement(root, el));
      const b = el.getBBox();
      this.size.set(n.id, { w: b.width, h: b.height });
      this.edgesOf.set(n.id, []);
    }
    const seeded = seedPositions(model.nodes.map((n) => n.id), (id) => drawnCentre(root, view.nodeEl(id)));
    for (const k of Object.keys(opened.positions)) delete opened.positions[k];
    Object.assign(opened.positions, seeded);

    const groups = new Map<string, ModelEdge[]>();
    for (const e of model.edges) {
      this.edgesOf.get(e.from)?.push(e);
      if (e.to !== e.from) this.edgesOf.get(e.to)?.push(e);
      const label = view.labelEl(e.index);
      if (label) this.labelPlacement.set(e.index, placement(root, label));
      if (e.from === e.to) {
        this.selfLoops.set(e.index, {
          originalD: view.edgeEl(e.index).getAttribute('d') ?? '',
          originalCentre: seeded[e.from],
          originalLabelCentre: label ? drawnCentre(root, label) : null,
        });
        continue;
      }
      const key = JSON.stringify([e.from, e.to].sort());
      const g = groups.get(key) ?? [];
      g.push(e);
      groups.set(key, g);
    }
    for (const g of groups.values()) {
      const offs = fanOffsets(g.length);
      // edgeCurve offsets along its own chord's normal, which flips with the edge's direction;
      // negate for edges against the sorted pair order so A->B and B->A still separate.
      g.sort((a, b) => a.index - b.index).forEach((e, i) =>
        this.fan.set(e.index, e.from <= e.to ? offs[i] : -offs[i]),
      );
    }
  }

  private shape(id: string): Shape {
    const c = this.opened.positions[id];
    const s = this.size.get(id)!;
    return { kind: 'rect', cx: c.x, cy: c.y, w: s.w, h: s.h };
  }

  /** Moves node `id` so its centre is at `p` (root user space) and redraws its attached edges. */
  placeNode(id: string, p: Point): void {
    const pl = this.nodePlacement.get(id);
    if (!pl) throw new Error(`Unknown node: ${id}`);
    moveTo(pl, p);
    this.opened.positions[id] = { x: p.x, y: p.y };

    for (const e of this.edgesOf.get(id) ?? []) {
      const path = this.view.edgeEl(e.index);
      const label = this.labelPlacement.get(e.index);
      const loop = this.selfLoops.get(e.index);
      if (loop) {
        const dx = p.x - loop.originalCentre.x;
        const dy = p.y - loop.originalCentre.y;
        path.setAttribute('d', translatePath(loop.originalD, dx, dy));
        if (label && loop.originalLabelCentre) {
          moveTo(label, { x: loop.originalLabelCentre.x + dx, y: loop.originalLabelCentre.y + dy });
        }
        continue;
      }
      const { d, mid } = edgeCurve(this.shape(e.from), this.shape(e.to), this.model.direction, this.fan.get(e.index) ?? 0);
      path.setAttribute('d', d);
      if (label) moveTo(label, mid);
    }
  }

  /**
   * Pointer-drag of nodes. `toDiagram` maps a pointer event to root user space. Every move calls
   * placeNode, so an interrupted drag (pointercancel / lostpointercapture) leaves `positions`
   * equal to what is drawn.
   */
  attachDrag(toDiagram: (e: PointerEvent) => Point): void {
    if (this.dragAttached) return;
    this.dragAttached = true;
    let drag: { id: string; el: SVGGraphicsElement; pointerId: number; grab: Point } | null = null;

    const end = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.pointerId) return;
      const { el, pointerId } = drag;
      drag = null;
      if (el.hasPointerCapture(pointerId)) el.releasePointerCapture(pointerId);
    };

    for (const [id, { el }] of this.nodePlacement) {
      el.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || drag) return;
        e.stopPropagation();
        e.preventDefault();
        const at = toDiagram(e);
        const c = this.opened.positions[id];
        drag = { id, el, pointerId: e.pointerId, grab: { x: at.x - c.x, y: at.y - c.y } };
        el.setPointerCapture(e.pointerId);
      });
      el.addEventListener('pointermove', (e) => {
        if (!drag || drag.el !== el || e.pointerId !== drag.pointerId) return;
        const at = toDiagram(e);
        this.placeNode(drag.id, { x: at.x - drag.grab.x, y: at.y - drag.grab.y });
      });
      el.addEventListener('pointerup', end);
      el.addEventListener('pointercancel', end);
      el.addEventListener('lostpointercapture', end);
    }
  }
}
