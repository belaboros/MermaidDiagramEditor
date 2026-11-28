import mermaid from 'mermaid';
import { FLOWCHART_TYPE, PLAIN_RECT_SHAPE } from './model';
import type { Direction, DiagramModel, ModelEdge, ParseResult } from './model';
import type { FlowDbLike, FlowEdgeLike } from './mermaidSelectors';
import {
  EDGE_LABEL_SELECTOR,
  EDGE_PATH_SELECTOR,
  NODE_SELECTOR,
  edgeIndexFromLabel,
  edgeIndexFromPath,
  getEdgeIds,
  getFlowDb,
  sourceIdFromNodeDomId,
} from './mermaidSelectors';

let initialized = false;

/** Initialises Mermaid once; every Mermaid call in this module goes through it. */
export function ensureInitialized(): void {
  if (initialized) return;
  mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', suppressErrorRendering: true });
  initialized = true;
}

// Fields every plain FlowEdge carries on 11.17.2; any other defined field (animate, animation,
// interpolate/curve, style, ...) comes from `e1@{...}` or linkStyle.
const BASE_EDGE_KEYS = new Set([
  'start', 'end', 'type', 'text', 'labelType', 'classes', 'isUserDefinedId', 'stroke', 'length', 'id',
]);

function edgeHasStyleProps(e: FlowEdgeLike): boolean {
  if (e.classes.length > 0) return true;
  return Object.entries(e).some(([k, v]) => !BASE_EDGE_KEYS.has(k) && v !== undefined && v !== null);
}

function toDirection(d: string | undefined): Direction {
  return d === 'BT' || d === 'LR' || d === 'RL' ? d : 'TB';
}

function buildFlowModel(db: FlowDbLike): DiagramModel {
  const vertices = [...db.getVertices().values()];
  const edges = db.getEdges();
  const modelEdges: ModelEdge[] = edges.map((e, index) => ({
    index,
    from: e.start,
    to: e.end,
    label: e.text ? e.text : undefined,
    hasStyleProps: edgeHasStyleProps(e),
  }));
  const isClickable = (c: string) => c === 'clickable';
  return {
    type: FLOWCHART_TYPE,
    direction: toDirection(db.getDirection()),
    nodes: vertices.map((v) => ({
      id: v.id,
      label: v.text || v.id,
      shape: !v.type || v.type === 'square' ? PLAIN_RECT_SHAPE : v.type,
    })),
    edges: modelEdges,
    flags: {
      subgraphs: db.getSubGraphs().length > 0,
      styling:
        vertices.some((v) => v.styles.length > 0 || v.classes.some((c) => !isClickable(c))) ||
        db.getClasses().size > 0,
      clicks: vertices.some(
        (v) => !!v.link || v.classes.some(isClickable) || !!db.getTooltip(v.id),
      ),
      linkStyle:
        edges.some((e) => (e.style?.length ?? 0) > 0) ||
        (edges.defaultStyle?.length ?? 0) > 0 ||
        !!edges.defaultInterpolate,
    },
  };
}

/** Parses header-stripped Mermaid text into the app model. Never throws. */
export async function parseModel(stripped: string): Promise<ParseResult> {
  try {
    ensureInitialized();
    const diagram = await mermaid.mermaidAPI.getDiagramFromText(stripped);
    if (diagram.type !== 'flowchart-v2') {
      return {
        ok: true,
        model: {
          type: diagram.type,
          direction: 'TB',
          nodes: [],
          edges: [],
          flags: { subgraphs: false, styling: false, linkStyle: false, clicks: false },
        },
      };
    }
    return { ok: true, model: buildFlowModel(diagram.db as unknown as FlowDbLike) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export interface RenderedView {
  svg: SVGSVGElement;
  root: SVGGElement;
  nodeEl(id: string): SVGGElement; // id = source id; throws if unknown
  edgeEl(index: number): SVGPathElement; // index = ModelEdge.index; throws if unknown
  labelEl(index: number): SVGGElement | null;
  /** Removes the off-screen host (and the svg too if it is still inside it). Idempotent. */
  dispose(): void;
}

let renderCounter = 0;

/**
 * Renders header-stripped flowchart text off-screen (hidden but laid out, so getBBox/getCTM
 * work) and maps every model node and edge to its element. Throws on failure, leaving nothing
 * behind.
 */
export async function renderView(stripped: string, model: DiagramModel): Promise<RenderedView> {
  ensureInitialized();
  const renderId = `mde-${++renderCounter}`;
  const { svg: svgText } = await mermaid.render(renderId, stripped);

  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = 'position:absolute;left:-100000px;top:0;visibility:hidden;';
  document.body.appendChild(host);
  try {
    // Mermaid's own sanitised output (securityLevel 'strict'), never file text.
    const tpl = document.createElement('template');
    tpl.innerHTML = svgText;
    const svg = tpl.content.querySelector('svg');
    if (!(svg instanceof SVGSVGElement)) throw new Error('Mermaid produced no SVG');
    host.appendChild(document.importNode(svg, true));
    const live = host.querySelector('svg') as SVGSVGElement;
    const root = live.querySelector('g.root');
    if (!(root instanceof SVGGElement)) throw new Error('Rendered SVG has no root group');

    const nodes = new Map<string, SVGGElement>();
    for (const el of live.querySelectorAll<SVGGElement>(NODE_SELECTOR)) {
      const id = sourceIdFromNodeDomId(el.id, renderId);
      if (id !== null && !nodes.has(id)) nodes.set(id, el);
    }
    const edgeIds = getEdgeIds(await getFlowDb(mermaid, stripped));
    const paths = new Map<number, SVGPathElement>();
    for (const el of live.querySelectorAll<SVGPathElement>(EDGE_PATH_SELECTOR)) {
      const i = edgeIndexFromPath(el, edgeIds);
      if (i !== null && !paths.has(i)) paths.set(i, el);
    }
    const labels = new Map<number, SVGGElement>();
    for (const el of live.querySelectorAll<SVGGElement>(EDGE_LABEL_SELECTOR)) {
      const i = edgeIndexFromLabel(el, edgeIds);
      if (i !== null && !labels.has(i)) labels.set(i, el);
    }
    for (const n of model.nodes) {
      if (!nodes.has(n.id)) throw new Error(`No rendered element for node ${n.id}`);
    }
    for (const e of model.edges) {
      if (!paths.has(e.index)) throw new Error(`No rendered path for edge ${e.index} (${e.from} -> ${e.to})`);
    }

    return {
      svg: live,
      root,
      nodeEl(id) {
        const el = nodes.get(id);
        if (!el) throw new Error(`Unknown node: ${id}`);
        return el;
      },
      edgeEl(index) {
        const el = paths.get(index);
        if (!el) throw new Error(`Unknown edge: ${index}`);
        return el;
      },
      labelEl: (index) => labels.get(index) ?? null,
      dispose: () => host.remove(),
    };
  } catch (err) {
    host.remove();
    throw err;
  }
}
