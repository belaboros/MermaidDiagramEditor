export type Direction = 'TB' | 'BT' | 'LR' | 'RL';

/**
 * `ModelNode.shape` values: Mermaid's vertex type, with undefined (bare id), 'square' (`A[x]`)
 * and 'rect' (`A@{ shape: rect }`) all normalised to 'rect'. 'rect' is the ONLY plain rectangle;
 * every other value is kept raw (e.g. 'round', 'diamond', 'circle').
 */
export const PLAIN_RECT_SHAPE = 'rect';

/** `DiagramModel.type` is 'flowchart' for both `flowchart` and `graph` headers (Mermaid's 'flowchart-v2'). */
export const FLOWCHART_TYPE = 'flowchart';

export interface ModelNode { id: string; label: string; shape: string } // id = source id
export interface ModelEdge {
  index: number; // position in Mermaid's getEdges()
  from: string;
  to: string;
  label?: string; // undefined when empty
  hasStyleProps: boolean; // e1@{...} props (animate, curve, ...), edge classes or linkStyle
}

/**
 * For a non-flowchart diagram `type` is Mermaid's own type (e.g. 'sequence'), nodes and edges
 * are empty, flags are false and direction is 'TB'.
 */
export interface DiagramModel {
  type: string;
  direction: Direction;
  nodes: ModelNode[];
  edges: ModelEdge[];
  flags: { subgraphs: boolean; styling: boolean; linkStyle: boolean; clicks: boolean };
}

export type ParseResult = { ok: true; model: DiagramModel } | { ok: false; error: string };
