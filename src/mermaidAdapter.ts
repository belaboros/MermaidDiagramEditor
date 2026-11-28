import mermaid from 'mermaid';
import { FLOWCHART_TYPE, PLAIN_RECT_SHAPE } from './model';
import type { Direction, DiagramModel, ModelEdge, ParseResult } from './model';
import type { FlowDbLike, FlowEdgeLike } from './mermaidSelectors';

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
