/**
 * Verified Mermaid internals for the pinned version: mermaid@11.17.2 (exact pin in package.json).
 * Facts below were observed by the T1 spike (e2e/spike.spec.ts) in Chromium. Re-run the spike
 * after any Mermaid upgrade; every constant here is version-specific.
 *
 * Parser / db
 * - `await mermaid.mermaidAPI.getDiagramFromText(text)` -> Diagram; `diagram.type` is
 *   'flowchart-v2' for both `flowchart` and `graph` headers; `diagram.db` is a `FlowDB`.
 *   Works without rendering, also under Vitest + jsdom (no layout needed).
 * - `mermaid.parse(text, { suppressErrors: true })` -> `false` on syntax error, else
 *   `{ diagramType }` ('flowchart-v2', 'sequence', ...): cheap type check before parsing.
 * - db.getDirection(): 'LR' | 'TB' | ... ('TD' is normalised to 'TB').
 * - db.getVertices(): Map<sourceId, FlowVertex>, insertion order = first mention order.
 *   FlowVertex: { id, text, type, styles[], classes[], domId, link?, linkTarget?, props }.
 *   type: 'square' for `A[x]`, 'round' `A(x)`, 'diamond' `A{x}`, 'circle' `A((x))`,
 *   undefined for a bare `A`. `A@{ shape: rect }` IS supported and yields type 'rect';
 *   an unknown shape name throws "No such shape: <name>.".
 *   domId = 'flowchart-<id>-<counter>' (counter is a parse-time counter, not 0..n).
 * - db.getEdges(): FlowEdge[] in source order; the array index IS the model edge index.
 *   FlowEdge: { id, start, end, text, type, stroke, length, style?, classes, isUserDefinedId }.
 *   stroke: 'normal' | 'dotted' (-.->) | 'thick' (==>) | 'invisible' (~~~).
 *   type: 'arrow_point' (-->), 'arrow_open' (---); others per typings (arrow_circle, arrow_cross).
 *   id: 'L_<start>_<end>_<n>'. Parallel edges do NOT get consecutive suffixes
 *   (A-->B twice gave L_A_B_0 and L_A_B_2); a self-loop D-->D gives L_D_D_0. A user id
 *   `C e1@--> D` gives id 'e1' with isUserDefinedId true. Always map by id, never rebuild it.
 *   linkStyle lands on the edge: edges[i].style (e.g. ['stroke:red', 'fill:none']);
 *   `linkStyle default` lands on edges.defaultStyle / defaultInterpolate (verified: tests/fixtures/linkstyle-default*.mmd).
 * - Edge properties (T3): a plain edge carries ONLY start,end,type,text,labelType,classes([]),isUserDefinedId,
 *   stroke,length,id. `e1@{ animate: true }` adds `animate: true` (animation/curve add their own keys); linkStyle adds `style`.
 *   Call `mermaid.initialize(...)` before getDiagramFromText or it throws UnknownDiagramError.
 * - db.getSubGraphs(): { id, title, nodes[], classes[], dir? }[].
 * - db.getClasses(): Map<name, { id, styles[], textStyles[] }> (classDef).
 *   `class A hot` adds 'hot' to vertex.classes; `style B fill:#0f0` -> vertex.styles.
 * - click: `click A "url" _blank` -> vertex.link / vertex.linkTarget and 'clickable' in
 *   classes; `click B call foo()` only adds 'clickable' (the callback list is private);
 *   db.getTooltip(id) returns the tooltip text.
 *
 * Rendering (`mermaid.render(renderId, text)` -> { svg }; renderId like 'mde-<counter>')
 * - SVG layout: svg#<renderId> > g.root > g.clusters, g.edgePaths, g.edgeLabels, g.nodes
 *   (subgraphs may nest further g.root groups; use descendant selectors).
 * - Node: `g.node` with id '<renderId>-<vertex.domId>' = '<renderId>-flowchart-<id>-<n>',
 *   transform="translate(cx, cy)" (centre). Clusters are g.cluster, not g.node.
 * - Edge path: `path[data-edge="true"]` under g.edgePaths, data-id = FlowEdge.id,
 *   DOM id '<renderId>-<FlowEdge.id>', data-points = base64(JSON [{x,y},...]).
 *   Class carries 'edge-thickness-{normal|thick}' and 'edge-pattern-{solid|dotted}'.
 * - Edge label: `g.edgeLabels > g.edgeLabel`, one per edge INCLUDING unlabelled edges
 *   (those have empty text and a 0x0 foreignObject); its child g.label has data-id =
 *   FlowEdge.id. Self-loops also add two dummy `g.label.edgeLabel` nodes with ids
 *   '<a>---<a>---1/2' under g.nodes: a bare `.edgeLabel` selector would wrongly match them.
 * - Render-id removal: render() first removes any existing element with id <renderId> or
 *   'd'+<renderId> from the document, renders into a temporary div#d<renderId> on body and
 *   removes it on success (also when a container element is passed).
 * - suppressErrorRendering: supported (MermaidConfig). Without it a failed render throws AND
 *   leaves div#d<renderId> (an error SVG) in body; with
 *   `initialize({ ..., suppressErrorRendering: true })` it throws and leaves nothing behind.
 */
import type { Mermaid } from 'mermaid';

export const NODE_SELECTOR = 'g.node';
export const EDGE_PATH_SELECTOR = 'g.edgePaths > path[data-edge="true"]';
export const EDGE_LABEL_SELECTOR = 'g.edgeLabels > g.edgeLabel';
/** Child of an EDGE_LABEL_SELECTOR element that carries the edge id in data-id. */
export const EDGE_LABEL_ID_SELECTOR = ':scope > g.label[data-id]';
export const EDGE_ID_ATTR = 'data-id';

export interface FlowVertexLike {
  id: string;
  text?: string;
  type?: string;
  styles: string[];
  classes: string[];
  domId: string;
  link?: string;
  linkTarget?: string;
}

export interface FlowEdgeLike {
  id?: string;
  start: string;
  end: string;
  text: string;
  type?: string;
  stroke?: 'normal' | 'thick' | 'invisible' | 'dotted';
  length?: number;
  style?: string[];
  classes: string[];
  isUserDefinedId: boolean;
}

export interface FlowDbLike {
  getDirection(): string | undefined;
  getVertices(): Map<string, FlowVertexLike>;
  getEdges(): FlowEdgeLike[] & { defaultStyle?: string[]; defaultInterpolate?: string };
  getSubGraphs(): { id: string; title: string; nodes: string[]; classes: string[]; dir?: string }[];
  getClasses(): Map<string, { id: string; styles: string[]; textStyles: string[] }>;
  getTooltip(id: string): string | undefined;
}

/** Parses flowchart text into Mermaid's FlowDB. Throws on syntax errors. */
export async function getFlowDb(mermaid: Mermaid, text: string): Promise<FlowDbLike> {
  const diagram = await mermaid.mermaidAPI.getDiagramFromText(text);
  if (diagram.type !== 'flowchart-v2') {
    throw new Error(`Not a flowchart: ${diagram.type}`);
  }
  return diagram.db as unknown as FlowDbLike;
}

export function getVertexIds(db: FlowDbLike): string[] {
  return [...db.getVertices().keys()];
}

/** Edge ids in model-edge-index order. */
export function getEdgeIds(db: FlowDbLike): string[] {
  return db.getEdges().map((e) => e.id ?? '');
}

export function getEdgeSummaries(db: FlowDbLike): { start: string; end: string; label: string }[] {
  return db.getEdges().map((e) => ({ start: e.start, end: e.end, label: e.text }));
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** '<renderId>-flowchart-<sourceId>-<n>' -> sourceId; null if the id does not match. */
export function sourceIdFromNodeDomId(domId: string, renderId: string): string | null {
  const m = new RegExp(`^${escapeRegExp(renderId)}-flowchart-(.+)-\\d+$`).exec(domId);
  return m ? m[1] : null;
}

function indexOfId(id: string | null, edgeIds: readonly string[]): number | null {
  if (!id) return null;
  const i = edgeIds.indexOf(id);
  return i < 0 ? null : i;
}

/** Edge path element -> model edge index (position in db.getEdges()). */
export function edgeIndexFromPath(el: Element, edgeIds: readonly string[]): number | null {
  return indexOfId(el.getAttribute(EDGE_ID_ATTR), edgeIds);
}

/** g.edgeLabel element -> model edge index. */
export function edgeIndexFromLabel(el: Element, edgeIds: readonly string[]): number | null {
  return indexOfId(el.querySelector(EDGE_LABEL_ID_SELECTOR)?.getAttribute(EDGE_ID_ATTR) ?? null, edgeIds);
}
